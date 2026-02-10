// miniprogram/pages/admin_event_center/admin_event_center.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

// ✅ dirty flag keys: admin_event_detail -> admin_event_center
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

    // 舊資料相容：submitted 視為入廠審核中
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

/**
 * ✅ 修正重點：
 * 你的 DB event 真實欄位是 personName / plateNumber
 * 但這裡之前沒讀，導致永遠落到 unknown
 *
 * 同時仍保留：
 * - _nameRaw/_plateRaw 優先（即使是 "" 也會被視為 raw，避免語言切換污染）
 * - denorm_name/denorm_plate 等後端 denormalize 欄位
 */
function extractRawName(ev) {
  return String(
    ev?._nameRaw ??              // ✅ 有就用（就算是 "" 也不 fallback）
    ev?.denorm_name ??
    ev?.name ??
    ev?.personName ??            // ✅ DB 真實欄位（第一次拿到資料時要靠它）
    ""
  ).trim();
}

function extractRawPlate(ev) {
  return String(
    ev?._plateRaw ??             // ✅ 有就用（就算是 "" 也不 fallback）
    ev?.denorm_plate ??
    ev?.plate ??
    ev?.plateNumber ??           // ✅ DB 真實欄位（第一次拿到資料時要靠它）
    ""
  ).trim();
}

function mapEventForUI(ev, i18n, evI18n) {
  const st = String(ev.status || "entry_pending");
  const meta = statusMetaForAdminTab(st, evI18n);

  const nameRaw = extractRawName(ev);
  const plateRaw = extractRawPlate(ev);

  const nameText = nameRaw || (i18n.unknownName || "Unknown");
  const plateText = plateRaw || (i18n.unknownPlate || "No plate");

  return {
    ...ev,
    status: st,

    // ✅ 保留 raw，之後語言切換用它重算
    _nameRaw: nameRaw,
    _plateRaw: plateRaw,

    createdAtText: fmtTime(ev.created_at || ev.createdAt || Date.now()),
    statusText: meta.text,
    statusClass: meta.class,
    roleText: roleToText(String(ev.role || "").trim(), i18n),

    // ✅ 兩套欄位都給，避免你 wxml 用 nameText/plateText 或 personName/plateNumber 不一致
    nameText,
    plateText,
    personName: nameText,
    plateNumber: plateText
  };
}

Page({
  data: {
    i18n: buildI18n("admin_event_center"),
    evI18n: buildI18n("events"),

    tabs: [],
    currentKey: "pending",
    currentIndex: 0,

    lists: {},
    loading: {},
    noMore: {},
    cursors: {},

    // reserved time filter
    startTime: "",
    endTime: ""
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
  },

  onLangChange() {
    this.refreshI18n();
  },

  refreshI18n() {
    this.setData({
      i18n: buildI18n("adminEventCenter"),
      evI18n: buildI18n("events")
    });
    this.initTabs(this.data.currentKey);
    this.remapVisibleLists();
  },

  onLogout() {},

  initTabs(forceKey) {
    const i18n = this.data.i18n || {};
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
    const key = e.currentTarget.dataset.key;
    const index = Number(e.currentTarget.dataset.index || 0);
    if (!key) return;

    this.setData({ currentKey: key, currentIndex: index });
    const list = this.getList(key);
    if (list.length === 0) this.loadMore(key, true);
  },

  onSwiperChange(e) {
    const index = e.detail.current || 0;
    const tab = (this.data.tabs || [])[index];
    if (!tab) return;

    const key = tab.key;
    if (key === this.data.currentKey) return;

    this.setData({ currentIndex: index, currentKey: key });
    if (this.getList(key).length === 0) this.loadMore(key, true);
  },

  onReachBottom() {
    this.loadMore(this.data.currentKey, false);
  },

  scrollToTop() {
    wx.pageScrollTo({ scrollTop: 0, duration: 220 });
  },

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

      const res = await callFunction({
        name: "adminEventsList",
        data: {
          tab: key,
          statusGroup: key,
          limit: 10,
          cursor,
          startTime: this.data.startTime,
          endTime: this.data.endTime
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
