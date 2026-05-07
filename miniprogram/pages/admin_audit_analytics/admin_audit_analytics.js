// miniprogram/pages/admin_audit_analytics/admin_audit_analytics.js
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

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_audit_analytics"),
    common: buildI18n("common"),
    appVersion: APP_VERSION,

    loading: false,
    loadingMore: false,
    ddOpen: "",

    rangeOptions: [],
    rangeIdx: 2,

    adminRoleOptions: [],
    adminRoleIdx: 0,

    sceneOptions: [],
    sceneIdx: 0,

    decisionOptions: [],
    decisionIdx: 0,

    keyword: "",

    kpi: {
      totalReviews: 0,
      entryApproved: 0,
      entryRejected: 0,
      exitApproved: 0,
      exitRejected: 0,
      activeAdmins: 0
    },

    items: [],
    itemsTotal: 0,
    offset: 0,
    limit: 10,
    hasMore: false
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
    const i18n = buildI18n("admin_audit_analytics");
    const nextItems = this.decorateItems(this.data.items || [], i18n);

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

      adminRoleOptions: [
        { key: "all", label: i18n.filterAll || "All" },
        { key: "SUPER_ADMIN", label: i18n.roleSuper || "Super Admin" },
        { key: "SENIOR_ADMIN", label: i18n.roleSenior || "Senior Admin" },
        { key: "ADMIN", label: i18n.roleAdmin || "Admin" }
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

      items: nextItems
    });
  },

  buildPayload(extra = {}) {
    const {
      rangeOptions,
      rangeIdx,
      adminRoleOptions,
      adminRoleIdx,
      sceneOptions,
      sceneIdx,
      decisionOptions,
      decisionIdx,
      keyword,
      offset,
      limit
    } = this.data;

    return {
      range: (rangeOptions[rangeIdx] && rangeOptions[rangeIdx].key) || "7d",
      adminRole: (adminRoleOptions[adminRoleIdx] && adminRoleOptions[adminRoleIdx].key) || "all",
      scene: (sceneOptions[sceneIdx] && sceneOptions[sceneIdx].key) || "all",
      decision: (decisionOptions[decisionIdx] && decisionOptions[decisionIdx].key) || "all",
      keyword: String(keyword || "").trim(),
      offset,
      limit,
      ...extra
    };
  },

  decorateItems(items, i18nArg) {
    const i18n = i18nArg || this.data.i18n || {};

    return (Array.isArray(items) ? items : []).map((x) => ({
      ...x,
      adminName: String(x.adminName || "").trim(),
      roleText: roleToText(x.role, i18n),
      managedRolesText: managedRolesText(x.managedRoles, i18n),
      lastActionText: x.lastActionTs ? fmtTime(x.lastActionTs) : "-",
      rejectRateText: `${Number(x.rejectRate || 0)}%`
    }));
  },

  async reloadFirstPage() {
    const i18n = this.data.i18n || {};

    this.setData({
      loading: true,
      offset: 0,
      items: [],
      hasMore: false
    });

    try {
      const payload = this.buildPayload({ offset: 0 });
      const res = await callFunction({
        name: "adminAuditAnalyticsOverview",
        data: payload
      });

      this.setData({
        loading: false,
        kpi: res.kpi || this.data.kpi,
        items: this.decorateItems(res.items || []),
        itemsTotal: Number(res.itemsTotal || 0),
        offset: Number((res.items || []).length || 0),
        hasMore: !!res.itemsHasMore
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
      const payload = this.buildPayload();
      const res = await callFunction({
        name: "adminAuditAnalyticsOverview",
        data: payload
      });

      const incoming = this.decorateItems(res.items || []);
      const merged = (this.data.items || []).concat(incoming);

      this.setData({
        loadingMore: false,
        items: merged,
        itemsTotal: Number(res.itemsTotal || merged.length),
        offset: merged.length,
        hasMore: !!res.itemsHasMore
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

    if (type === "adminRole") {
      this.setData({ adminRoleIdx: idx, ddOpen: "" }, () => this.reloadFirstPage());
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
      adminRoleIdx: 0,
      sceneIdx: 0,
      decisionIdx: 0,
      keyword: ""
    }, () => this.reloadFirstPage());
  },

  openDetail(e) {
    const openid = e.currentTarget.dataset.openid;
    if (!openid) return;

    wx.navigateTo({
      url: `/pages/admin_audit_analytics_detail/admin_audit_analytics_detail?openid=${encodeURIComponent(openid)}`
    });
  }
});