// miniprogram/pages/admin_docs/admin_docs.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_docs"),
    common: buildI18n("common"),
    appVersion: APP_VERSION
  },

  async onShow() {
    this.refreshI18n();

    try {
      const auth = await callFunction({
        name: "authLogin",
        data: {}
      });

      wx.setStorageSync("auth", auth);

      if (!auth || !auth.isAdmin) {
        wx.redirectTo({ url: "/pages/login/login" });
      }
    } catch (_) {}
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");

    if (topbar && topbar.onPageScroll) {
      topbar.onPageScroll(e.scrollTop);
    }
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.refreshI18n();
  },

  refreshI18n() {
    this.setData({
      i18n: buildI18n("admin_docs"),
      common: buildI18n("common"),
      appVersion: APP_VERSION
    });
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  openSafetyRules() {
    wx.navigateTo({ url: "/pages/admin_safety_rules/admin_safety_rules" });
  },

  openEntryGuide() {
    wx.navigateTo({ url: "/pages/admin_entry_guide/admin_entry_guide?role=logistics" });
  },

  openPrivacyDocs() {
    wx.navigateTo({ url: "/pages/admin_privacy_docs/admin_privacy_docs" });
  }
});