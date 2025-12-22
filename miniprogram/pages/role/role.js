// miniprogram/pages/role/role.js
const { buildI18n } = require("../../i18n/index");

Page({
  data: {
    i18n: buildI18n("role"),
    common: buildI18n("common")
  },

  onShow() {
    this.setData({
      i18n: buildI18n("role"),
      common: buildI18n("common")
    });
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({
      i18n: buildI18n("role"),
      common: buildI18n("common")
    });
  },

  goLogistics() {
    wx.navigateTo({ url: "/pages/onboarding/onboarding?role=logistics" });
  },

  goSupplier() {
    wx.navigateTo({ url: "/pages/onboarding/onboarding?role=supplier" });
  },

  goVisitor() {
    wx.navigateTo({ url: "/pages/onboarding/onboarding?role=visitor" });
  }
});
