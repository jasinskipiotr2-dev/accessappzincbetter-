// components/top-bar/top-bar.js
const { buildI18n, getLang, setLang, getLangOptions, langToLabel } = require("../../i18n/index");

function clearOnboardingProgressAllRoles() {
  const roles = ["logistics", "supplier", "visitor"];
  const keys = [];

  for (const r of roles) {
    keys.push(`OB_BASIC_DONE_V1_${r}`);
    keys.push(`OB_SAFETY_DONE_V1_${r}`);
    keys.push(`OB_BASIC_RECORD_ID_V1_${r}`);
    keys.push(`OB_SAFETY_RECORD_ID_V1_${r}`);
    keys.push(`BF_DRAFT_V1_${r}`);
    keys.push(`SA_DRAFT_V1_${r}`);
  }

  for (const k of keys) {
    try { wx.removeStorageSync(k); } catch (e) {}
  }
}

Component({
  properties: {
    title: { type: String, value: "Access System" },
    showBack: { type: Boolean, value: false },
    showHome: { type: Boolean, value: false },

    // optional settings menu items
    showAbout: { type: Boolean, value: false },
    showSwitchUser: { type: Boolean, value: false },
    showSwitchAdmin: { type: Boolean, value: false },

    // optional navigation targets
    homeUrl: { type: String, value: "/pages/user_home/user_home" },
    backFallbackUrl: { type: String, value: "/pages/user_home/user_home" },
    switchUserUrl: { type: String, value: "/pages/user_home/user_home" },
    switchAdminUrl: { type: String, value: "/pages/admin_home/admin_home" }
  },

  data: {
    compact: false,

    // settings
    settingsOpen: false,
    langMenuOpen: false,
    lang: "eng",
    langLabel: "English",
    langOptions: [],
    i18n: buildI18n("common"),

    statusBarHeightPx: 20,
    contentHeightPx: 78,
    topbarHeightPx: 98
  },

  lifetimes: {
    attached() {
      this.computeTopbarLayout();
      this.syncLangUI();

      setTimeout(() => {
        this.emitLayoutChange();
      }, 0);
    }
  },

  methods: {
    computeTopbarLayout() {
      let statusBarHeight = 20;
      let windowWidth = 375;
      let menuRect = null;

      try {
        const sys = wx.getSystemInfoSync ? wx.getSystemInfoSync() : {};
        statusBarHeight = Number(sys.statusBarHeight || 20);
        windowWidth = Number(sys.windowWidth || 375);
      } catch (e) {}

      try {
        if (wx.getMenuButtonBoundingClientRect) {
          menuRect = wx.getMenuButtonBoundingClientRect();
        }
      } catch (e) {}

      const pxPerRpx = windowWidth / 750;
      const baseContentHeightPx = Math.round(76 * pxPerRpx);
      const capsuleBottom = Number((menuRect && menuRect.bottom) || (statusBarHeight + 32));
      const extraBottomPx = Math.round(10 * pxPerRpx);

      const topbarHeightPx = Math.max(
        statusBarHeight + baseContentHeightPx,
        capsuleBottom + extraBottomPx
      );

      this.setData({
        statusBarHeightPx: statusBarHeight,
        contentHeightPx: topbarHeightPx - statusBarHeight,
        topbarHeightPx
      });
    },

    emitLayoutChange() {
      this.triggerEvent("layoutchange", {
        topbarHeightPx: this.data.topbarHeightPx
      });
    },

    onPageScroll(scrollTop) {
      const compact = scrollTop > 24;
      if (compact !== this.data.compact) {
        this.setData({ compact });
      }
    },

    syncLangUI() {
      const lang = getLang() || "eng";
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

      const pages = getCurrentPages();
      if (pages && pages.length > 1) {
        const currentRoute = pages[pages.length - 1].route;

        let idx = pages.length - 2;
        while (idx >= 0 && pages[idx].route === currentRoute) idx--;

        if (idx >= 0) {
          const delta = (pages.length - 1) - idx;
          wx.navigateBack({ delta });
          return;
        }

        wx.navigateBack({ delta: 1 });
        return;
      }

      wx.redirectTo({ url: this.data.backFallbackUrl });
    },

    onAbout() {
      this.closeMenus();
      this.triggerEvent("about");
    },

    onSwitchUser() {
      this.closeMenus();
      this.triggerEvent("switchuser");
      wx.redirectTo({ url: this.data.switchUserUrl });
    },

    onSwitchAdmin() {
      this.closeMenus();
      this.triggerEvent("switchadmin");
      wx.redirectTo({ url: this.data.switchAdminUrl });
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

          clearOnboardingProgressAllRoles();
          wx.removeStorageSync("auth");
          this.closeMenus();
          wx.redirectTo({ url: "/pages/login/login" });
          this.triggerEvent("logout");
        }
      });
    }
  }
});