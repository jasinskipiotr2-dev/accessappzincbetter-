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

  // 逐一清除（避免 wx.clearStorageSync 誤傷 lang）
  for (const k of keys) {
    try { wx.removeStorageSync(k); } catch (e) {}
  }
}

Component({
  properties: {
    title: { type: String, value: "Access System" },
    showBack: { type: Boolean, value: false },
    showHome: { type: Boolean, value: false },

    // optional navigation targets
    homeUrl: { type: String, value: "/pages/user_home/user_home" },
    backFallbackUrl: { type: String, value: "/pages/user_home/user_home" }
  },

  data: {
    compact: false,

    // settings
    settingsOpen: false,
    langMenuOpen: false,
    lang: "eng",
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
    
      const pages = getCurrentPages();
      if (pages && pages.length > 1) {
        const currentRoute = pages[pages.length - 1].route;
    
        // ✅ 往回找第一個「route 不同」的頁面，避免回到同一頁
        let idx = pages.length - 2;
        while (idx >= 0 && pages[idx].route === currentRoute) idx--;
    
        if (idx >= 0) {
          const delta = (pages.length - 1) - idx;
          wx.navigateBack({ delta });
          return;
        }
    
        // 找不到不同頁（理論上很少），退 1 層
        wx.navigateBack({ delta: 1 });
        return;
      }
    
      wx.redirectTo({ url: this.data.backFallbackUrl });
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

          // ✅ 清除已提交紀錄 + 草稿（onboarding/basic_form/safety_agreement）
          clearOnboardingProgressAllRoles();

          // ✅ 清除登入態（保留 lang）
          wx.removeStorageSync("auth");

          this.closeMenus();

          // ✅ 回 login
          wx.redirectTo({ url: "/pages/login/login" });

          // 仍保留事件（若頁面想額外處理）
          this.triggerEvent("logout");
        }
      });
    }
  }
});
