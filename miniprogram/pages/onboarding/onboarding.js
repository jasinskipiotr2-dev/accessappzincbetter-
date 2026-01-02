// miniprogram/pages/onboarding/onboarding.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

function keyBasicDone(role) { return `OB_BASIC_DONE_V1_${role}`; }
function keySafetyDone(role) { return `OB_SAFETY_DONE_V1_${role}`; }
function keyBasicRecordId(role) { return `OB_BASIC_RECORD_ID_V1_${role}`; }
function keySafetyRecordId(role) { return `OB_SAFETY_RECORD_ID_V1_${role}`; }

function clearDraftByRole(role) {
  wx.removeStorageSync(keyBasicDone(role));
  wx.removeStorageSync(keySafetyDone(role));
  wx.removeStorageSync(keyBasicRecordId(role));
  wx.removeStorageSync(keySafetyRecordId(role));
  wx.removeStorageSync(`BF_DRAFT_V1_${role}`);
  wx.removeStorageSync(`SA_DRAFT_V1_${role}`);
}

Page({
  data: {
    role: "logistics",
    i18n: buildI18n("onboarding"),
    common: buildI18n("common"),

    basicDone: false,
    safetyDone: false,
    canSubmit: false,

    // internal flags
    _navigatingToChild: false,
    _submitted: false
  },

  onLoad(options) {
    const role = options.role || "logistics";
    const isNew = String(options.new || "") === "1";

    // ✅ 若從 events 的「新增」進來，視為開新流程：清掉 draft/進度
    if (isNew) clearDraftByRole(role);

    this.setData({
      role,
      i18n: buildI18n("onboarding"),
      common: buildI18n("common")
    });
  },

  onShow() {
    this.refreshState();
    this.setData({
      i18n: buildI18n("onboarding"),
      common: buildI18n("common"),
      _navigatingToChild: false
    });
  },

  onHide() {
    // ✅ 若離開 onboarding 且不是進子頁（basic/safety），而且還沒 submit
    //    => 視為「放棄此次草稿」：回 events 時清掉 draft/進度
    if (!this.data._navigatingToChild && !this.data._submitted) {
      clearDraftByRole(this.data.role);
    }
  },

  onUnload() {
    // 保險：有些情況 onHide 不一定觸發
    if (!this.data._navigatingToChild && !this.data._submitted) {
      clearDraftByRole(this.data.role);
    }
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("onboarding"), common: buildI18n("common") });
    this.refreshState();
  },

  onLogout() {
    // top-bar logout 已清 drafts + auth；這裡不用額外做
  },

  refreshState() {
    const role = this.data.role;
    const basicDone = !!wx.getStorageSync(keyBasicDone(role));
    const safetyDone = !!wx.getStorageSync(keySafetyDone(role));
    this.setData({
      basicDone,
      safetyDone,
      canSubmit: basicDone && safetyDone
    });
  },

  goBasicForm() {
    this.setData({ _navigatingToChild: true });
    wx.navigateTo({ url: `/pages/basic_form/basic_form?role=${this.data.role}` });
  },

  goSafety() {
    this.setData({ _navigatingToChild: true });
    wx.navigateTo({ url: `/pages/safety_agreement/safety_agreement?role=${this.data.role}` });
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
      const res = await callFunction({
        name: "eventCreate",
        data: {
          role,
          basicFormId: basicId,
          safetyAgreementId: safetyId
        }
      });

      const eventId = (res && res.id) || "";
      this.setData({ _submitted: true });

      // ✅ 建立 event 成功後：清掉 onboarding/basic/safety 的 draft/進度（此 event 已正式存在）
      clearDraftByRole(role);

      wx.showToast({
        title: this.data.i18n.submitted || "Submitted",
        icon: "success"
      });

      // ✅ 回 events，讓使用者看到最新事件
      wx.redirectTo({
        url: `/pages/events/events?role=${role}`
      });

    } catch (e) {
      wx.showToast({
        title: (e && e.message) || (this.data.i18n.errSubmitFail || "Submit failed"),
        icon: "none"
      });
    }
  }
});
