// miniprogram/pages/role/role.js
const { buildI18n, setLang, getLang } = require("../../i18n/index");

const LANG_OPTIONS = [
  { code: "en", label: "English" },
  { code: "zh_CN", label: "中文" },
  { code: "zh_TW", label: "中文(繁體)" },
];

function langToLabel(lang) {
  const hit = LANG_OPTIONS.find(x => x.code === lang);
  return hit ? hit.label : "English";
}

Page({
  data: {
    i18n: {},
    lang: "en",
    langLabel: "English",

    // ✅ provide to wxml for dynamic submenu
    langOptions: LANG_OPTIONS,

    settingsOpen: false,
    langMenuOpen: false
  },

  onShow() {
    const lang = getLang() || "en";
    this.setData({
      lang,
      langLabel: langToLabel(lang),
      i18n: buildI18n("role"),
      langOptions: LANG_OPTIONS, // 保險：每次進頁都補上
      settingsOpen: false,
      langMenuOpen: false
    });
  },

  // ----- Settings -----
  toggleSettingsMenu() {
    // 打開/關閉設定選單時，語言子選單先關掉
    this.setData({
      settingsOpen: !this.data.settingsOpen,
      langMenuOpen: false
    });
  },

  toggleLangMenu() {
    // 只有在 settingsOpen 的情況下才允許展開
    if (!this.data.settingsOpen) return;

    this.setData({
      langMenuOpen: !this.data.langMenuOpen
    });
  },

  selectLang(e) {
    const lang = e.currentTarget.dataset.lang;
    if (!lang) return;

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

  noop() {
    // for catchtap
  },

  // ----- Navigation -----
  goLogistics() {
    this.closeMenus();
    wx.navigateTo({ url: "/pages/basic_form/basic_form?role=logistics" });
  },

  goSupplier() {
    this.closeMenus();
    wx.navigateTo({ url: "/pages/basic_form/basic_form?role=supplier" });
  },

  goVisitor() {
    this.closeMenus();
    wx.navigateTo({ url: "/pages/basic_form/basic_form?role=visitor" });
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
        wx.removeStorageSync("auth");
        wx.redirectTo({ url: "/pages/login/login" });
      }
    });
  }
});
