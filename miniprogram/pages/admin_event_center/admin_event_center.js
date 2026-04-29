// miniprogram/pages/admin_event_detail/admin_event_center.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

const AEC_DIRTY_KEY = "__AEC_DIRTY_V1__";
const AEC_DIRTY_PAYLOAD_KEY = "__AEC_DIRTY_PAYLOAD_V1__";

function fmtTime(ts) {
  const d = new Date(Number(ts) || Date.now());
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function statusMetaForAdminTab(status, evI18n) {
  const i18n = evI18n || {};
  const map = {
    entry_pending:  { text: i18n.statusEntryPending  || "Entry pending", class: "pending" },
    entry_approved: { text: i18n.statusEntryApproved || "Entry approved", class: "ok" },
    exit_pending:   { text: i18n.statusExitPending   || "Exit pending", class: "pending" },
    exit_approved:  { text: i18n.statusExitApproved  || "Exit approved", class: "ok" },
    entry_rejected: { text: i18n.statusEntryRejected || "Entry rejected", class: "reject" },
    exit_rejected:  { text: i18n.statusExitRejected  || "Exit rejected", class: "reject" },
    cancelled:      { text: i18n.statusCancelled     || "Cancelled", class: "cancel" },
    submitted:      { text: i18n.statusEntryPending  || "Entry pending", class: "pending" }
  };
  return map[status] || { text: i18n.statusUnknown || "Unknown", class: "pending" };
}

function roleToText(role, i18n) {
  const t = i18n || {};
  if (role === "logistics") return t.roleLogistics || "Logistics";
  if (role === "supplier")  return t.roleSupplier  || "Supplier";
  if (role === "visitor")   return t.roleVisitor   || "Visitor";
  return t.roleUnknown || "Unknown";
}

/** ✅ NEW: list badge helper */
function listBadgeFromStatus(listStatus, i18n) {
  const st = String(listStatus || "").trim();
  const t = i18n || {};
  if (st === "black") return { text: t.badgeBlack || "BLACK", cls: "black" };
  if (st === "white") return { text: t.badgeWhite || "WHITE", cls: "white" };
  return { text: "", cls: "" };
}

function mapEventForUI(ev, i18n, evI18n) {
  const st = String((ev && ev.status) || "entry_pending");
  const meta = statusMetaForAdminTab(st, evI18n);

  const nameRaw = String((ev && ev.personName) || "").trim();
  const plateRaw = String((ev && ev.plateNumber) || "").trim();

  const nameText = nameRaw || ((i18n && i18n.unknownName) || "Unknown");
  const plateText = plateRaw || ((i18n && i18n.unknownPlate) || "No plate");

  // ✅ NEW: accept list status from API (compatible field names)
  const listStatus =
    String((ev && (ev.listStatus ?? ev.listType ?? ev.visitorListType ?? ev.visitor_list_type)) || "").trim();

  const b = listBadgeFromStatus(listStatus, i18n);

  return {
    ...ev,
    status: st,

    createdAtText: fmtTime((ev && (ev.created_at || ev.createdAt)) || Date.now()),
    statusText: meta.text,
    statusClass: meta.class,
    roleText: roleToText(String((ev && ev.role) || "").trim(), i18n),

    nameText,
    plateText,

    // canonical fields (keep UI bindings consistent)
    personName: nameText,
    plateNumber: plateText,

    // ✅ NEW: expose list badge for UI
    listStatus,
    listBadge: b.text,
    listBadgeClass: b.cls
  };
}

function isValidDateStr(s) {
  return !!String(s || "").match(/^\d{4}-\d{2}-\d{2}$/);
}

function dateToStartMs(dateStr) {
  if (!isValidDateStr(dateStr)) return 0;
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

function dateToEndMs(dateStr) {
  if (!isValidDateStr(dateStr)) return 0;
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("adminEventCenter"),
    evI18n: buildI18n("events"),
    appVersion: APP_VERSION,

    tabs: [],
    currentKey: "pending",
    currentIndex: 0,

    lists: {},
    loading: {},
    noMore: {},
    cursors: {},

    // filters
    filters: {
      q: "",
      startDate: "",
      endDate: ""
    },
    filtersOn: false,

    // ✅ collapsible UI state
    filterOpen: false,
    searchFocus: false,

    showTopBtn: false
  },

  onLoad() {
    this.initTabs();
    const key = this.data.currentKey || "pending";
    if (this.getList(key).length === 0) this.loadMore(key, true);
  },

  onShow() {
    this.refreshI18n();

    if (!this.data.tabs || this.data.tabs.length === 0) {
      this.initTabs(this.data.currentKey || "pending");
    }
    this.refreshIfDirty();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);

    const show = (e && e.scrollTop > 500);
    if (show !== this.data.showTopBtn) this.setData({ showTopBtn: show });
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.refreshI18n();
  },

  refreshI18n() {
    this.setData({
      i18n: buildI18n("adminEventCenter"),
      evI18n: buildI18n("events"),
      appVersion: APP_VERSION
    });
    this.initTabs(this.data.currentKey);
    this.remapVisibleLists();
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");
    if (modal && modal.show) modal.show();
  },

  initTabs(forceKey) {
    const i18n = this.data.i18n || {};
    const tabs = [
      { key: "pending",   label: i18n.tabPending   || "Pending",   cls: "pending" },
      { key: "approved",  label: i18n.tabApproved  || "Approved",  cls: "ok" },
      { key: "rejected",  label: i18n.tabRejected  || "Rejected",  cls: "reject" },
      { key: "cancelled", label: i18n.tabCancelled || "Cancelled", cls: "cancel" }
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
      tabs,
      lists,
      loading,
      noMore,
      cursors,
      currentKey: tabs[idx] ? tabs[idx].key : "pending",
      currentIndex: idx
    });
  },

  getList(key) {
    return (this.data.lists && this.data.lists[key]) || [];
  },

  getLoading(key) {
    return !!(this.data.loading && this.data.loading[key]);
  },

  getNoMore(key) {
    return !!(this.data.noMore && this.data.noMore[key]);
  },

  remapVisibleLists() {
    const lists = { ...(this.data.lists || {}) };
    const i18n = this.data.i18n || {};
    const evI18n = this.data.evI18n || {};

    for (const key of Object.keys(lists)) {
      const arr = Array.isArray(lists[key]) ? lists[key] : [];
      lists[key] = arr.map(ev => mapEventForUI(ev, i18n, evI18n));
    }
    this.setData({ lists });
  },

  refreshIfDirty() {
    const dirty = wx.getStorageSync(AEC_DIRTY_KEY);
    if (!dirty) return;

    wx.removeStorageSync(AEC_DIRTY_KEY);
    wx.removeStorageSync(AEC_DIRTY_PAYLOAD_KEY);

    this.resetAllTabsAndReloadCurrent();
  },

  resetAllTabsAndReloadCurrent() {
    const lists = { ...(this.data.lists || {}) };
    const cursors = { ...(this.data.cursors || {}) };
    const noMore = { ...(this.data.noMore || {}) };
    const loading = { ...(this.data.loading || {}) };

    (this.data.tabs || []).forEach((t) => {
      lists[t.key] = [];
      cursors[t.key] = 0;
      noMore[t.key] = false;
      loading[t.key] = false;
    });

    this.setData({ lists, cursors, noMore, loading }, () => {
      const key = this.data.currentKey || "pending";
      this.loadMore(key, true);
    });
  },

  onTabTap(e) {
    this.closeFilter();

    const key = e.currentTarget.dataset.key;
    const index = Number(e.currentTarget.dataset.index || 0);
    if (!key) return;

    this.setData({ currentKey: key, currentIndex: index });
    if (this.getList(key).length === 0) this.loadMore(key, true);
  },

  onSwiperChange(e) {
    this.closeFilter();

    const index = e.detail.current || 0;
    const tab = (this.data.tabs || [])[index];
    if (!tab) return;

    const key = tab.key;
    if (key === this.data.currentKey) return;

    this.setData({ currentIndex: index, currentKey: key });
    if (this.getList(key).length === 0) this.loadMore(key, true);
  },

  onListReachBottom(e) {
    const key = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.key) || this.data.currentKey;
    this.loadMore(key, false);
  },

  scrollToTop() {
    wx.pageScrollTo({ scrollTop: 0, duration: 220 });
  },

  // -----------------------
  // ✅ Collapsible filter UI
  // -----------------------
  setSearchFocus(on) {
    this.setData({ searchFocus: false }, () => {
      if (on) this.setData({ searchFocus: true });
    });
  },

  openFilter() {
    if (this.data.filterOpen) return;
    this.setData({ filterOpen: true }, () => this.setSearchFocus(true));
  },

  closeFilter() {
    if (!this.data.filterOpen) return;
    this.setData({ filterOpen: false, searchFocus: false });
  },

  toggleFilter() {
    const next = !this.data.filterOpen;
    if (next) this.openFilter();
    else this.closeFilter();
  },

  // -----------------------
  // ✅ Filter handlers
  // -----------------------
  onSearchInput(e) {
    const v = (e && e.detail && e.detail.value) || "";
    this.setData({ "filters.q": v });
  },

  onStartDateChange(e) {
    const v = (e && e.detail && e.detail.value) || "";
    this.setData({ "filters.startDate": v });
  },

  onEndDateChange(e) {
    const v = (e && e.detail && e.detail.value) || "";
    this.setData({ "filters.endDate": v });
  },

  applyFilters() {
    const i18n = this.data.i18n || {};
    const { q, startDate, endDate } = this.data.filters || {};

    if (startDate && endDate && isValidDateStr(startDate) && isValidDateStr(endDate)) {
      if (dateToStartMs(startDate) > dateToEndMs(endDate)) {
        wx.showToast({ title: i18n.invalidDate || "Invalid date range", icon: "none" });
        return;
      }
    }

    const filtersOn = !!(String(q || "").trim() || startDate || endDate);
    this.setData({ filtersOn }, () => {
      this.resetCurrentTabAndReload();
      this.closeFilter();
      wx.pageScrollTo({ scrollTop: 0, duration: 180 });
    });
  },

  clearFilters() {
    this.setData(
      { filters: { q: "", startDate: "", endDate: "" }, filtersOn: false },
      () => {
        this.resetCurrentTabAndReload();
        this.closeFilter();
        wx.pageScrollTo({ scrollTop: 0, duration: 180 });
      }
    );
  },

  resetCurrentTabAndReload() {
    const key = this.data.currentKey || "pending";
    const lists = { ...(this.data.lists || {}) };
    const cursors = { ...(this.data.cursors || {}) };
    const noMore = { ...(this.data.noMore || {}) };
    const loading = { ...(this.data.loading || {}) };

    lists[key] = [];
    cursors[key] = 0;
    noMore[key] = false;
    loading[key] = false;

    this.setData({ lists, cursors, noMore, loading }, () => {
      this.loadMore(key, true);
    });
  },

  // -----------------------
  // ✅ Load
  // -----------------------
  async loadMore(key, reset) {
    if (this.getLoading(key)) return;
    if (!reset && this.getNoMore(key)) return;

    const loading = { ...(this.data.loading || {}) };
    const noMore = { ...(this.data.noMore || {}) };
    const cursors = { ...(this.data.cursors || {}) };
    const lists = { ...(this.data.lists || {}) };

    loading[key] = true;
    this.setData({ loading });

    try {
      const cursor = reset ? 0 : (cursors[key] || 0);

      const { q, startDate, endDate } = this.data.filters || {};
      const startTime = startDate ? dateToStartMs(startDate) : "";
      const endTime = endDate ? dateToEndMs(endDate) : "";

      const res = await callFunction({
        name: "adminEventsList",
        data: {
          tab: key,
          statusGroup: key,
          limit: 10,
          cursor,
          startTime,
          endTime,
          q: String(q || "").trim(),
          startDate: startDate || "",
          endDate: endDate || ""
        }
      });

      const arr = (res && res.events) || [];
      const i18n = this.data.i18n || {};
      const evI18n = this.data.evI18n || {};
      const mapped = arr.map(ev => mapEventForUI(ev, i18n, evI18n));

      lists[key] = reset ? mapped : (lists[key] || []).concat(mapped);

      cursors[key] = (res && typeof res.nextCursor === "number")
        ? res.nextCursor
        : (cursor + mapped.length);

      noMore[key] = !(res && res.hasMore);

      this.setData({ lists, cursors, noMore });
    } catch (e) {
      wx.showToast({
        title: (e && e.message) || (this.data.i18n.loadFail || "Load failed"),
        icon: "none"
      });
      noMore[key] = true;
      this.setData({ noMore });
    } finally {
      loading[key] = false;
      this.setData({ loading });
    }
  },

  openEvent(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;

    wx.navigateTo({
      url: `/pages/admin_event_detail/admin_event_detail?id=${encodeURIComponent(id)}`
    });
  }
});