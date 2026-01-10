// miniprogram/pages/onboarding/onboarding.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

function keyBasicDone(role) { return `OB_BASIC_DONE_V1_${role}`; }
function keySafetyDone(role) { return `OB_SAFETY_DONE_V1_${role}`; }
function keyBasicRecordId(role) { return `OB_BASIC_RECORD_ID_V1_${role}`; }
function keySafetyRecordId(role) { return `OB_SAFETY_RECORD_ID_V1_${role}`; }

function keyBasicDraft(role) { return `BF_DRAFT_V1_${role}`; }
function keySafetyDraft(role) { return `SA_DRAFT_V1_${role}`; }

function clearDraftByRole(role) {
  wx.removeStorageSync(keyBasicDone(role));
  wx.removeStorageSync(keySafetyDone(role));
  wx.removeStorageSync(keyBasicRecordId(role));
  wx.removeStorageSync(keySafetyRecordId(role));
  wx.removeStorageSync(keyBasicDraft(role));
  wx.removeStorageSync(keySafetyDraft(role));
}

function setBasicDraft(role, basicFormRecord) {
  const form =
    (basicFormRecord && basicFormRecord.form && typeof basicFormRecord.form === "object")
      ? basicFormRecord.form
      : (basicFormRecord || {});
  wx.setStorageSync(keyBasicDraft(role), JSON.stringify(form));
}

function setSafetyDraft(role, safetyRecord) {
  const signaturePath =
    (safetyRecord && (safetyRecord.signaturePath || (safetyRecord.signature && safetyRecord.signature.value))) || "";

  wx.setStorageSync(keySafetyDraft(role), JSON.stringify({
    hasRead: true,
    agreeChecked: true,
    signaturePath
  }));
}

function backToEventsOrFallback(role) {
  const pages = getCurrentPages();
  if (pages && pages.length >= 2) {
    const prev = pages[pages.length - 2];
    if (prev && prev.route === "pages/events/events") {
      wx.navigateBack({ delta: 1 });
      return;
    }
  }
  wx.redirectTo({ url: `/pages/events/events?role=${role}` });
}

/* ✅ 依文字長度選字體大小（不改版面，只改字級避免擠爆） */
function pickFontSizeByLen(text, rules, fallback) {
  const s = String(text || "");
  const n = s.length;
  for (const r of rules) {
    if (n <= r.max) return r.size;
  }
  return fallback;
}

function computeBtnState(isExistingEvent, i18n) {
  const submitText = (isExistingEvent ? (i18n.resubmit || i18n.submit) : i18n.submit) || "Submit";
  const cancelText = i18n.cancelEntry || "Cancel";

  const submitBtnFontSize = pickFontSizeByLen(
    submitText,
    [
      { max: 6, size: 46 },
      { max: 10, size: 40 },
      { max: 14, size: 34 },
      { max: 99, size: 30 }
    ],
    30
  );

  const cancelEntryBtnFontSize = pickFontSizeByLen(
    cancelText,
    [
      { max: 6, size: 40 },
      { max: 10, size: 36 },
      { max: 14, size: 32 },
      { max: 99, size: 30 }
    ],
    30
  );

  return { submitText, submitBtnFontSize, cancelEntryBtnFontSize };
}

