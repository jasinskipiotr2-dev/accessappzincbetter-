// miniprogram/pages/offboarding/offboarding.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

function exitDraftKey(role, eventId) { return `EX_DRAFT_V1_${role}_${eventId}`; }
function exitDoneKey(role, eventId) { return `EX_DONE_V1_${role}_${eventId}`; }
function exitRecordIdKey(role, eventId) { return `EX_RECORD_ID_V1_${role}_${eventId}`; }

// ✅ FIX: return to the existing events page in the stack (pop entry_info/offboarding)
// - If found "pages/events/events" in stack: navigateBack to it
// - Else: redirectTo events
function backToEventsOrFallback(role) {
  const pages = getCurrentPages() || [];
  if (pages.length >= 2) {
    // find the nearest events page in stack (from top-1 downward)
    for (let i = pages.length - 2; i >= 0; i--) {
      const p = pages[i];
      if (p && p.route === "pages/events/events") {
        const delta = (pages.length - 1) - i; // pop until that events page
        wx.navigateBack({ delta });
        return;
      }
    }
  }
  wx.redirectTo({ url: `/pages/events/events?role=${role}` });
}

function pickFontSizeByLen(text, rules, fallback) {
  const s = String(text || "");
  const n = s.length;
  for (const r of rules) {
    if (n <= r.max) return r.size;
  }
  return fallback;
}

