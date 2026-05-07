// miniprogram/pages/admin_audit_analytics_detail/admin_audit_analytics_detail.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

function pad2(n) {
  return String(n).padStart(2, "0");
}

function fmtTime(ts) {
  const d = new Date(Number(ts) || Date.now());

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function roleToText(role, i18n) {
  if (role === "SUPER_ADMIN") return i18n.roleSuper || "Super Admin";
  if (role === "SENIOR_ADMIN") return i18n.roleSenior || "Senior Admin";
  return i18n.roleAdmin || "Admin";
}

function managedRolesText(arr, i18n) {
  const list = Array.isArray(arr) ? arr : [];

  if (list.length === 0) {
    return i18n.allManagedRoles || "All";
  }

  return list.map((x) => {
    if (x === "logistics") return i18n.roleLogistics || "Logistics";
    if (x === "supplier") return i18n.roleSupplier || "Supplier";
    if (x === "visitor") return i18n.roleVisitor || "Visitor";
    return x;
  }).join(" / ");
}

function sceneText(scene, i18n) {
  if (scene === "entry") return i18n.sceneEntry || "Entry";
  if (scene === "exit") return i18n.sceneExit || "Exit";
  return i18n.unknown || "Unknown";
}

function decisionText(decision, i18n) {
  if (decision === "approve") return i18n.decisionApprove || "Approve";
  if (decision === "reject") return i18n.decisionReject || "Reject";
  return i18n.unknown || "Unknown";
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_audit_analytics_detail"),
    common: buildI18n("common"),
    appVersion: APP_VERSION,

    loading: false,
    loadingMore: false,
    ddOpen: "",

    openid: "",

    rangeOptions: [],
    rangeIdx: 2,

    sceneOptions: [],
    sceneIdx: 0,

    decisionOptions: [],
    decisionIdx: 0,

    keyword: "",

    profile: null,

    kpi: {
      totalReviews: 0,
      approvedCount: 0,
      rejectedCount: 0,
      entryApproved: 0,
      entryRejected: 0,
      exitApproved: 0,
      exitRejected: 0
    },

    records: [],
    recordsTotal: 0,
    offset: 0,
    limit: 10,
    hasMore: false
  },

  onLoad(options) {
    this.setData({
      openid: String((options && options.openid) || "").trim()
    });
  },

  onShow() {
    this.refreshI18n();
    this.reloadFirstPage();
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loadingMore && !this.data.loading) {
      this.loadMore();
    }
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");

    if (topbar && topbar.onPageScroll) {
      topbar.onPageScroll(e.scrollTop);
    }
  },

  onBgTap() {
    if (this.data.ddOpen) {
      this.setData({ ddOpen: "" });
    }
  },

  noop() {},

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    setTimeout(() => {
      this.refreshI18n();
    }, 0);
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  refreshI18n() {
    const i18n = buildI18n("admin_audit_analytics_detail");
    const nextProfile = this.data.profile ? this.decorateProfile(this.data.profile, i18n) : null;
    const nextRecords = Array.isArray(this.data.records) ? this.decorateRecords(this.data.records, i18n) : [];

    this.setData({
      i18n,
      common: buildI18n("common"),
      appVersion: APP_VERSION,

      rangeOptions: [
        { key: "all", label: i18n.rangeAll || "All" },
        { key: "today", label: i18n.rangeToday || "Today" },
        { key: "7d", label: i18n.range7d || "Last 7 days" },
        { key: "30d", label: i18n.range30d || "Last 30 days" }
      ],

      sceneOptions: [
        { key: "all", label: i18n.filterAll || "All" },
        { key: "entry", label: i18n.sceneEntry || "Entry" },
        { key: "exit", label: i18n.sceneExit || "Exit" }
      ],

      decisionOptions: [
        { key: "all", label: i18n.filterAll || "All" },
        { key: "approve", label: i18n.decisionApprove || "Approve" },
        { key: "reject", label: i18n.decisionReject || "Reject" }
      ],

      profile: nextProfile,
      records: nextRecords
    });
  },

  buildPayload(extra = {}) {
    const {
      rangeOptions,
      rangeIdx,
      sceneOptions,
      sceneIdx,
      decisionOptions,
      decisionIdx,
      keyword,
      openid,
      offset,
      limit
    } = this.data;

    return {
      openid,
      range: (rangeOptions[rangeIdx] && rangeOptions[rangeIdx].key) || "7d",
      scene: (sceneOptions[sceneIdx] && sceneOptions[sceneIdx].key) || "all",
      decision: (decisionOptions[decisionIdx] && decisionOptions[decisionIdx].key) || "all",
      keyword: String(keyword || "").trim(),
      offset,
      limit,
      ...extra
    };
  },

  decorateProfile(profile, i18nArg) {
    if (!profile) return null;

    const i18n = i18nArg || this.data.i18n || {};

    return {
      ...profile,
      adminName: String(profile.adminName || "").trim(),
      roleText: roleToText(profile.role, i18n),
      managedRolesText: managedRolesText(profile.managedRoles, i18n),
      lastActionText: profile.lastActionTs ? fmtTime(profile.lastActionTs) : "-"
    };
  },

  decorateRecords(records, i18nArg) {
    const i18n = i18nArg || this.data.i18n || {};

    return (Array.isArray(records) ? records : []).map((x) => ({
      ...x,
      timeText: x.ts ? fmtTime(x.ts) : "-",
      sceneText: sceneText(x.scene, i18n),
      decisionText: decisionText(x.decision, i18n)
    }));
  },

  async reloadFirstPage() {
    const i18n = this.data.i18n || {};

    this.setData({
      loading: true,
      offset: 0,
      hasMore: false,
      records: []
    });

    try {
      const res = await callFunction({
        name: "adminAuditAnalyticsGetDetail",
        data: this.buildPayload({ offset: 0 })
      });

      this.setData({
        loading: false,
        profile: this.decorateProfile(res.profile || null),
        kpi: res.kpi || this.data.kpi,
        records: this.decorateRecords(res.records || []),
        recordsTotal: Number(res.recordsTotal || 0),
        offset: Number((res.records || []).length || 0),
        hasMore: !!res.recordsHasMore
      });
    } catch (e) {
      this.setData({ loading: false });

      wx.showToast({
        title: String((e && e.message) || i18n.loadFailed || "Load failed"),
        icon: "none"
      });
    }
  },

  async loadMore() {
    const i18n = this.data.i18n || {};

    this.setData({ loadingMore: true });

    try {
      const res = await callFunction({
        name: "adminAuditAnalyticsGetDetail",
        data: this.buildPayload()
      });

      const incoming = this.decorateRecords(res.records || []);
      const merged = (this.data.records || []).concat(incoming);

      this.setData({
        loadingMore: false,
        records: merged,
        recordsTotal: Number(res.recordsTotal || merged.length),
        offset: merged.length,
        hasMore: !!res.recordsHasMore
      });
    } catch (e) {
      this.setData({ loadingMore: false });

      wx.showToast({
        title: String((e && e.message) || i18n.loadFailed || "Load failed"),
        icon: "none"
      });
    }
  },

  toggleDd(e) {
    const key = e.currentTarget.dataset.key;

    this.setData({
      ddOpen: this.data.ddOpen === key ? "" : key
    });
  },

  pickDd(e) {
    const type = e.currentTarget.dataset.key;
    const idx = Number(e.currentTarget.dataset.idx || 0);

    if (type === "range") {
      this.setData({ rangeIdx: idx, ddOpen: "" }, () => this.reloadFirstPage());
    }

    if (type === "scene") {
      this.setData({ sceneIdx: idx, ddOpen: "" }, () => this.reloadFirstPage());
    }

    if (type === "decision") {
      this.setData({ decisionIdx: idx, ddOpen: "" }, () => this.reloadFirstPage());
    }
  },

  onKeywordInput(e) {
    this.setData({
      keyword: e.detail.value || ""
    });
  },

  onSearch() {
    this.reloadFirstPage();
  },

  onReset() {
    this.setData({
      ddOpen: "",
      rangeIdx: 2,
      sceneIdx: 0,
      decisionIdx: 0,
      keyword: ""
    }, () => this.reloadFirstPage());
  },

  openEvent(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;

    wx.navigateTo({
      url: `/pages/admin_event_detail/admin_event_detail?id=${encodeURIComponent(id)}`
    });
  }
});