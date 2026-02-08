// miniprogram/pages/admin_docs/admin_docs.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

Page({
  data: {
    i18n: buildI18n("admin_docs"),
    common: buildI18n("common")
  },

  async onShow() {
    this.setData({ i18n: buildI18n("admin_docs"), common: buildI18n("common") });

    // optional: verify admin auth
    try {
      const auth = await callFunction({ name: "authLogin", data: {} });
      wx.setStorageSync("auth", auth);
      if (!auth || !auth.isAdmin) wx.redirectTo({ url: "/pages/login/login" });
    } catch (_) {}
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("admin_docs"), common: buildI18n("common") });
  },

  onLogout() {},

  openSafetyRules() {
    wx.navigateTo({ url: "/pages/admin_safety_rules/admin_safety_rules" });
  }
});
