// miniprogram/pages/admin_visitor_analytics_detail/admin_visitor_analytics_detail.js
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
    i18n: buildI18n("admin_visitor_analytics_detail"),
    common: buildI18n("common"),
    appVersion: APP_VERSION,

    loading: false,
    personKey: "",

    profile: null,
    history: {
      totalByUser: 0,
      totalByPlate: 0,
      rejectedCount: 0,
      auditTrail: [],
      extraAuditTrail: [],
      latestAction: { tsText: "-", msg: "-" }
    },
    hasAuditTrail: false,

    auditExpanded: false,

    events: [],
    eventsTotal: 0,
    eventsOffset: 0,
    eventsLimit: 10,
    eventsHasMore: false,
    eventsLoadingMore: false
  },

  onLoad(options) {
    const personKey = String(options.personKey || "").trim();
    this.setData({ personKey });
  },

  onShow() {
    this.refreshI18n();

    this.setData({
      auditExpanded: false,
      events: [],
      eventsTotal: 0,
      eventsOffset: 0,
      eventsHasMore: false,
      eventsLoadingMore: false
    });

    if (this.data.personKey) this.loadDetailFirstPage();
  },

  onReachBottom() {
    if (this.data.eventsHasMore && !this.data.eventsLoadingMore) this.loadMoreEvents();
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

    this.setData({
      auditExpanded: false,
      events: [],
      eventsTotal: 0,
      eventsOffset: 0,
      eventsHasMore: false,
      eventsLoadingMore: false
    });

    if (this.data.personKey) this.loadDetailFirstPage();
  },

  refreshI18n() {
    this.setData({
      i18n: buildI18n("admin_visitor_analytics_detail"),
      common: buildI18n("common"),
      appVersion: APP_VERSION
    });
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");
    if (modal && modal.show) modal.show();
  },

  toggleAudit() {
    this.setData({ auditExpanded: !this.data.auditExpanded });
  },

  openEvent(e) {
    const id = String(e.currentTarget.dataset.id || "").trim();
    if (!id) return;
    wx.navigateTo({ url: `/pages/admin_event_detail/admin_event_detail?id=${encodeURIComponent(id)}` });
  },

  async setWhite() { await this.setList("white"); },
  async setBlack() { await this.setList("black"); },
  async clearList() { await this.setList("none"); },

  async setList(listType) {
    const personKey = this.data.personKey;
    if (!personKey) return;

    const currentStatus = String((this.data.profile && this.data.profile.listStatus) || "").trim();
    const i18n = this.data.i18n || {};

    if (listType === "black" && currentStatus === "black") {
      wx.showToast({ title: i18n.alreadyBlack || "Already in blacklist", icon: "none" });
      return;
    }

    if (listType === "white" && currentStatus === "white") {
      wx.showToast({ title: i18n.alreadyWhite || "Already in whitelist", icon: "none" });
      return;
    }

    if (listType === "none" && !currentStatus) {
      wx.showToast({ title: i18n.alreadyClear || "Already cleared", icon: "none" });
      return;
    }

    let reason = "";
    if (listType === "white" || listType === "black") {
      const r = await new Promise((resolve) => {
        wx.showModal({
          title: this.data.i18n.reasonTitle || "Reason",
          editable: true,
          placeholderText: this.data.i18n.reasonPh || "Optional",
          success: (x) => resolve(x),
          fail: () => resolve(null)
        });
      });

      if (!r || !r.confirm) return;
      reason = String(r.content || "").trim();
    }

    wx.showLoading({ title: this.data.i18n.processing || "Processing..." });
    try {
      await callFunction({
        name: "adminVisitorAnalyticsSetListStatus",
        data: { personKey, listType, reason }
      });
      wx.hideLoading();
      wx.showToast({ title: this.data.i18n.toastSuccess || "Done", icon: "success" });

      this.setData({
        auditExpanded: false,
        events: [],
        eventsTotal: 0,
        eventsOffset: 0,
        eventsHasMore: false,
        eventsLoadingMore: false
      });
      this.loadDetailFirstPage();
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: (e && e.message) || (this.data.i18n.toastFail || "Failed"), icon: "none" });
    }
  },

  async loadDetailFirstPage() {
    if (this.data.loading) return;
    this.setData({ loading: true });

    const offset = 0;
    const limit = this.data.eventsLimit;

    try {
      const res = await callFunction({
        name: "adminVisitorAnalyticsGetProfile",
        data: { personKey: this.data.personKey, offset, limit }
      });

      const p = res && res.profile ? res.profile : null;
      const h = res && res.history ? res.history : { totalByUser: 0, totalByPlate: 0, rejectedCount: 0, auditTrail: [] };
      const evs = Array.isArray(res && res.events) ? res.events : [];
      const total = Number(res && res.eventsTotal) || 0;
      const hasMore = !!(res && res.eventsHasMore);

      const listStatus = String((p && p.listStatus) || "").trim();
      const b = badgeFromStatus(listStatus, this.data.i18n);

      const profile = p ? {
        personKey: String(p.personKey || this.data.personKey),
        personName: String(p.personName || (this.data.i18n.unknownName || "Unknown")),
        plateNumber: String(p.plateNumber || (this.data.i18n.unknownPlate || "No plate")),
        lastSeenTs: Number(p.lastSeenTs || 0),
        lastSeenText: p.lastSeenTs ? fmtTime(p.lastSeenTs) : (this.data.i18n.never || "-"),
        listStatus: listStatus || "",
        listReason: String(p.listReason || "").trim(),
        badge: b.text,
        badgeClass: b.cls
      } : null;

      const auditTrailRaw = Array.isArray(h.auditTrail) ? h.auditTrail : [];
      const auditTrail = auditTrailRaw.map((x) => ({
        ts: Number(x.ts || 0),
        tsText: x.ts ? fmtTime(x.ts) : "-",
        msg: String(x.msg || "")
      }));

      const latestAction = auditTrail.length > 0 ? auditTrail[0] : { tsText: "-", msg: "-" };
      const extraAuditTrail = auditTrail.length > 1 ? auditTrail.slice(1) : [];

      const history = {
        totalByUser: Number(h.totalByUser || 0),
        totalByPlate: Number(h.totalByPlate || 0),
        rejectedCount: Number(h.rejectedCount || 0),
        auditTrail,
        extraAuditTrail,
        latestAction
      };

      const events = evs.map((x) => ({
        _id: String(x._id || ""),
        role: String(x.role || ""),
        personName: String(x.personName || (this.data.i18n.unknownName || "Unknown")),
        phoneNumber: String(x.phoneNumber || (this.data.i18n.unknownPhone || "-")),
        plateNumber: String(x.plateNumber || (this.data.i18n.unknownPlate || "No plate")),
        status: String(x.status || ""),
        statusText: String(x.statusText || x.status || ""),
        timeText: fmtTime(x.ts || x.updated_at || x.created_at || Date.now())
      }));

      this.setData({
        profile,
        history,
        hasAuditTrail: history.auditTrail.length > 0,
        events,
        eventsTotal: total || events.length,
        eventsOffset: events.length,
        eventsHasMore: hasMore,
        loading: false
      });
    } catch (e) {
      this.setData({ loading: false, profile: null });
      wx.showToast({ title: (e && e.message) || (this.data.i18n.loadFail || "Load failed"), icon: "none" });
    }
  },

  async loadMoreEvents() {
    if (this.data.eventsLoadingMore) return;
    if (!this.data.personKey) return;

    this.setData({ eventsLoadingMore: true });

    const offset = Number(this.data.eventsOffset || 0);
    const limit = Number(this.data.eventsLimit || 10);

    try {
      const res = await callFunction({
        name: "adminVisitorAnalyticsGetProfile",
        data: { personKey: this.data.personKey, offset, limit }
      });

      const evs = Array.isArray(res && res.events) ? res.events : [];
      const total = Number(res && res.eventsTotal) || this.data.eventsTotal;
      const hasMore = !!(res && res.eventsHasMore);

      const more = evs.map((x) => ({
        _id: String(x._id || ""),
        role: String(x.role || ""),
        personName: String(x.personName || (this.data.i18n.unknownName || "Unknown")),
        phoneNumber: String(x.phoneNumber || (this.data.i18n.unknownPhone || "-")),
        plateNumber: String(x.plateNumber || (this.data.i18n.unknownPlate || "No plate")),
        status: String(x.status || ""),
        statusText: String(x.statusText || x.status || ""),
        timeText: fmtTime(x.ts || x.updated_at || x.created_at || Date.now())
      }));

      const next = [...this.data.events, ...more];

      this.setData({
        events: next,
        eventsTotal: total || next.length,
        eventsOffset: next.length,
        eventsHasMore: hasMore,
        eventsLoadingMore: false
      });
    } catch (e) {
      this.setData({ eventsLoadingMore: false });
      wx.showToast({ title: (e && e.message) || (this.data.i18n.loadFail || "Load failed"), icon: "none" });
    }
  }
});