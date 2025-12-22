// components/top-bar/top-bar.js
const { buildI18n, getLang, setLang, getLangOptions, langToLabel } = require("../../i18n/index");

Component({
  properties: {
    title: { type: String, value: "Access System" },
    showBack: { type: Boolean, value: false },
    showHome: { type: Boolean, value: false },

    // optional navigation targets
    homeUrl: { type: String, value: "/pages/role/role" },
    backFallbackUrl: { type: String, value: "/pages/role/role" }
  },

  data: {
    compact: false,

    // settings
    settingsOpen: false,
    langMenuOpen: false,
    lang: "en",
    langLabel: "English",
    langOptions: [],
    i18n: buildI18n("common")
  },

  lifetimes: {
    attached() {
      this.syncLangUI();
    }
  },

  methods: {
    // called by page: this.selectComponent('#topbar').onPageScroll(scrollTop)
    onPageScroll(scrollTop) {
      const compact = scrollTop > 24;
      if (compact !== this.data.compact) this.setData({ compact });
    },

    syncLangUI() {
      const lang = getLang() || "en";
      const options = getLangOptions();
      this.setData({
        lang,
        langLabel: langToLabel(lang),
        langOptions: options,
        i18n: buildI18n("common"),
        settingsOpen: false,
        langMenuOpen: false
      });
    },

    toggleSettingsMenu() {
      this.setData({
        settingsOpen: !this.data.settingsOpen,
        langMenuOpen: false
      });
    },

    toggleLangMenu() {
      if (!this.data.settingsOpen) return;
      this.setData({ langMenuOpen: !this.data.langMenuOpen });
    },

    selectLang(e) {
      const lang = e.currentTarget.dataset.lang;
      if (!lang) return;

      setLang(lang);
      this.syncLangUI();

      // notify page to re-render its own i18n
      this.triggerEvent("langchange", { lang });
    },

    closeMenus() {
      this.setData({ settingsOpen: false, langMenuOpen: false });
    },

    noop() {},

    onHome() {
      this.closeMenus();
      wx.redirectTo({ url: this.data.homeUrl });
    },

    onBack() {
      this.closeMenus();
      // try navigateBack; if no stack, fallback
      const pages = getCurrentPages();
      if (pages && pages.length > 1) {
        wx.navigateBack({ delta: 1 });
      } else {
        wx.redirectTo({ url: this.data.backFallbackUrl });
      }
    },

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
          this.closeMenus();

          wx.redirectTo({ url: "/pages/login/login" });
          this.triggerEvent("logout");
        }
      });
    }
  }
});
