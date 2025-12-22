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
    // ✅ 預留安全同意書頁面接口（你之後做）
    const url = `/pages/safety_agreement/safety_agreement?role=${this.data.role}`;

    // 如果你尚未建立 safety_agreement 頁面，避免直接報錯：
    // 先用 try/catch 跳轉失敗時提示
    try {
      wx.navigateTo({ url });
    } catch (e) {
      wx.showToast({
        title: this.data.i18n.safetyNotReady || "Safety page not ready",
        icon: "none"
      });
    }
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
