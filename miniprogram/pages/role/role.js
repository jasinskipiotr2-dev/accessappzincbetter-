// miniprogram/pages/role/role.js
const {
  buildI18n,
  setLang,
  getLang,
  getSupportedLangs,
  langToLabel
} = require("../../i18n/index");

Page({
  data: {
    i18n: {},
    lang: "en",
    langLabel: "English",
    langOptions: [],

    settingsOpen: false,
    langMenuOpen: false
  },

  onShow() {
    const lang = getLang() || "en";
    const options = getSupportedLangs().map(x => ({
      code: x.code,
      label: x.label
    }));

    this.setData({
      lang,
      langLabel: langToLabel(lang),
      langOptions: options,
      i18n: buildI18n("role"),
      settingsOpen: false,
      langMenuOpen: false
    });
  },

  // ----- Settings -----
  toggleSettingsMenu() {
    this.setData({
      settingsOpen: !this.data.settingsOpen,
      langMenuOpen: false
    });
  },

  toggleLangMenu() {
    this.setData({
      langMenuOpen: !this.data.langMenuOpen
    });
  },

  selectLang(e) {
    const lang = e.currentTarget.dataset.lang;
    setLang(lang);

    this.setData({
      lang,
      langLabel: langToLabel(lang),
      i18n: buildI18n("role"),
      langMenuOpen: false,
      settingsOpen: false
    });
  },

  closeMenus() {
    this.setData({ settingsOpen: false, langMenuOpen: false });
  },

  // ----- Navigation -----
  goLogistics() {
    this.closeMenus();
    wx.navigateTo({ url: "/pages/logistics/form" });
  },

  goSupplier() {
    this.closeMenus();
    wx.navigateTo({ url: "/pages/supplier/form" });
  },

  goVisitor() {
    this.closeMenus();
    wx.navigateTo({ url: "/pages/visitor/form" });
  },

  // ----- Logout -----
  logout() {
    const i18n = this.data.i18n || {};
    wx.showModal({
      title: i18n.logoutTitle || "Logout",
      content: i18n.logoutConfirm || "Are you sure you want to log out?",
      confirmText: i18n.logoutOk || "Logout",
      cancelText: i18n.logoutCancel || "Cancel",
      success: (res) => {
        if (!res.confirm) return;

        // clear auth, keep language preference
        wx.removeStorageSync("auth");
        wx.redirectTo({ url: "/pages/login/login" });
      }
    });
  }
});
