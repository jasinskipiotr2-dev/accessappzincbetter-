// miniprogram/pages/login/login.js
import { callFunction } from "../../cloud/index";
const { buildI18n, setLang, getLang } = require("../../i18n/index");
const { ENV } = require("../../config/env");

const DEV_OPENID_KEY = "DEV_CURRENT_OPENID";
const ROLE_TO_OPENID = {
  SUPER_ADMIN: "fake-super-admin",
  SENIOR_ADMIN: "fake-senior-admin",
  ADMIN: "fake-admin-logistics"
};

function detectSystemLang() {
  try {
    const sys = wx.getSystemInfoSync();
    const l = (sys.language || "").toLowerCase();
    if (l === "zh_tw" || l === "zh-hant") return "zh_TW";
    if (l === "zh_cn" || l === "zh-hans" || l === "zh" || l.startsWith("zh")) return "zh_CN";
    return "en";
  } catch (e) {
    return "en";
  }
}

function getDevRoleLabel() {
  const openid = wx.getStorageSync(DEV_OPENID_KEY) || "";
  if (openid === ROLE_TO_OPENID.SUPER_ADMIN) return "DEV: SUPER_ADMIN";
  if (openid === ROLE_TO_OPENID.SENIOR_ADMIN) return "DEV: SENIOR_ADMIN";
  if (openid === ROLE_TO_OPENID.ADMIN) return "DEV: ADMIN";
  if (openid.startsWith("fake-user-")) return "DEV: USER";
  return "DEV: SUPER_ADMIN";
}

Page({
  data: {
    loading: false,
    i18n: {},
    langMenuOpen: false,
    lang: "en",

    isFake: false,
    devMenuOpen: false,
    devRoleLabel: ""
  },

  onShow() {
    let lang = getLang();
    if (!lang) {
      lang = detectSystemLang();
      setLang(lang);
    }

    const isFake = !!ENV.USE_FAKE_CLOUD;

    // default devS: SUPER_ADMIN in fake
    if (isFake && !wx.getStorageSync(DEV_OPENID_KEY)) {
      wx.setStorageSync(DEV_OPENID_KEY, ROLE_TO_OPENID.SUPER_ADMIN);
    }

    this.setData({
      lang,
      i18n: buildI18n("login"),
      langMenuOpen: false,

      isFake,
      devMenuOpen: false,
      devRoleLabel: isFake ? getDevRoleLabel() : ""
    });
  },

  toggleLangMenu() {
    this.setData({ langMenuOpen: !this.data.langMenuOpen, devMenuOpen: false });
  },
  selectLang(e) {
    const lang = e.currentTarget.dataset.lang;
    setLang(lang);
    this.setData({ lang, i18n: buildI18n("login"), langMenuOpen: false });
  },

  toggleDevMenu() {
    if (!this.data.isFake) return;
    this.setData({ devMenuOpen: !this.data.devMenuOpen, langMenuOpen: false });
  },

  selectDevRole(e) {
    if (!this.data.isFake) return;
    const role = e.currentTarget.dataset.role;

    if (role === "USER") {
      wx.setStorageSync(DEV_OPENID_KEY, "fake-user-" + Date.now());
    } else {
      wx.setStorageSync(DEV_OPENID_KEY, ROLE_TO_OPENID[role]);
    }

    this.setData({
      devMenuOpen: false,
      devRoleLabel: getDevRoleLabel()
    });

    wx.showToast({ title: `Switched to ${role}`, icon: "none" });
  },

  closeAllMenus() {
    this.setData({ langMenuOpen: false, devMenuOpen: false });
  },

  async handleLogin() {
    if (this.data.loading) return;

    this.setData({ loading: true });
    wx.showLoading({ title: this.data.i18n.loggingIn || "Logging in..." });

    try {
      const res = await callFunction({ name: "authLogin", data: {} });
      wx.setStorageSync("auth", res);

      const app = getApp();
      app.globalData.openid = res.openid;
      app.globalData.auth = res;

      wx.hideLoading();

      if (res.isAdmin) {
        wx.redirectTo({ url: "/pages/admin_home/admin_home" });
      } else {
        wx.redirectTo({ url: "/pages/role/role" });
      }
      
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: e.message || "Login failed", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  }
});
