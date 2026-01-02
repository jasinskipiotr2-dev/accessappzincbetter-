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

/**
 * ✅ Basic draft 必須用「平鋪 form」存，因為 basic_form.js 是把 draft 當平鋪物件合併
 * （你已經修過 basic_form.js 兼容 {form:{...}}，但這裡直接用最穩的平鋪）
 */
function setBasicDraft(role, basicFormRecord) {
  const form =
    (basicFormRecord && basicFormRecord.form && typeof basicFormRecord.form === "object")
      ? basicFormRecord.form
      : (basicFormRecord || {});
  wx.setStorageSync(keyBasicDraft(role), JSON.stringify(form));
}

function setSafetyDraft(role, safetyRecord) {
  // safety_agreement 頁面 draft: { hasRead, agreeChecked, signaturePath }
  const signaturePath =
    (safetyRecord && (safetyRecord.signaturePath || (safetyRecord.signature && safetyRecord.signature.value))) || "";

  wx.setStorageSync(keySafetyDraft(role), JSON.stringify({
    hasRead: true,         // 既然是已送出紀錄，預設視為已讀
    agreeChecked: true,    // 既然是已送出紀錄，預設同意
    signaturePath
  }));
}

function backToEventsOrFallback(role) {
  const pages = getCurrentPages();
  if (pages && pages.length >= 2) {
    const prev = pages[pages.length - 2];
    // prev.route 會是 "pages/events/events"
    if (prev && prev.route === "pages/events/events") {
      wx.navigateBack({ delta: 1 });
      return;
    }
  }
  // 若不是從 events 來（例如你未來從 role 直接進 onboarding），才用 fallback
  wx.redirectTo({ url: `/pages/events/events?role=${role}` });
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

    // ✅ existing event
    if (eventId) {
      this.setData({
        role,
        i18n,
        common,
        isExistingEvent: true,
        eventId,
        submitText: i18n.resubmit || i18n.submit || "Submit",
        canShowSubmit: true // 之後 refreshExistingEvent 會再依狀態調整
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
      submitText: i18n.submit || "Submit",
      canShowSubmit: true,
      canCancelEntry: false
    });
  },

  async onShow() {
    const i18n = buildI18n("onboarding");
    const common = buildI18n("common");

    this.setData({
      i18n,
      common,
      _navigatingToChild: false,
      submitText: (this.data.isExistingEvent ? (i18n.resubmit || i18n.submit) : (i18n.submit)) || "Submit"
    });

    if (this.data.isExistingEvent) {
      await this.refreshExistingEvent();
    } else {
      this.refreshState();
    }
  },

  onHide() {
    // ✅ 只有「新流程草稿」才自動清除；existing event 不清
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

    this.setData({
      i18n,
      common,
      submitText: (this.data.isExistingEvent ? (i18n.resubmit || i18n.submit) : (i18n.submit)) || "Submit"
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
      canShowSubmit: true,
      canCancelEntry: false
    });
  },

  /**
   * ✅ 重要修正：
   * - editable 狀態下，優先使用「本機最新 recordId」(basic/safety submit 後會寫入)
   * - 只有在本機沒有時，才用 event 裡的 id 回填（避免覆蓋新 id）
   * - 回填 draft 也用「useId」對應的資料
   */
  async refreshExistingEvent() {
    try {
      const role = this.data.role;

      const res = await callFunction({
        name: "eventGet",
        data: { role, eventId: this.data.eventId }
      });

      const ev = res && res.event;
      const st = String((ev && ev.status) || "");

      // ✅ 允許修改/重新送出：入廠審核中 / 入廠拒絕 / 舊 submitted
      const editable = (st === "entry_pending" || st === "entry_rejected" || st === "submitted");
      const canCancel = editable;

      this.setData({
        eventStatus: st,
        canCancelEntry: canCancel,
        canShowSubmit: editable
      });

      if (!editable) {
        // 不可編輯：不需回填
        this.setData({ basicDone: true, safetyDone: true, canSubmit: false });
        return;
      }

      // event id（DB目前綁定的）
      const evBasicId = String((ev && ev.basicFormId) || "").trim();
      const evSafetyId = String((ev && ev.safetyAgreementId) || "").trim();

      // 本機 id（使用者剛剛修改 basic/safety submit 後會更新）
      const localBasicId = String(wx.getStorageSync(keyBasicRecordId(role)) || "").trim();
      const localSafetyId = String(wx.getStorageSync(keySafetyRecordId(role)) || "").trim();

      // ✅ 本機優先，event 補缺
      const useBasicId = localBasicId || evBasicId;
      const useSafetyId = localSafetyId || evSafetyId;

      // ✅ 只有本機沒有時，才用 event 的 id 回填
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
        } catch (e) {
          // ignore
        }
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
        } catch (e) {
          // ignore
        }
      }

      this.setData({
        basicDone: basicOk || !!wx.getStorageSync(keyBasicDone(role)),
        safetyDone: safetyOk || !!wx.getStorageSync(keySafetyDone(role)),
        canSubmit:
          (basicOk && safetyOk) ||
          (!!wx.getStorageSync(keyBasicDone(role)) && !!wx.getStorageSync(keySafetyDone(role)))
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
      // ✅ existing event：更新並重新送出（不新增 event）
      if (this.data.isExistingEvent) {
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

        // ✅ 清本機 draft/進度；下次進來會從 DB 回填（而且是新 id）
        clearDraftByRole(role);

        wx.showToast({
          title: this.data.i18n.resubmitted || this.data.i18n.submitted || "Submitted",
          icon: "success"
        });

        // ✅ 不要 redirectTo，避免 events 疊 events
        backToEventsOrFallback(role);
        return;
      }

      // ✅ new event：建立新 event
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
