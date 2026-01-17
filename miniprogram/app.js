// miniprogram/app.js
const { initLang, getLang, setLang } = require("./i18n/index");
const { ENV } = require("./config/env"); // ✅ 加這行：讀 USE_FAKE_CLOUD

App({
  globalData: {
    openid: wx.getStorageSync("openid") || null,
    auth: wx.getStorageSync("auth") || null,
    lang: "eng"
  },

  onLaunch() {
    // ✅ 1) 雲開發初始化（只在非 fake 模式啟用）
    if (wx.cloud && ENV && !ENV.USE_FAKE_CLOUD) {
      wx.cloud.init({
        env: "cloud1-2g3qo8l48b36423c", // ✅ 你的環境ID
        traceUser: true
      });
    }

    // ✅ 2) 統一語言初始化（只做一次）
    initLang();
    this.globalData.lang = getLang() || "eng";
  },

  // ✅ 給所有頁面用：取得目前語言
  getLang() {
    const lang = getLang() || this.globalData.lang || "eng";
    this.globalData.lang = lang;
    return lang;
  },

  // ✅ 給所有頁面用：設定語言（唯一入口）
  setLang(lang) {
    setLang(lang);
    this.globalData.lang = lang || "eng";
  }
});
