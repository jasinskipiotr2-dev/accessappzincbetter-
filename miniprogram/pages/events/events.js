// miniprogram/pages/events/events.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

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

function statusMeta(status, i18n) {
  // ✅ Default fallback is English (when i18n keys missing)
  const map = {
    entry_pending:   { text: i18n.statusEntryPending   || "Entry pending review", class: "pending" },
    entry_approved:  { text: i18n.statusEntryApproved  || "Entry approved",       class: "ok" },
    exit_pending:    { text: i18n.statusExitPending    || "Exit pending review",  class: "pending" },
    exit_approved:   { text: i18n.statusExitApproved   || "Exit approved",        class: "ok" },
    entry_rejected:  { text: i18n.statusEntryRejected  || "Entry rejected",       class: "reject" },
    exit_rejected:   { text: i18n.statusExitRejected   || "Exit rejected",        class: "reject" },
    cancelled:       { text: i18n.statusCancelled      || "Cancelled",            class: "cancel" },

    // ✅ backward compatibility: submitted treated as entry_pending
    submitted:       { text: i18n.statusEntryPending   || "Entry pending review", class: "pending" }
  };

  return map[status] || { text: i18n.statusUnknown || "Unknown status", class: "pending" };
}

Page({
  data: {
    role: "logistics",
    i18n: buildI18n("events"),
    common: buildI18n("common"),

    loading: false,
    events: []
  },

  onLoad(options) {
    const role = options.role || "logistics";
    this.setData({ role, i18n: buildI18n("events"), common: buildI18n("common") });
  },

  onShow() {
    this.setData({ i18n: buildI18n("events"), common: buildI18n("common") });
    this.loadEvents();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("events"), common: buildI18n("common") });
    // 讓 statusText/emptyText 也跟著變語言
    this.loadEvents();
  },

  onLogout() {
    ["logistics", "supplier", "visitor"].forEach(clearDraftByRole);
  },

  async loadEvents() {
    this.setData({ loading: true });
    try {
      const res = await callFunction({
        name: "eventsList",
        data: { role: this.data.role }
      });

      const list = (res && res.events) || [];
      const i18n = this.data.i18n;

      const mapped = list.map(ev => {
        const st = String(ev.status || "entry_pending");
        const meta = statusMeta(st, i18n);

        return {
          ...ev,
          status: st,
          createdAtText: fmtTime(ev.created_at || Date.now()),
          statusText: meta.text,
          statusClass: meta.class,

          // title / summary 先沿用你原本策略
          title: i18n.itemTitle || "Event",
          summary: ev.summary || i18n.itemSummaryFallback || ""
        };
      });

      this.setData({ events: mapped });
    } catch (e) {
      wx.showToast({ title: e.message || "Load failed", icon: "none" });
      this.setData({ events: [] });
    } finally {
      this.setData({ loading: false });
    }
  },

  newEvent() {
    // ✅ 開新事件：清掉 draft/進度，然後進 onboarding
    const role = this.data.role;
    clearDraftByRole(role);
    wx.navigateTo({ url: `/pages/onboarding/onboarding?role=${role}&new=1` });
  },

  openEvent(e) {
    const id = e.currentTarget.dataset.id;
    const status = e.currentTarget.dataset.status;

    // ✅ 只有「入廠審核中 / 入廠拒絕」可進 onboarding 並顯示取消入場
    if (status === "entry_pending" || status === "entry_rejected" || status === "submitted") {
      wx.navigateTo({
        url: `/pages/onboarding/onboarding?role=${this.data.role}&eventId=${id}`
      });
      return;
    }

    wx.showToast({ title: this.data.i18n.todoOpenDetail || "此狀態暫不支援編輯", icon: "none" });
  }
});
