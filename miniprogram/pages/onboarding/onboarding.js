// pages/onboarding/onboarding.js
const { buildI18n } = require("../../i18n/index");

function keyBasicDone(role) {
  return `OB_BASIC_DONE_V1_${role}`;
}
function keySafetyDone(role) {
  return `OB_SAFETY_DONE_V1_${role}`;
}
function keyBasicRecordId(role) {
  return `OB_BASIC_RECORD_ID_V1_${role}`;
}
function keySafetyRecordId(role) {
  return `OB_SAFETY_RECORD_ID_V1_${role}`;
}
function keyBasicDraft(role) {
  return `BF_DRAFT_V1_${role}`;
}
function keySafetyDraft(role) {
  return `SA_DRAFT_V1_${role}`;
}

function clearClientRecordsByRole(role) {
  wx.removeStorageSync(keyBasicDone(role));
  wx.removeStorageSync(keySafetyDone(role));
  wx.removeStorageSync(keyBasicRecordId(role));
  wx.removeStorageSync(keySafetyRecordId(role));
  wx.removeStorageSync(keyBasicDraft(role));
  wx.removeStorageSync(keySafetyDraft(role));
}

Page({
  data: {
    role: "logistics",
    i18n: buildI18n("onboarding"),

    basicDone: false,
    safetyDone: false,
    canSubmit: false
  },

  onLoad(options) {
    const role = options.role || "logistics";
    this.setData({ role, i18n: buildI18n("onboarding") });
  },

  onShow() {
    this.refreshState();
    this.setData({ i18n: buildI18n("onboarding") });
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("onboarding") });
  },

  onLogout() {
    clearClientRecordsByRole(this.data.role);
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
    wx.navigateTo({ url: `/pages/basic_form/basic_form?role=${this.data.role}` });
  },

  goSafety() {
    const url = `/pages/safety_agreement/safety_agreement?role=${this.data.role}`;
    wx.navigateTo({
      url,
      fail: () => {
        wx.showToast({
          title: this.data.i18n.safetyNotReady || "Safety page not ready",
          icon: "none"
        });
      }
    });
  },  

  finalSubmit() {
    if (!this.data.canSubmit) return;

    // ✅ 之後你可以在這裡：生成 eventID、提交到雲端、進入審核頁
    wx.showToast({
      title: this.data.i18n.submitted || "Submitted",
      icon: "success"
    });

    // TODO: wx.navigateTo({ url: "/pages/review/review?eventId=..." })
  }
});
