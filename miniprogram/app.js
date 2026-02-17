// miniprogram/app.js
const { initLang, getLang, setLang } = require("./i18n/index");
const { ENV } = require("./config/env");

App({
  globalData: {
    openid: wx.getStorageSync("openid") || null,
    auth: wx.getStorageSync("auth") || null,
    lang: "eng",
    useFakeCloud: !!(ENV && ENV.USE_FAKE_CLOUD)
  },

  onLaunch() {
    // ✅ 1) 雲開發初始化（fake 也初始化，避免 wx.cloud.uploadFile/getTempFileURL 報未 init）
    try {
      if (wx.cloud && typeof wx.cloud.init === "function") {
        wx.cloud.init({
          env: "cloud1-2g3qo8l48b36423c",
          traceUser: true
        });
      }
    } catch (_) {
      // ignore
    }

    // ✅ 2) 統一語言初始化（只做一次）
    initLang();
    this.globalData.lang = getLang() || "eng";
  },

  getLang() {
    const lang = getLang() || this.globalData.lang || "eng";
    this.globalData.lang = lang;
    return lang;
  },

  setLang(lang) {
    setLang(lang);
    this.globalData.lang = lang || "eng";
  }
});
