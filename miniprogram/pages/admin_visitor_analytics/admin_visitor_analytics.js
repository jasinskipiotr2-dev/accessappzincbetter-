// miniprogram/pages/admin_visitor_analytics/admin_visitor_analytics.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

function pad2(n) { return String(n).padStart(2, "0"); }
function fmtTime(ts) {
  const d = new Date(Number(ts) || Date.now());
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function badgeFromStatus(listStatus, i18n) {
  if (listStatus === "black") return { text: i18n.badgeBlack || "BLACK", cls: "black" };
  if (listStatus === "white") return { text: i18n.badgeWhite || "WHITE", cls: "white" };
  return { text: "", cls: "" };
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_visitor_analytics"),
    common: buildI18n("common"),
    appVersion: APP_VERSION,

    loading: false,
    loadingMore: false,

    ddOpen: "",

    rangeOptions: [
      { key: "all", label: "All" },
      { key: "today", label: "Today" },
      { key: "7d", label: "Last 7 days" },
      { key: "30d", label: "Last 30 days" }
    ],
    rangeIdx: 0,

    roleOptions: [
      { key: "all", label: "All" },
      { key: "logistics", label: "Logistics" },
      { key: "supplier", label: "Supplier" },
      { key: "visitor", label: "Visitor" }
    ],
    roleIdx: 0,

    statusOptions: [
      { key: "all", label: "All" },
      { key: "approved", label: "Approved" },
      { key: "rejected", label: "Rejected" },
      { key: "pending", label: "Pending" }
    ],
    statusIdx: 0,

    keyword: "",

    kpi: { total: 0, approved: 0, rejected: 0, alerts: 0 },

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
    if (this.data.hasMore && !this.data.loadingMore && !this.data.loading) this.loadMore();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.refreshI18n();
    this.reloadFirstPage();
  },

  refreshI18n() {
    const i18n = buildI18n("admin_visitor_analytics");

    const curRangeKey = this.data.rangeOptions[this.data.rangeIdx]?.key || "all";
    const curRoleKey = this.data.roleOptions[this.data.roleIdx]?.key || "all";
    const curStatusKey = this.data.statusOptions[this.data.statusIdx]?.key || "all";

    const rangeOptions = [
      { key: "all", label: i18n.rangeAll || "All" },
      { key: "today", label: i18n.rangeToday || "Today" },
      { key: "7d", label: i18n.range7d || "Last 7 days" },
      { key: "30d", label: i18n.range30d || "Last 30 days" }
    ];

    const roleOptions = [
      { key: "all", label: i18n.roleAll || "All" },
      { key: "logistics", label: i18n.roleLogistics || "Logistics" },
      { key: "supplier", label: i18n.roleSupplier || "Supplier" },
      { key: "visitor", label: i18n.roleVisitor || "Visitor" }
    ];

    const statusOptions = [
      { key: "all", label: i18n.statusAll || "All" },
      { key: "approved", label: i18n.statusApproved || "Approved" },
      { key: "rejected", label: i18n.statusRejected || "Rejected" },
      { key: "pending", label: i18n.statusPending || "Pending" }
    ];

    const hitRange = rangeOptions.findIndex((x) => x.key === curRangeKey);
    const hitRole = roleOptions.findIndex((x) => x.key === curRoleKey);
    const hitStatus = statusOptions.findIndex((x) => x.key === curStatusKey);

    this.setData({
      i18n,
      common: buildI18n("common"),
      appVersion: APP_VERSION,
      rangeOptions,
      roleOptions,
      statusOptions,
      rangeIdx: hitRange >= 0 ? hitRange : 0,
      roleIdx: hitRole >= 0 ? hitRole : 0,
      statusIdx: hitStatus >= 0 ? hitStatus : 0
    });
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");
    if (modal && modal.show) modal.show();
  },

  noop() {},

  onBgTap() {
    if (this.data.ddOpen) this.setData({ ddOpen: "" });
  },

  toggleDd(e) {
    const key = String(e.currentTarget.dataset.key || "").trim();
    if (!key) return;
    this.setData({ ddOpen: this.data.ddOpen === key ? "" : key });
  },

  pickDd(e) {
    const key = String(e.currentTarget.dataset.key || "").trim();
    const idx = Number(e.currentTarget.dataset.idx || 0);

    if (key === "range") this.setData({ rangeIdx: idx, ddOpen: "" });
    else if (key === "role") this.setData({ roleIdx: idx, ddOpen: "" });
    else if (key === "status") this.setData({ statusIdx: idx, ddOpen: "" });
    else this.setData({ ddOpen: "" });

    this.reloadFirstPage();
  },

  onKeywordInput(e) {
    this.setData({ keyword: e.detail.value, ddOpen: "" });
  },

  onReset() {
    this.setData({ rangeIdx: 0, roleIdx: 0, statusIdx: 0, keyword: "", ddOpen: "" });
    this.reloadFirstPage();
  },

  onSearch() {
    this.setData({ ddOpen: "" });
    this.reloadFirstPage();
  },

  openDetail(e) {
    const personKey = String(e.currentTarget.dataset.personkey || "").trim();
    if (!personKey) return;
    wx.navigateTo({ url: `/pages/admin_visitor_analytics_detail/admin_visitor_analytics_detail?personKey=${encodeURIComponent(personKey)}` });
  },

  buildQuery() {
    const rangeKey = this.data.rangeOptions[this.data.rangeIdx]?.key || "all";
    const roleKey = this.data.roleOptions[this.data.roleIdx]?.key || "all";
    const statusKey = this.data.statusOptions[this.data.statusIdx]?.key || "all";
    const keyword = String(this.data.keyword || "").trim();
    return { range: rangeKey, role: roleKey, status: statusKey, keyword };
  },

  async reloadFirstPage() {
    if (this.data.loading) return;

    this.setData({
      loading: true,
      loadingMore: false,
      items: [],
      itemsTotal: 0,
      offset: 0,
      hasMore: false
    });

    try {
      const q = this.buildQuery();
      const res = await callFunction({
        name: "adminVisitorAnalyticsOverview",
        data: { ...q, offset: 0, limit: this.data.limit }
      });

      const kpi = res && res.kpi ? res.kpi : { total: 0, approved: 0, rejected: 0, alerts: 0 };
      const raw = Array.isArray(res && res.items) ? res.items : [];
      const total = Number(res && res.itemsTotal) || raw.length;
      const hasMore = !!(res && res.itemsHasMore);

      const items = raw.map((x) => {
        const lastSeenTs = Number(x.lastSeenTs || 0);
        const listStatus = String(x.listStatus || "").trim();
        const b = badgeFromStatus(listStatus, this.data.i18n);

        return {
          personKey: String(x.personKey || ""),
          personName: String(x.personName || (this.data.i18n.unknownName || "Unknown")),
          phoneNumber: String(x.phoneNumber || (this.data.i18n.unknownPhone || "-")),
          plateNumber: String(x.plateNumber || (this.data.i18n.unknownPlate || "No plate")),
          total: Number(x.total || 0),
          approved: Number(x.approved || 0),
          rejected: Number(x.rejected || 0),
          lastSeenTs,
          lastSeenText: lastSeenTs ? fmtTime(lastSeenTs) : (this.data.i18n.never || "-"),
          listStatus: listStatus || "",
          listReason: String(x.listReason || "").trim(),
          badge: b.text,
          badgeClass: b.cls
        };
      });

      this.setData({
        kpi,
        items,
        itemsTotal: total,
        offset: items.length,
        hasMore,
        loading: false
      });
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: (e && e.message) || (this.data.i18n.loadFail || "Load failed"), icon: "none" });
    }
  },

  async loadMore() {
    if (this.data.loadingMore || this.data.loading) return;
    if (!this.data.hasMore) return;

    this.setData({ loadingMore: true });

    try {
      const q = this.buildQuery();
      const res = await callFunction({
        name: "adminVisitorAnalyticsOverview",
        data: { ...q, offset: this.data.offset, limit: this.data.limit }
      });

      const raw = Array.isArray(res && res.items) ? res.items : [];
      const total = Number(res && res.itemsTotal) || this.data.itemsTotal;
      const hasMore = !!(res && res.itemsHasMore);

      const more = raw.map((x) => {
        const lastSeenTs = Number(x.lastSeenTs || 0);
        const listStatus = String(x.listStatus || "").trim();
        const b = badgeFromStatus(listStatus, this.data.i18n);

        return {
          personKey: String(x.personKey || ""),
          personName: String(x.personName || (this.data.i18n.unknownName || "Unknown")),
          phoneNumber: String(x.phoneNumber || (this.data.i18n.unknownPhone || "-")),
          plateNumber: String(x.plateNumber || (this.data.i18n.unknownPlate || "No plate")),
          total: Number(x.total || 0),
          approved: Number(x.approved || 0),
          rejected: Number(x.rejected || 0),
          lastSeenTs,
          lastSeenText: lastSeenTs ? fmtTime(lastSeenTs) : (this.data.i18n.never || "-"),
          listStatus: listStatus || "",
          listReason: String(x.listReason || "").trim(),
          badge: b.text,
          badgeClass: b.cls
        };
      });

      const next = [...this.data.items, ...more];

      this.setData({
        items: next,
        itemsTotal: total || next.length,
        offset: next.length,
        hasMore,
        loadingMore: false
      });
    } catch (e) {
      this.setData({ loadingMore: false });
      wx.showToast({ title: (e && e.message) || (this.data.i18n.loadFail || "Load failed"), icon: "none" });
    }
  }
});