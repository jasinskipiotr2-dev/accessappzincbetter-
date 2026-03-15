// miniprogram/pages/entry_info/entry_info.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

function fmtTime(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function statusMeta(status, i18n) {
  const map = {
    entry_pending:  { text: i18n.statusEntryPending  || "Entry pending review", class: "pending" },
    entry_approved: { text: i18n.statusEntryApproved || "Entry approved",       class: "ok" },
    exit_pending:   { text: i18n.statusExitPending   || "Exit pending review",  class: "pending" },
    exit_approved:  { text: i18n.statusExitApproved  || "Exit approved",        class: "ok" },
    entry_rejected: { text: i18n.statusEntryRejected || "Entry rejected",       class: "reject" },
    exit_rejected:  { text: i18n.statusExitRejected  || "Exit rejected",        class: "reject" },
    cancelled:      { text: i18n.statusCancelled     || "Cancelled",            class: "cancel" },
    submitted:      { text: i18n.statusEntryPending  || "Entry pending review", class: "pending" }
  };
  return map[status] || { text: i18n.statusUnknown || "Unknown status", class: "pending" };
}

function pickFontSizeByLen(text, rules, fallback) {
  const s = String(text || "");
  const n = s.length;
  for (const r of rules) {
    if (n <= r.max) return r.size;
  }
  return fallback;
}

function computeApplyExitBtnFontSize(i18n) {
  const text = (i18n && i18n.applyExit) || "Apply Exit";
  return pickFontSizeByLen(
    text,
    [{ max: 6, size: 46 }, { max: 10, size: 40 }, { max: 14, size: 34 }, { max: 99, size: 30 }],
    30
  );
}

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    eventId: "",
    i18n: buildI18n("entryInfo"),
    eventsI18n: buildI18n("events"),

    loading: false,
    event: null,

    canApplyExit: false,
    showExitPendingHint: false,

    applyExitBtnFontSize: 46
  },

  onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();
    const i18n = buildI18n("entryInfo");
    const eventsI18n = buildI18n("events");
    this.setData({
      role,
      eventId,
      i18n,
      eventsI18n,
      applyExitBtnFontSize: computeApplyExitBtnFontSize(i18n)
    });
  },

  onShow() {
    const i18n = buildI18n("entryInfo");
    const eventsI18n = buildI18n("events");
    this.setData({
      i18n,
      eventsI18n,
      applyExitBtnFontSize: computeApplyExitBtnFontSize(i18n)
    });
    this.loadEvent();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    const i18n = buildI18n("entryInfo");
    const eventsI18n = buildI18n("events");
    this.setData({
      i18n,
      eventsI18n,
      applyExitBtnFontSize: computeApplyExitBtnFontSize(i18n)
    });
    this.loadEvent();
  },

  onLogout() {},

  async loadEvent() {
    const { role, eventId } = this.data;
    if (!eventId) {
      this.setData({ event: null });
      return;
    }

    this.setData({ loading: true });
    try {
      const res = await callFunction({ name: "eventGet", data: { role, eventId } });
      const ev = res && res.event;
      if (!ev) {
        this.setData({ event: null, canApplyExit: false, showExitPendingHint: false });
        return;
      }

      const st = String(ev.status || "entry_pending");
      const meta = statusMeta(st, this.data.eventsI18n);

      // entry info fields (admin 可後續編輯)
      const lang = wx.getStorageSync("lang") || "eng";
      const gateText =
        (ev.entry_gate_i18n && ev.entry_gate_i18n[lang]) ||
        ev.entry_gate ||
        "";
      const noteText =
        (ev.entry_note_i18n && ev.entry_note_i18n[lang]) ||
        ev.entry_note ||
        "";

      const mapped = {
        ...ev,
        status: st,
        statusText: meta.text,
        statusClass: meta.class,
        createdAtText: fmtTime(ev.created_at || Date.now()),

        entryGateText: String(gateText || "").trim(),
        entryNoteText: String(noteText || "").trim(),
        entryMapUrl: String(ev.entry_map_url || "").trim()
      };

      this.setData({
        event: mapped,
        canApplyExit: (st === "entry_approved"),
        showExitPendingHint: (st === "exit_pending")
      });

    } catch (e) {
      wx.showToast({ title: e.message || "Load failed", icon: "none" });
      this.setData({ event: null, canApplyExit: false, showExitPendingHint: false });
    } finally {
      this.setData({ loading: false });
    }
  },

  goOffboarding() {
    wx.navigateTo({
      url: `/pages/offboarding/offboarding?role=${this.data.role}&eventId=${this.data.eventId}`
    });
  }
});
