// miniprogram/pages/login/login.js
import { callFunction } from "../../cloud/index";
const { buildI18n, setLang, getLang, getLangOptions, langToLabel } = require("../../i18n/index");
const { ENV } = require("../../config/env");

const DEV_OPENID_KEY = "DEV_CURRENT_OPENID";
const DEV_USER_OPENIDS_KEY = "DEV_USER_OPENIDS_V1";

const DEFAULT_OPENIDS = [
  "fake-super-admin",
  "fake-senior-admin",
  "fake-admin-logistics",
  "fake-user-example"
];

function shortOpenid(openid) {
  const s = String(openid || "");

  if (s.length <= 22) return s;

  return `${s.slice(0, 10)}...${s.slice(-6)}`;
}

function getDevOpenidLabel() {
  const openid = wx.getStorageSync(DEV_OPENID_KEY) || DEFAULT_OPENIDS[0];

  return `DEV: ${shortOpenid(openid)}`;
}

function uniqKeepOrder(list) {
  const seen = new Set();
  const out = [];

  for (const x of list) {
    const v = String(x || "").trim();

    if (!v) continue;
    if (seen.has(v)) continue;

    seen.add(v);
    out.push(v);
  }

  return out;
}

function loadLocalDevUsers() {
  const arr = wx.getStorageSync(DEV_USER_OPENIDS_KEY);

  return Array.isArray(arr) ? arr : [];
}

function saveLocalDevUsers(list) {
  wx.setStorageSync(DEV_USER_OPENIDS_KEY, list);
}

function isDeletableUserOpenid(openid) {
  const s = String(openid || "");

  return s.startsWith("fake-user-");
}

function getLoginTopSafeInsetPx() {
  try {
    const menu = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect();

    if (menu && menu.bottom) {
      return Math.max(0, Math.ceil(menu.bottom + 8));
    }
  } catch (_) {}

  return 44;
}

function syncAuthToGlobal(auth) {
  const app = getApp();

  app.globalData = app.globalData || {};
  app.globalData.openid = auth && auth.openid;
  app.globalData.auth = auth || null;
}

