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
        const status = ev.status || "submitted";
        const statusText = status === "submitted" ? i18n.statusSubmitted : i18n.statusUnknown;
        const statusClass = status === "submitted" ? "ok" : "pending";

        // title / summary：先做最簡單版本（你之後可改更細）
        const title = i18n.itemTitle; // 例如 "Event"
        const summary = ev.summary || i18n.itemSummaryFallback;

        return {
          ...ev,
          createdAtText: fmtTime(ev.created_at || Date.now()),
          statusText,
          statusClass,
          title,
          summary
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

    wx.navigateTo({
      url: `/pages/onboarding/onboarding?role=${role}&new=1`
    });
  },

  openEvent(e) {
    const id = e.currentTarget.dataset.id;
    // TODO：你之後做「事件詳情/文件」頁面
    wx.showToast({ title: `TODO: open ${id}`, icon: "none" });
  }
});
