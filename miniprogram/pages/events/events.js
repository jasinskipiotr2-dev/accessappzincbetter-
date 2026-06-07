// miniprogram/pages/events/events.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const {
  fmtTime,
  isAdminFromAuth,
  statusMeta
} = require("../../utils/page-common");

const ROLE_LIST = ["logistics", "supplier", "visitor"];
const PAGE_SIZE_PER_ROLE = 50;

function clearDraftByRole(role) {
  wx.removeStorageSync(`OB_BASIC_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_BASIC_RECORD_ID_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_RECORD_ID_V1_${role}`);
  wx.removeStorageSync(`BF_DRAFT_V1_${role}`);
  wx.removeStorageSync(`SA_DRAFT_V1_${role}`);
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function todayDateKey() {
  const d = new Date();

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function dateKeyFromTs(ts) {
  const n = Number(ts);

  if (!n) return "";

  const d = new Date(n);

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function safeStr(v) {
  return String(v == null ? "" : v).trim();
}

function pickPlannedEntryDate(ev) {
  return safeStr(
    ev.plannedEntryDate ||
    ev.planned_entry_date ||
    ev.entryDate ||
    ev.entry_date ||
    ""
  );
}

function eventDateKey(ev) {
  return pickPlannedEntryDate(ev) || dateKeyFromTs(ev.created_at || ev.updated_at);
}

function shouldShowInHistory(ev, today) {
  const st = safeStr(ev.status || "entry_pending");
  const d = eventDateKey(ev);

  if (st === "cancelled") return true;
  if (st === "entry_rejected") return true;

  if (st === "entry_approved") return false;
  if (st === "exit_pending") return false;
  if (st === "exit_rejected") return false;

  if (st === "exit_approved") return !!d && d < today;

  return !!d && d < today;
}

function compareHistoryEvents(a, b) {
  const ad = eventDateKey(a);
  const bd = eventDateKey(b);

  if (ad !== bd) return ad > bd ? -1 : 1;

  const at = Number(a.created_at || 0);
  const bt = Number(b.created_at || 0);

  return bt - at;
}

function roleText(role, i18n) {
  if (role === "logistics") return i18n.roleLogistics || "Logistics";
  if (role === "supplier") return i18n.roleSupplier || "Supplier";
  if (role === "visitor") return i18n.roleVisitor || "Visitor";

  return i18n.roleUnknown || role || "";
}

function pickDisplayTitle(ev, i18n) {
  const title = safeStr(ev.eventTitle || ev.event_title || ev.title || "");

  if (title) return title;

  const role = safeStr(ev.role);

  if (role === "logistics") return i18n.defaultLogisticsTitle || "Logistics entry";
  if (role === "supplier") return i18n.defaultSupplierTitle || "Supplier entry";
  if (role === "visitor") return i18n.defaultVisitorTitle || "Visitor entry";

  return i18n.defaultEventTitle || "Entry application";
}

function displayMetaForEvent(ev, i18n) {
  const st = safeStr(ev.status || "entry_pending");
  const meta = statusMeta(st, i18n);

  return {
    status: st,
    rawStatus: st,
    statusText: meta.text,
    statusClass: meta.class
  };
}

Page({
  data: {
    topbarHeightPx: 98,

    i18n: buildI18n("events"),
    common: buildI18n("common"),

    canSwitchAdmin: false,
    appVersion: APP_VERSION,

    loading: false,
    events: [],

    loaded: false
  },

  onLoad() {
    this.refreshI18n();
  },

  onShow() {
    this.refreshI18n();
    this.loadHistoryEvents();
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
    this.loadHistoryEvents();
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
    ROLE_LIST.forEach(clearDraftByRole);
  },

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  async loadHistoryEvents() {
    if (this.data.loading) return;

    this.setData({
      loading: true,
      loaded: false
    });

    try {
      const today = todayDateKey();
      const i18n = this.data.i18n || {};

      const results = await Promise.all(
        ROLE_LIST.map(async (role) => {
          try {
            const res = await callFunction({
              name: "eventsList",
              data: {
                role,
                limit: PAGE_SIZE_PER_ROLE,
                cursor: 0
              }
            });

            return ((res && res.events) || []).map((ev) => ({
              ...ev,
              role: ev.role || role
            }));
          } catch (_) {
            return [];
          }
        })
      );

      const list = results
        .reduce((acc, arr) => acc.concat(arr), [])
        .filter((ev) => ev && ev._id)
        .filter((ev) => shouldShowInHistory(ev, today))
        .sort(compareHistoryEvents);

      const mapped = list.map((ev) => {
        const display = displayMetaForEvent(ev, i18n);
        const planned = eventDateKey(ev);

        return {
          ...ev,
          rawStatus: display.rawStatus,
          status: display.status,
          statusText: display.statusText,
          statusClass: display.statusClass,
          roleText: roleText(ev.role, i18n),
          displayTitle: pickDisplayTitle(ev, i18n),
          plannedEntryDateText: planned || "-",
          createdAtText: fmtTime(ev.created_at || ev.updated_at || Date.now()),
          summary: ev.summary || i18n.itemSummaryFallback || ""
        };
      });

      this.setData({
        events: mapped,
        loaded: true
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

  onListReachBottom() {},

  openEvent(e) {
    const id = e.currentTarget.dataset.id;
    const status = e.currentTarget.dataset.status;
    const role = e.currentTarget.dataset.role || "logistics";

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