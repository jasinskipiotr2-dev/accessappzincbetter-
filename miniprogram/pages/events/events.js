// miniprogram/pages/events/events.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

const PAGE_SIZE = 10;

function fmtTime(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function clearDraftByRole(role) {
  wx.removeStorageSync(`OB_BASIC_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_BASIC_RECORD_ID_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_RECORD_ID_V1_${role}`);
  wx.removeStorageSync(`BF_DRAFT_V1_${role}`);
  wx.removeStorageSync(`SA_DRAFT_V1_${role}`);
}

function isAdminFromAuth(auth) {
  if (!auth) return false;
  if (auth.isAdmin === true || auth.is_admin === true) return true;

  const role = String(auth.role || "").toUpperCase();
  if (role === "ADMIN" || role === "SUPER_ADMIN" || role === "SENIOR_ADMIN") return true;

  const roles = Array.isArray(auth.roles) ? auth.roles : [];
  return roles.map((x) => String(x).toUpperCase()).includes("ADMIN");
}

function statusMeta(status, i18n) {
  const map = {
    entry_pending:  { text: i18n.statusEntryPending  || "Entry pending review", class: "pending" },
    entry_approved: { text: i18n.statusEntryApproved || "Entry approved", class: "ok" },
    exit_pending:   { text: i18n.statusExitPending   || "Exit pending review", class: "pending" },
    exit_approved:  { text: i18n.statusExitApproved  || "Exit approved", class: "ok" },
    entry_rejected: { text: i18n.statusEntryRejected || "Entry rejected", class: "reject" },
    exit_rejected:  { text: i18n.statusExitRejected  || "Exit rejected", class: "reject" },
    cancelled:      { text: i18n.statusCancelled     || "Cancelled", class: "cancel" },
    submitted:      { text: i18n.statusEntryPending  || "Entry pending review", class: "pending" }
  };

  return map[status] || { text: i18n.statusUnknown || "Unknown status", class: "pending" };
}

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    i18n: buildI18n("events"),
    common: buildI18n("common"),

    canSwitchAdmin: false,
    appVersion: APP_VERSION,

    loading: false,
    events: [],

    cursor: 0,
    noMore: false
  },

  onLoad(options) {
    const role = options.role || "logistics";
    const auth = wx.getStorageSync("auth");

    this.setData({
      role,
      i18n: buildI18n("events"),
      common: buildI18n("common"),
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });
  },

  onShow() {
    const auth = wx.getStorageSync("auth");

    this.setData({
      i18n: buildI18n("events"),
      common: buildI18n("common"),
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });

    this.resetAndLoad();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    const auth = wx.getStorageSync("auth");

    this.setData({
      i18n: buildI18n("events"),
      common: buildI18n("common"),
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });

    this.resetAndLoad();
  },

  onLogout() {
    ["logistics", "supplier", "visitor"].forEach(clearDraftByRole);
  },

  onAbout() {
    const modal = this.selectComponent("#aboutModal");
    if (modal && modal.show) modal.show();
  },

  resetAndLoad() {
    this.setData({
      events: [],
      cursor: 0,
      noMore: false
    }, () => {
      this.loadMore(true);
    });
  },

  async loadMore(reset = false) {
    if (this.data.loading) return;
    if (!reset && this.data.noMore) return;

    this.setData({ loading: true });

    try {
      const cursor = reset ? 0 : this.data.cursor;

      const res = await callFunction({
        name: "eventsList",
        data: {
          role: this.data.role,
          limit: PAGE_SIZE,
          cursor
        }
      });

      const list = (res && res.events) || [];
      const i18n = this.data.i18n;

      const mapped = list.map((ev) => {
        const st = String(ev.status || "entry_pending");
        const meta = statusMeta(st, i18n);

        return {
          ...ev,
          status: st,
          createdAtText: fmtTime(ev.created_at || Date.now()),
          statusText: meta.text,
          statusClass: meta.class,
          summary: ev.summary || i18n.itemSummaryFallback || ""
        };
      });

      const newList = reset
        ? mapped
        : this.data.events.concat(mapped);

      this.setData({
        events: newList,
        cursor: cursor + mapped.length,
        noMore: mapped.length < PAGE_SIZE
      });
    } catch (e) {
      wx.showToast({ title: e.message || "Load failed", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },

  onListReachBottom() {
    this.loadMore(false);
  },

  newEvent() {
    const role = this.data.role;
    clearDraftByRole(role);
    wx.navigateTo({ url: `/pages/onboarding/onboarding?role=${role}&new=1` });
  },

  openEvent(e) {
    const id = e.currentTarget.dataset.id;
    const status = e.currentTarget.dataset.status;
    const role = this.data.role;

    if (status === "entry_pending" || status === "entry_rejected" || status === "submitted") {
      wx.navigateTo({ url: `/pages/onboarding/onboarding?role=${role}&eventId=${id}` });
      return;
    }

    if (status === "entry_approved") {
      wx.navigateTo({ url: `/pages/entry_info/entry_info?role=${role}&eventId=${id}` });
      return;
    }

    if (status === "exit_approved") {
      wx.navigateTo({ url: `/pages/exit_info/exit_info?role=${role}&eventId=${id}` });
      return;
    }

    if (status === "exit_pending" || status === "exit_rejected") {
      wx.navigateTo({ url: `/pages/offboarding/offboarding?role=${role}&eventId=${id}` });
      return;
    }

    wx.showToast({
      title: this.data.i18n.todoOpenDetail || "此狀態暫不支援操作",
      icon: "none"
    });
  }
});