// miniprogram/pages/admin_event_center/admin_event_center.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

function statusMetaForAdminTab(status, evI18n) {
  // 這裡沿用你 events 的 status i18n（統一文字）
  const map = {
    entry_pending:  { text: evI18n.statusEntryPending  || "Entry pending", class: "pending" },
    exit_pending:   { text: evI18n.statusExitPending   || "Exit pending",  class: "pending" },
    entry_approved: { text: evI18n.statusEntryApproved || "Entry approved", class: "ok" },
    exit_approved:  { text: evI18n.statusExitApproved  || "Exit approved",  class: "ok" },
    entry_rejected: { text: evI18n.statusEntryRejected || "Entry rejected", class: "reject" },
    exit_rejected:  { text: evI18n.statusExitRejected  || "Exit rejected",  class: "reject" },
    cancelled:      { text: evI18n.statusCancelled     || "Cancelled",      class: "cancel" },
    submitted:      { text: evI18n.statusEntryPending  || "Entry pending",  class: "pending" }
  };
  return map[status] || { text: evI18n.statusUnknown || "Unknown", class: "pending" };
}

function fmtTime(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

Page({
  data: {
    i18n: buildI18n("admin_event_center"),
    evI18n: buildI18n("events"),
    common: buildI18n("common"),

    tabs: [],
    currentIndex: 0,
    currentKey: "pending",

    // per-tab states
    lists: {},
    loading: {},
    noMore: {},
    cursors: {},

    // time filter reserved
    startTime: null,
    endTime: null,

    // ui
    showTopBtn: false
  },

  onLoad() {
    this.initTabs();
  },

  onShow() {
    this.setData({
      i18n: buildI18n("admin_event_center"),
      evI18n: buildI18n("events"),
      common: buildI18n("common")
    });

    // ✅ 每次顯示都確保 tabs/state 有初始化（避免空白頁）
    if (!this.data.tabs || this.data.tabs.length === 0) this.initTabs();

    // ✅ 初次進來載入 current tab
    const key = this.data.currentKey || "pending";
    const list = (this.data.lists && this.data.lists[key]) || [];
    if (list.length === 0) {
      this.loadMore(key, true);
    }
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);

    const show = e.scrollTop > 420;
    if (show !== this.data.showTopBtn) this.setData({ showTopBtn: show });
  },

  onReachBottom() {
    // ✅ 捲到底，載入更多
    this.loadMore(this.data.currentKey, false);
  },

  onLangChange() {
    // ✅ 切換語言：tabs 會即時更新，但 lists 裡的 statusText/roleText 是 loadMore 時算好的
    // 所以要在語言切換後，把已載入的卡片文字重新套用一次
    const cur = this.data.currentKey;

    this.setData({
      i18n: buildI18n("admin_event_center"),
      evI18n: buildI18n("events"),
      common: buildI18n("common")
    }, () => {
      this.initTabs(cur);
      this.remapVisibleLists();
    });
  },

  onLogout() {},

  initTabs(forceKey) {
    const i18n = buildI18n("admin_event_center");
    const tabs = [
      { key: "pending",   label: i18n.tabPending   || "Pending" },
      { key: "approved",  label: i18n.tabApproved  || "Approved" },
      { key: "rejected",  label: i18n.tabRejected  || "Rejected" },
      { key: "cancelled", label: i18n.tabCancelled || "Cancelled" }
    ];

    const lists = { ...(this.data.lists || {}) };
    const loading = { ...(this.data.loading || {}) };
    const noMore = { ...(this.data.noMore || {}) };
    const cursors = { ...(this.data.cursors || {}) };

    for (const t of tabs) {
      if (!Array.isArray(lists[t.key])) lists[t.key] = [];
      if (typeof loading[t.key] !== "boolean") loading[t.key] = false;
      if (typeof noMore[t.key] !== "boolean") noMore[t.key] = false;
      if (typeof cursors[t.key] !== "number") cursors[t.key] = 0;
    }

    const key = forceKey || this.data.currentKey || "pending";
    const idx = Math.max(0, tabs.findIndex(x => x.key === key));

    this.setData({
      i18n,
      tabs,
      lists,
      loading,
      noMore,
      cursors,
      currentKey: tabs[idx] ? tabs[idx].key : "pending",
      currentIndex: idx
    });
  },

  // ✅ NEW: 語言切換後重算已載入卡片的顯示文字（不重新打 API）
  remapVisibleLists() {
    const lists = { ...(this.data.lists || {}) };
    const i18n = this.data.i18n || {};
    const evI18n = this.data.evI18n || {};

    for (const key of Object.keys(lists)) {
      const arr = Array.isArray(lists[key]) ? lists[key] : [];
      lists[key] = arr.map(ev => {
        const st = String(ev.status || "entry_pending");
        const meta = statusMetaForAdminTab(st, evI18n);

        const role = String(ev.role || "").trim();
        const roleText =
          role === "logistics" ? (i18n.roleLogistics || "Logistics")
        : role === "supplier"  ? (i18n.roleSupplier  || "Supplier")
        : role === "visitor"   ? (i18n.roleVisitor   || "Visitor")
        : (i18n.roleUnknown    || "Unknown");

        const name = String(
          ev.personName || ev.denorm_name || ev.name || ""
        ).trim() || (i18n.unknownName || "Unknown");

        const plate = String(
          ev.plateNumber || ev.denorm_plate || ev.plate || ""
        ).trim() || (i18n.unknownPlate || "N/A");

        return {
          ...ev,
          roleText,
          personName: name,
          plateNumber: plate,
          statusText: meta.text,
          statusClass: meta.class
        };
      });
    }

    this.setData({ lists });
  },

  onTabTap(e) {
    const key = e.currentTarget.dataset.key;
    const index = Number(e.currentTarget.dataset.index || 0);

    if (!key) return;

    this.setData({ currentKey: key, currentIndex: index });
    const list = this.data.lists[key] || [];
    if (list.length === 0) this.loadMore(key, true);
  },

  onSwiperChange(e) {
    const index = e.detail.current || 0;
    const tab = this.data.tabs[index];
    if (!tab) return;

    const key = tab.key;
    this.setData({ currentIndex: index, currentKey: key });

    const list = this.data.lists[key] || [];
    if (list.length === 0) this.loadMore(key, true);
  },

  scrollToTop() {
    wx.pageScrollTo({ scrollTop: 0, duration: 220 });
  },

  async loadMore(key, reset) {
    const loading = { ...(this.data.loading || {}) };
    const noMore = { ...(this.data.noMore || {}) };
    const cursors = { ...(this.data.cursors || {}) };
    const lists = { ...(this.data.lists || {}) };

    if (loading[key]) return;
    if (!reset && noMore[key]) return;

    loading[key] = true;
    this.setData({ loading });

    try {
      const cursor = reset ? 0 : (cursors[key] || 0);

      const res = await callFunction({
        name: "adminEventsList",
        data: {
          // ✅ 前後端欄位相容：兩個都帶
          tab: key,
          statusGroup: key,

          limit: 10,
          cursor,

          // reserved time filter
          startTime: this.data.startTime,
          endTime: this.data.endTime
        }
      });

      const arr = (res && res.events) || [];
      const evI18n = this.data.evI18n || {};
      const i18n = this.data.i18n || {};

      const mapped = arr.map(ev => {
        const st = String(ev.status || "entry_pending");
        const meta = statusMetaForAdminTab(st, evI18n);

        const role = String(ev.role || "").trim();
        const roleText =
          role === "logistics" ? (i18n.roleLogistics || "Logistics")
        : role === "supplier"  ? (i18n.roleSupplier  || "Supplier")
        : role === "visitor"   ? (i18n.roleVisitor   || "Visitor")
        : (i18n.roleUnknown    || "Unknown");

        const name = String(
          ev.personName || ev.denorm_name || ev.name || ""
        ).trim() || (i18n.unknownName || "Unknown");

        const plate = String(
          ev.plateNumber || ev.denorm_plate || ev.plate || ""
        ).trim() || (i18n.unknownPlate || "N/A");

        return {
          ...ev,
          createdAtText: fmtTime(ev.created_at || Date.now()),
          roleText,
          personName: name,
          plateNumber: plate,
          statusText: meta.text,
          statusClass: meta.class
        };
      });

      lists[key] = reset ? mapped : (lists[key] || []).concat(mapped);

      cursors[key] = (res && typeof res.nextCursor === "number")
        ? res.nextCursor
        : (cursor + mapped.length);

      const hasMore = !!(res && res.hasMore);
      noMore[key] = !hasMore;

      this.setData({ lists, cursors, noMore });

    } catch (e) {
      wx.showToast({ title: (e && e.message) || (this.data.i18n.loadFail || "Load failed"), icon: "none" });
      // 出錯也不要讓 UI 卡死
      noMore[key] = true;
      this.setData({ noMore });
    } finally {
      loading[key] = false;
      this.setData({ loading });
    }
  },

  openEvent() {
    // 你後續會做 detail / approve / reject，先留著
    wx.showToast({ title: this.data.i18n.todoOpenDetail || "Not implemented", icon: "none" });
  }
});
