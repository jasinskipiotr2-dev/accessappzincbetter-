// miniprogram/pages/login/login.js
import { callFunction } from "../../cloud/index";
const { buildI18n, setLang, getLang } = require("../../i18n/index");
const { ENV } = require("../../config/env");

const DEV_OPENID_KEY = "DEV_CURRENT_OPENID";
const DEV_USER_OPENIDS_KEY = "DEV_USER_OPENIDS_V1"; // local cache for generated fake users

// Initial presets you requested
const DEFAULT_OPENIDS = [
  "fake-super-admin",
  "fake-senior-admin",
  "fake-admin-logistics",
  "fake-user-example"
];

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

function shortOpenid(openid) {
  const s = String(openid || "");
  if (s.length <= 22) return s;
  return s.slice(0, 10) + "..." + s.slice(-6);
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
  // Only allow deleting fake-user-* in login dev menu
  return s.startsWith("fake-user-");
}

Page({
  data: {
    loading: false,
    i18n: {},
    langMenuOpen: false,
    lang: "en",

    isFake: false,
    devMenuOpen: false,
    devOpenidLabel: "",
    devOpenidItems: [] // [{openid, canDelete}]
  },

  async onShow() {
    // Language init
    let lang = getLang();
    if (!lang) {
      lang = detectSystemLang();
      setLang(lang);
    }

    const isFake = !!ENV.USE_FAKE_CLOUD;

    // Default dev openid in fake
    if (isFake && !wx.getStorageSync(DEV_OPENID_KEY)) {
      wx.setStorageSync(DEV_OPENID_KEY, DEFAULT_OPENIDS[0]); // fake-super-admin
    }

    const devOpenidItems = await this.reloadDevOpenidItems(isFake);

    this.setData({
      lang,
      i18n: buildI18n("login"),
      langMenuOpen: false,

      isFake,
      devMenuOpen: false,
      devOpenidItems,
      devOpenidLabel: isFake ? getDevOpenidLabel() : ""
    });
  },

  async reloadDevOpenidItems(isFake) {
    let openids = DEFAULT_OPENIDS.slice();

    if (isFake) {
      // 1) Pull openids from fake cloud function (presets + admins + db users if implemented)
      try {
        const r = await callFunction({ name: "devListLoginOpenids", data: {} });
        if (r && Array.isArray(r.openids) && r.openids.length) {
          openids = r.openids;
        }
      } catch (e) {
        // ignore and keep defaults
      }

      // 2) Merge local generated users as backup
      const localUsers = loadLocalDevUsers();
      openids = uniqKeepOrder([...openids, ...localUsers]);
    }

    // Build item list with canDelete flag
    return openids.map((oid) => ({
      openid: oid,
      canDelete: isFake && isDeletableUserOpenid(oid)
    }));
  },

  // ---------- Language menu ----------
  toggleLangMenu() {
    this.setData({ langMenuOpen: !this.data.langMenuOpen, devMenuOpen: false });
  },

  selectLang(e) {
    const lang = e.currentTarget.dataset.lang;
    setLang(lang);
    this.setData({ lang, i18n: buildI18n("login"), langMenuOpen: false });
  },

  // ---------- DEV OpenID menu (FAKE only) ----------
  toggleDevMenu() {
    if (!this.data.isFake) return;
    this.setData({ devMenuOpen: !this.data.devMenuOpen, langMenuOpen: false });
  },

  async selectDevOpenid(e) {
    if (!this.data.isFake) return;
    const openid = e.currentTarget.dataset.openid;

    // Generate a new fake user openid and persist it
    if (openid === "__NEW_USER__") {
      let newUser = "fake-user-" + Date.now();

      // Prefer using fake cloud generation if available
      try {
        const r = await callFunction({ name: "devGenerateUserOpenid", data: {} });
        if (r && r.openid) newUser = String(r.openid);
      } catch (err) {
        // fallback to local
      }

      // Save as current dev identity
      wx.setStorageSync(DEV_OPENID_KEY, newUser);

      // Persist locally for dropdown control + deletion
      const users = loadLocalDevUsers();
      users.unshift(newUser);
      saveLocalDevUsers(uniqKeepOrder(users).slice(0, 50));

      const devOpenidItems = await this.reloadDevOpenidItems(true);

      this.setData({
        devOpenidItems,
        devMenuOpen: false,
        devOpenidLabel: getDevOpenidLabel()
      });

      wx.showToast({ title: "New user OpenID generated", icon: "none" });
      return;
    }

    // Switch to selected openid
    wx.setStorageSync(DEV_OPENID_KEY, String(openid));

    this.setData({
      devMenuOpen: false,
      devOpenidLabel: getDevOpenidLabel()
    });

    wx.showToast({ title: "Switched OpenID", icon: "none" });
  },

  async deleteDevUserOpenid(e) {
    if (!this.data.isFake) return;

    const openid = String(e.currentTarget.dataset.openid || "").trim();
    if (!openid) return;

    if (!isDeletableUserOpenid(openid)) {
      wx.showToast({ title: "Only fake users can be deleted here", icon: "none" });
      return;
    }

    wx.showModal({
      title: "Confirm Delete",
      content: `Delete user OpenID:\n${openid}`,
      confirmText: "Delete",
      cancelText: "Cancel",
      success: async (res) => {
        if (!res.confirm) return;

        try {
          // 1) remove from local list
          const users = loadLocalDevUsers().filter(u => String(u) !== openid);
          saveLocalDevUsers(users);

          // 2) remove from fake DB list (requires fake function case: devDeleteUserOpenid)
          await callFunction({ name: "devDeleteUserOpenid", data: { openid } });

          // 3) if current dev openid is deleted, fallback to super admin
          const current = wx.getStorageSync(DEV_OPENID_KEY);
          if (String(current) === openid) {
            wx.setStorageSync(DEV_OPENID_KEY, DEFAULT_OPENIDS[0]);
          }

          // 4) remove from UI immediately
          const filtered = (this.data.devOpenidItems || []).filter(x => x.openid !== openid);
          this.setData({
            devOpenidItems: filtered,
            devOpenidLabel: getDevOpenidLabel(),
            devMenuOpen: false
          });

          // 5) reload from sources to ensure sync
          const devOpenidItems = await this.reloadDevOpenidItems(true);
          this.setData({
            devOpenidItems,
            devOpenidLabel: getDevOpenidLabel()
          });

          wx.showToast({ title: "Deleted", icon: "success" });
        } catch (err) {
          wx.showToast({ title: err.message || "Delete failed", icon: "none" });
        }
      }
    });
  },

  closeAllMenus() {
    this.setData({ langMenuOpen: false, devMenuOpen: false });
  },

  // ---------- Login ----------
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
