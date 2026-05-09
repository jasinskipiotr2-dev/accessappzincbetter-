// miniprogram/pages/events/events.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const {
  fmtTime,
  isAdminFromAuth,
  statusMeta
} = require("../../utils/user-page-common");

const PAGE_SIZE = 10;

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

    this.setData({ role });
    this.refreshI18n();
  },

  onShow() {
    this.refreshI18n();
    this.resetAndLoad();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");

    if (topbar && topbar.onPageScroll) {
      topbar.onPageScroll(e.scrollTop);
    }
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.refreshI18n();
    this.resetAndLoad();
  },

  refreshI18n() {
    const auth = wx.getStorageSync("auth");

    this.setData({
      i18n: buildI18n("events"),
      common: buildI18n("common"),
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });
  },

  onLogout() {
    ["logistics", "supplier", "visitor"].forEach(clearDraftByRole);
  },

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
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
      const i18n = this.data.i18n || {};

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

      const newList = reset ? mapped : this.data.events.concat(mapped);

      this.setData({
        events: newList,
        cursor: cursor + mapped.length,
        noMore: mapped.length < PAGE_SIZE
      });
    } catch (e) {
      wx.showToast({
        title: (e && e.message) || this.data.i18n.loadFail || "Load failed",
        icon: "none"
      });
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
      title: this.data.i18n.todoOpenDetail || "This status is not available yet",
      icon: "none"
    });
  }
});