Page({
  data: {
    topbarHeightPx: 98,
    topSafeInsetPx: 44,

    loading: false,
    i18n: {},

    langMenuOpen: false,
    lang: "eng",
    langLabel: "English",
    langOptions: [],

    isFake: false,
    devMenuOpen: false,
    devOpenidLabel: "",
    devOpenidItems: []
  },

  onLoad() {
    this.setData({
      topSafeInsetPx: getLoginTopSafeInsetPx()
    });
  },

  async onShow() {
    const lang = getLang() || "eng";
    const options = getLangOptions();
    const isFake = !!(ENV && ENV.USE_FAKE_CLOUD);

    setLang(lang);

    if (isFake && !wx.getStorageSync(DEV_OPENID_KEY)) {
      wx.setStorageSync(DEV_OPENID_KEY, DEFAULT_OPENIDS[0]);
    }

    const devOpenidItems = await this.reloadDevOpenidItems(isFake);

    this.setData({
      topSafeInsetPx: getLoginTopSafeInsetPx(),

      lang,
      langLabel: langToLabel(lang),
      langOptions: options,
      i18n: buildI18n("login"),

      isFake,
      devOpenidLabel: isFake ? getDevOpenidLabel() : "",
      devOpenidItems
    });
  },

  async reloadDevOpenidItems(isFake) {
    let openids = DEFAULT_OPENIDS.slice();

    if (isFake) {
      try {
        const r = await callFunction({
          name: "devListLoginOpenids",
          data: {}
        });

        if (r && Array.isArray(r.openids) && r.openids.length) {
          openids = r.openids;
        }
      } catch (_) {}

      const localUsers = loadLocalDevUsers();
      openids = uniqKeepOrder([...openids, ...localUsers]);
    }

    return openids.map((oid) => ({
      openid: oid,
      canDelete: isFake && isDeletableUserOpenid(oid)
    }));
  },

  toggleLangMenu() {
    this.setData({
      langMenuOpen: !this.data.langMenuOpen,
      devMenuOpen: false
    });
  },

  selectLang(e) {
    const lang = e.currentTarget.dataset.lang;

    if (!lang) return;

    setLang(lang);

    this.setData({
      lang,
      langLabel: langToLabel(lang),
      i18n: buildI18n("login"),
      langMenuOpen: false
    });
  },

  toggleDevMenu() {
    if (!this.data.isFake) return;

    this.setData({
      devMenuOpen: !this.data.devMenuOpen,
      langMenuOpen: false
    });
  },

  async selectDevOpenid(e) {
    if (!this.data.isFake) return;

    const openid = e.currentTarget.dataset.openid;

    if (openid === "__NEW_USER__") {
      let newUser = `fake-user-${Date.now()}`;

      try {
        const r = await callFunction({
          name: "devGenerateUserOpenid",
          data: {}
        });

        if (r && r.openid) {
          newUser = String(r.openid);
        }
      } catch (_) {}

      wx.setStorageSync(DEV_OPENID_KEY, newUser);

      const users = loadLocalDevUsers();

      users.unshift(newUser);
      saveLocalDevUsers(uniqKeepOrder(users).slice(0, 50));

      const devOpenidItems = await this.reloadDevOpenidItems(true);

      this.setData({
        devOpenidItems,
        devMenuOpen: false,
        devOpenidLabel: getDevOpenidLabel()
      });

      wx.showToast({
        title: "New user OpenID generated",
        icon: "none"
      });
      return;
    }

    wx.setStorageSync(DEV_OPENID_KEY, String(openid));

    this.setData({
      devMenuOpen: false,
      devOpenidLabel: getDevOpenidLabel()
    });

    wx.showToast({
      title: "Switched OpenID",
      icon: "none"
    });
  },

  async deleteDevUserOpenid(e) {
    if (!this.data.isFake) return;

    const openid = String(e.currentTarget.dataset.openid || "").trim();

    if (!openid) return;

    if (!isDeletableUserOpenid(openid)) {
      wx.showToast({
        title: "Only fake users can be deleted here",
        icon: "none"
      });
      return;
    }

    wx.showModal({
      title: "Confirm Delete",
      content: `Delete user OpenID:\n${openid}\n\nThis will also purge fake DB data.`,
      confirmText: "Delete",
      cancelText: "Cancel",
      success: async (res) => {
        if (!res.confirm) return;

        try {
          await callFunction({
            name: "devDeleteUserOpenid",
            data: { openid }
          });

          const users = loadLocalDevUsers().filter((u) => String(u) !== openid);

          saveLocalDevUsers(users);

          const current = wx.getStorageSync(DEV_OPENID_KEY);

          if (String(current) === openid) {
            wx.setStorageSync(DEV_OPENID_KEY, DEFAULT_OPENIDS[0]);
          }

          const devOpenidItems = await this.reloadDevOpenidItems(true);
          const serverOpenids = devOpenidItems.map((x) => x.openid);
          const nextLocal = loadLocalDevUsers().filter((x) => serverOpenids.includes(String(x)));

          saveLocalDevUsers(nextLocal);

          this.setData({
            devOpenidItems,
            devOpenidLabel: getDevOpenidLabel(),
            devMenuOpen: false
          });

          wx.showToast({
            title: "Deleted",
            icon: "success"
          });
        } catch (err) {
          wx.showToast({
            title: err.message || "Delete failed",
            icon: "none"
          });
        }
      }
    });
  },

  closeAllMenus() {
    this.setData({
      langMenuOpen: false,
      devMenuOpen: false
    });
  },

  async handleLogin() {
    if (this.data.loading) return;

    this.setData({ loading: true });

    wx.showLoading({
      title: this.data.i18n.loggingIn || "Logging in..."
    });

    try {
      const data = {};

      if (this.data.isFake) {
        data.openid = wx.getStorageSync(DEV_OPENID_KEY) || DEFAULT_OPENIDS[0];
      }

      const res = await callFunction({
        name: "authLogin",
        data
      });

      wx.setStorageSync("auth", res);
      syncAuthToGlobal(res);

      if (res && res.pendingInvite) {
        wx.hideLoading();
        wx.redirectTo({ url: "/pages/admin_invite_accept/admin_invite_accept" });
        return;
      }

      const status = await callFunction({
        name: "privacyConsentStatusGet",
        data: {}
      });

      wx.hideLoading();

      if (status && status.consentRequired) {
        wx.redirectTo({
          url: "/pages/privacy_consent/privacy_consent?mode=consent&fromLogin=1"
        });
        return;
      }

      wx.redirectTo({
        url: res.isAdmin ? "/pages/admin_home/admin_home" : "/pages/user_home/user_home"
      });
    } catch (e) {
      wx.hideLoading();

      wx.showToast({
        title: e.message || "Login failed",
        icon: "none"
      });
    } finally {
      this.setData({ loading: false });
    }
  }
});