function computeBtnState(i18n, status) {
  const submitText = (status === "exit_rejected")
    ? ((i18n && i18n.resubmit) || "Modify and resubmit")
    : ((i18n && i18n.submit) || "Submit for review");

  const cancelText = ((i18n && i18n.cancelExit) || "Cancel exit");

  const submitBtnFontSize = pickFontSizeByLen(
    submitText,
    [{ max: 6, size: 46 }, { max: 10, size: 40 }, { max: 14, size: 34 }, { max: 99, size: 30 }],
    30
  );

  const cancelExitBtnFontSize = pickFontSizeByLen(
    cancelText,
    [{ max: 6, size: 40 }, { max: 10, size: 36 }, { max: 14, size: 32 }, { max: 99, size: 30 }],
    30
  );

  return { submitText, submitBtnFontSize, cancelExitBtnFontSize };
}

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    eventId: "",

    i18n: buildI18n("offboarding"),
    common: buildI18n("common"),

    loading: false,
    event: null,
    eventStatus: "",

    // step
    exitDone: false,
    stepTitle: "",
    stepDesc: "",

    // actions
    canShowSubmit: false,
    canSubmit: false,
    submitText: "",
    submitHint: "",
    showPendingHint: false,
    canCancelExit: false,

    submitBtnFontSize: 46,
    cancelExitBtnFontSize: 40
  },

  onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();
    const i18n = buildI18n("offboarding");
    const common = buildI18n("common");
    const btnState = computeBtnState(i18n, "");
    this.setData({
      role,
      eventId,
      i18n,
      common,
      submitText: btnState.submitText,
      submitBtnFontSize: btnState.submitBtnFontSize,
      cancelExitBtnFontSize: btnState.cancelExitBtnFontSize
    });
    this.computeStepTexts();
  },

  onShow() {
    const i18n = buildI18n("offboarding");
    const common = buildI18n("common");
    const btnState = computeBtnState(i18n, this.data.eventStatus || "");
    this.setData({
      i18n,
      common,
      submitText: btnState.submitText,
      submitBtnFontSize: btnState.submitBtnFontSize,
      cancelExitBtnFontSize: btnState.cancelExitBtnFontSize
    });
    this.computeStepTexts();
    this.refresh();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    const i18n = buildI18n("offboarding");
    const common = buildI18n("common");
    const btnState = computeBtnState(i18n, this.data.eventStatus || "");
    this.setData({
      i18n,
      common,
      submitText: btnState.submitText,
      submitBtnFontSize: btnState.submitBtnFontSize,
      cancelExitBtnFontSize: btnState.cancelExitBtnFontSize
    });
    this.computeStepTexts();
    this.refresh();
  },

  onLogout() {},

  computeStepTexts() {
    const { role, i18n } = this.data;

    if (role === "logistics") {
      this.setData({
        stepTitle: i18n.stepExitFormTitle || "Waybill / Exit Form",
        stepDesc: i18n.stepExitFormDesc || "Fill out shipping / waybill information for exit."
      });
    } else {
      this.setData({
        stepTitle: i18n.stepNoNeedTitle || "No additional form",
        stepDesc: i18n.stepNoNeedDesc || "No exit form is required for your role."
      });
    }
  },

  readExitDoneLocal() {
    const { role, eventId } = this.data;
    if (!eventId) return false;

    if (role !== "logistics") return true; // supplier/visitor: always ok
    return !!wx.getStorageSync(exitDoneKey(role, eventId));
  },

  async refresh() {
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
        this.setData({ event: null });
        return;
      }

      const st = String(ev.status || "");
      const exitDone = this.readExitDoneLocal();

      // ✅ permission rules
      const canEdit = (st === "entry_approved" || st === "exit_rejected");
      const isPending = (st === "exit_pending");

      const canShowSubmit = canEdit;
      const canSubmit = canEdit && exitDone;

      const btnState = computeBtnState(this.data.i18n, st);

      const submitHint = (this.data.role === "logistics")
        ? (this.data.i18n.submitHintNeedExitForm || "Please complete the waybill form first.")
        : (this.data.i18n.submitHintGeneric || "Incomplete.");

      // ✅ cancel exit allowed in pending / rejected
      const canCancelExit = (st === "exit_pending" || st === "exit_rejected");

      this.setData({
        event: ev,
        eventStatus: st,
        exitDone,

        canShowSubmit,
        canSubmit,
        submitText: btnState.submitText,
        submitBtnFontSize: btnState.submitBtnFontSize,
        cancelExitBtnFontSize: btnState.cancelExitBtnFontSize,
        submitHint,

        showPendingHint: isPending,
        canCancelExit
      });

    } catch (e) {
      wx.showToast({ title: e.message || "Load failed", icon: "none" });
      this.setData({ event: null });
    } finally {
      this.setData({ loading: false });
    }
  },

  goExitForm() {
    const { role, eventId, eventStatus } = this.data;

    // supplier/visitor: no need
    if (role !== "logistics") {
      wx.showToast({ title: this.data.i18n.noNeedToast || "No form required", icon: "none" });
      return;
    }

    // pending: disable editing
    if (eventStatus === "exit_pending") {
      wx.showToast({ title: this.data.i18n.pendingNoEditToast || "Pending review. Editing is disabled.", icon: "none" });
      return;
    }

    wx.navigateTo({
      url: `/pages/exit_form/exit_form?role=${role}&eventId=${eventId}`
    });
  },

  async finalSubmit() {
    if (!this.data.canSubmit) return;

    const { role, eventId, eventStatus } = this.data;

    // ✅ only entry_approved / exit_rejected
    if (!(eventStatus === "entry_approved" || eventStatus === "exit_rejected")) return;

    const exitFormId = String(wx.getStorageSync(exitRecordIdKey(role, eventId)) || "").trim();

    try {
      if (eventStatus === "exit_rejected") {
        await callFunction({
          name: "eventExitResubmit",
          data: { role, eventId, exitFormId }
        });
      } else {
        await callFunction({
          name: "eventExitSubmit",
          data: { role, eventId, exitFormId }
        });
      }

      wx.showToast({ title: this.data.i18n.submitted || "Submitted", icon: "success" });

      // ✅ 不清 exit draft（你要求保留）
      backToEventsOrFallback(role);

    } catch (e) {
      wx.showToast({ title: e.message || "Submit failed", icon: "none" });
    }
  },

  cancelExit() {
    const i18n = this.data.i18n;
    wx.showModal({
      title: i18n.cancelConfirmTitle || "Confirm",
      content: i18n.cancelConfirmBody || "Cancel exit request and go back to entry approved?",
      confirmText: i18n.confirm || "Confirm",
      cancelText: i18n.cancel || "Back",
      confirmColor: "#b42318",
      success: async (r) => {
        if (!r.confirm) return;

        try {
          await callFunction({
            name: "eventExitCancel",
            data: { role: this.data.role, eventId: this.data.eventId }
          });

          wx.showToast({ title: i18n.cancelledToast || "Cancelled", icon: "success" });

          // ✅ 回到 entry_info（你規格）
          wx.redirectTo({
            url: `/pages/entry_info/entry_info?role=${this.data.role}&eventId=${this.data.eventId}`
          });

        } catch (e) {
          wx.showToast({ title: e.message || "Cancel failed", icon: "none" });
        }
      }
    });
  }
});
