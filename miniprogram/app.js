// app.js
const { initLang, getLang, setLang } = require("./i18n/index");

App({
  globalData: {
    openid: wx.getStorageSync("openid") || null,
    auth: wx.getStorageSync("auth") || null,
    lang: "eng"
  },

  onLaunch() {
    // ✅ 統一語言初始化（只做一次）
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
