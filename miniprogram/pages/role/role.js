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
    // top-bar 已經 setLang，這裡只要刷新本頁文案
    this.setData({
      i18n: buildI18n("role"),
      common: buildI18n("common")
    });
  },

  goLogistics() {
    wx.navigateTo({ url: "/pages/basic_form/basic_form?role=logistics" });
  },

  goSupplier() {
    wx.navigateTo({ url: "/pages/basic_form/basic_form?role=supplier" });
  },

  goVisitor() {
    wx.navigateTo({ url: "/pages/basic_form/basic_form?role=visitor" });
  }
});