Page({
  data: {
    role: "logistics",
    i18n: buildI18n("onboarding"),
    common: buildI18n("common"),

    basicDone: false,
    safetyDone: false,
    canSubmit: false,

    // existing event mode
    isExistingEvent: false,
    eventId: "",
    eventStatus: "",

    // UI control
    canShowSubmit: true,
    submitText: "",
    canCancelEntry: false,

    // ✅ button font size (auto)
    submitBtnFontSize: 46,
    cancelEntryBtnFontSize: 40,

    // internal flags
    _navigatingToChild: false,
    _submitted: false
  },

  onLoad(options) {
    const role = options.role || "logistics";
    const isNew = String(options.new || "") === "1";
    const eventId = String(options.eventId || "").trim();

    const i18n = buildI18n("onboarding");
    const common = buildI18n("common");

    const isExistingEvent = !!eventId;
    const { submitText, submitBtnFontSize, cancelEntryBtnFontSize } = computeBtnState(isExistingEvent, i18n);

    // ✅ existing event
    if (eventId) {
      this.setData({
        role,
        i18n,
        common,
        isExistingEvent: true,
        eventId,
        submitText,
        submitBtnFontSize,
        cancelEntryBtnFontSize,
        canShowSubmit: true
      });
      return;
    }

    // ✅ new flow: clear draft
    if (isNew) clearDraftByRole(role);

    this.setData({
      role,
      i18n,
      common,
      isExistingEvent: false,
      eventId: "",
      eventStatus: "",
      submitText,
      submitBtnFontSize,
      cancelEntryBtnFontSize,
      canShowSubmit: true,
      canCancelEntry: false
    });
  },

  async onShow() {
    const i18n = buildI18n("onboarding");
    const common = buildI18n("common");

    const { submitText, submitBtnFontSize, cancelEntryBtnFontSize } =
      computeBtnState(this.data.isExistingEvent, i18n);

    this.setData({
      i18n,
      common,
      _navigatingToChild: false,
      submitText,
      submitBtnFontSize,
      cancelEntryBtnFontSize
    });

    if (this.data.isExistingEvent) {
      await this.refreshExistingEvent();
    } else {
      this.refreshState();
    }
  },

  onHide() {
    if (this.data.isExistingEvent) return;
    if (!this.data._navigatingToChild && !this.data._submitted) {
      clearDraftByRole(this.data.role);
    }
  },

  onUnload() {
    if (this.data.isExistingEvent) return;
    if (!this.data._navigatingToChild && !this.data._submitted) {
      clearDraftByRole(this.data.role);
    }
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    const i18n = buildI18n("onboarding");
    const common = buildI18n("common");

    const { submitText, submitBtnFontSize, cancelEntryBtnFontSize } =
      computeBtnState(this.data.isExistingEvent, i18n);

    this.setData({
      i18n,
      common,
      submitText,
      submitBtnFontSize,
      cancelEntryBtnFontSize
    });

    if (this.data.isExistingEvent) {
      this.refreshExistingEvent();
    } else {
      this.refreshState();
    }
  },

  onLogout() {},

  refreshState() {
    const role = this.data.role;
    const basicDone = !!wx.getStorageSync(keyBasicDone(role));
    const safetyDone = !!wx.getStorageSync(keySafetyDone(role));

    this.setData({
      basicDone,
      safetyDone,
      canSubmit: basicDone && safetyDone,
      canShowSubmit: true,      // new event: always show submit
      canCancelEntry: false
    });
  },

  async refreshExistingEvent() {
    try {
      const role = this.data.role;

      const res = await callFunction({
        name: "eventGet",
        data: { role, eventId: this.data.eventId }
      });

      const ev = res && res.event;
      const st = String((ev && ev.status) || "");

      /**
       * ✅ 新規則：
       * - entry_pending / submitted：不能 resubmit，只能取消入廠
       * - entry_rejected：可以 resubmit + 取消入廠
       * - 其他狀態：都不能操作
       */
      const canResubmit = (st === "entry_rejected");
      const canCancel = (st === "entry_pending" || st === "entry_rejected" || st === "submitted");

      this.setData({
        eventStatus: st,
        canCancelEntry: canCancel,
        canShowSubmit: canResubmit
      });

      // 非 entry flow：不需要載入草稿，但可以把 badge 顯示成完成
      if (!(st === "entry_pending" || st === "entry_rejected" || st === "submitted")) {
        this.setData({ basicDone: true, safetyDone: true, canSubmit: false });
        return;
      }

      // ✅ 仍然沿用你原本：用 event 的 basic/safety id 初始化本地草稿，方便 rejected 時直接改
      const evBasicId = String((ev && ev.basicFormId) || "").trim();
      const evSafetyId = String((ev && ev.safetyAgreementId) || "").trim();

      const localBasicId = String(wx.getStorageSync(keyBasicRecordId(role)) || "").trim();
      const localSafetyId = String(wx.getStorageSync(keySafetyRecordId(role)) || "").trim();

      const useBasicId = localBasicId || evBasicId;
      const useSafetyId = localSafetyId || evSafetyId;

      if (!localBasicId && evBasicId) wx.setStorageSync(keyBasicRecordId(role), evBasicId);
      if (!localSafetyId && evSafetyId) wx.setStorageSync(keySafetyRecordId(role), evSafetyId);

      let basicOk = false;
      let safetyOk = false;

      if (useBasicId) {
        try {
          const r = await callFunction({ name: "basicGet", data: { role, id: useBasicId } });
          const basic = (r && (r.basicForm || r.record)) || null;
          if (basic) {
            wx.setStorageSync(keyBasicDone(role), true);
            wx.setStorageSync(keyBasicRecordId(role), useBasicId);
            setBasicDraft(role, basic);
            basicOk = true;
          }
        } catch (e) {}
      }

      if (useSafetyId) {
        try {
          const r = await callFunction({ name: "safetyGet", data: { role, id: useSafetyId } });
          const safety = (r && (r.safetyAgreement || r.record)) || null;
          if (safety) {
            wx.setStorageSync(keySafetyDone(role), true);
            wx.setStorageSync(keySafetyRecordId(role), useSafetyId);
            setSafetyDraft(role, safety);
            safetyOk = true;
          }
        } catch (e) {}
      }

      const doneBasic = basicOk || !!wx.getStorageSync(keyBasicDone(role));
      const doneSafety = safetyOk || !!wx.getStorageSync(keySafetyDone(role));

      this.setData({
        basicDone: doneBasic,
        safetyDone: doneSafety,
        // ✅ 只有「可 resubmit」時才需要 canSubmit
        canSubmit: canResubmit ? (doneBasic && doneSafety) : false
      });

    } catch (e) {
      wx.showToast({ title: e.message || "Load event failed", icon: "none" });
      this.setData({ canCancelEntry: false, canShowSubmit: false, canSubmit: false });
    }
  },

  goBasicForm() {
    this.setData({ _navigatingToChild: true });
    wx.navigateTo({ url: `/pages/basic_form/basic_form?role=${this.data.role}` });
  },

  goSafety() {
    this.setData({ _navigatingToChild: true });
    wx.navigateTo({ url: `/pages/safety_agreement/safety_agreement?role=${this.data.role}` });
  },

  async cancelEntry() {
    const i18n = this.data.i18n;

    wx.showModal({
      title: i18n.cancelConfirmTitle || "確認取消",
      content: i18n.cancelConfirmBody || "取消後將無法恢復，確定要取消入場申請嗎？",
      confirmText: i18n.confirm || "確定",
      cancelText: i18n.cancel || "返回",
      confirmColor: "#b42318",
      success: async (r) => {
        if (!r.confirm) return;

        try {
          await callFunction({
            name: "eventCancel",
            data: { role: this.data.role, eventId: this.data.eventId }
          });

          wx.showToast({ title: i18n.cancelledToast || "已取消", icon: "success" });
          backToEventsOrFallback(this.data.role);
        } catch (e) {
          wx.showToast({ title: e.message || "Cancel failed", icon: "none" });
        }
      }
    });
  },

  async finalSubmit() {
    if (!this.data.canSubmit) return;

    const role = this.data.role;
    const basicId = wx.getStorageSync(keyBasicRecordId(role));
    const safetyId = wx.getStorageSync(keySafetyRecordId(role));

    if (!basicId || !safetyId) {
      wx.showToast({ title: this.data.i18n.submitHint || "Incomplete", icon: "none" });
      return;
    }

    try {
      if (this.data.isExistingEvent) {
        // ✅ 依新規則：只會在 entry_rejected 時顯示按鈕，也會去打 eventResubmit
        await callFunction({
          name: "eventResubmit",
          data: {
            role,
            eventId: this.data.eventId,
            basicFormId: basicId,
            safetyAgreementId: safetyId
          }
        });

        this.setData({ _submitted: true });
        clearDraftByRole(role);

        wx.showToast({
          title: this.data.i18n.resubmitted || this.data.i18n.submitted || "Submitted",
          icon: "success"
        });

        backToEventsOrFallback(role);
        return;
      }

      await callFunction({
        name: "eventCreate",
        data: { role, basicFormId: basicId, safetyAgreementId: safetyId }
      });

      this.setData({ _submitted: true });
      clearDraftByRole(role);

      wx.showToast({
        title: this.data.i18n.submitted || "Submitted",
        icon: "success"
      });

      wx.redirectTo({ url: `/pages/events/events?role=${role}` });

    } catch (e) {
      wx.showToast({
        title: (e && e.message) || (this.data.i18n.errSubmitFail || "Submit failed"),
        icon: "none"
      });
    }
  }
});
