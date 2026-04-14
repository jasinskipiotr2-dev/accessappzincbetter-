// miniprogram/pages/login/login.js
import { callFunction } from "../../cloud/index";
const { buildI18n, setLang, getLang, getLangOptions, langToLabel } = require("../../i18n/index");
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

function getLoginTopSafeInsetPx() {
  try {
    const menu = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect();
    if (menu && menu.bottom) {
      // 放到膠囊按鈕下方，再留一點間距
      return Math.max(0, Math.ceil(menu.bottom + 8));
    }
  } catch (e) {}

  // fallback
  return 44;
}

Page({
  data: {
    topbarHeightPx: 98,
    topSafeInsetPx: 44,

    loading: false,
    i18n: {},

    // language
    langMenuOpen: false,
    lang: "eng",
    langLabel: "English",
    langOptions: [],

    // fake dev
    isFake: false,
    devMenuOpen: false,
    devOpenidLabel: "",
    devOpenidItems: [] // [{openid, canDelete}]
  },

  onLoad() {
    this.setData({
      topSafeInsetPx: getLoginTopSafeInsetPx()
    });
  },

  async onShow() {
    // language (統一從 i18n/index 的 storage 取得)
    let lang = getLang() || "eng";
    setLang(lang);

    const options = getLangOptions(); // [{code,label}]
    const isFake = !!(ENV && ENV.USE_FAKE_CLOUD);

    // ensure current DEV openid exists (fake only)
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
    if (!lang) return;

    setLang(lang);
    this.setData({
      lang,
      langLabel: langToLabel(lang),
      i18n: buildI18n("login"),
      langMenuOpen: false
    });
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
      content: `Delete user OpenID:\n${openid}\n\nThis will also purge fake DB data.`,
      confirmText: "Delete",
      cancelText: "Cancel",
      success: async (res) => {
        if (!res.confirm) return;

        try {
          // ✅ 1) delete in fake DB (must succeed)
          await callFunction({ name: "devDeleteUserOpenid", data: { openid } });

          // ✅ 2) remove from local list too
          const users = loadLocalDevUsers().filter((u) => String(u) !== openid);
          saveLocalDevUsers(users);

          // ✅ 3) if current dev openid is deleted, fallback to super admin
          const current = wx.getStorageSync(DEV_OPENID_KEY);
          if (String(current) === openid) {
            wx.setStorageSync(DEV_OPENID_KEY, DEFAULT_OPENIDS[0]);
          }

          // ✅ 4) reload FROM SERVER to ensure menu is accurate
          const devOpenidItems = await this.reloadDevOpenidItems(true);

          // ✅ 5) additionally sync local fake-user cache to server result
          const serverOpenids = devOpenidItems.map((x) => x.openid);
          const nextLocal = loadLocalDevUsers().filter((x) => serverOpenids.includes(String(x)));
          saveLocalDevUsers(nextLocal);

          this.setData({
            devOpenidItems,
            devOpenidLabel: getDevOpenidLabel(),
            devMenuOpen: false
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
      // ✅ FAKE 模式：把目前選的 openid 傳給 authLogin
      const data = {};
      if (this.data.isFake) {
        data.openid = wx.getStorageSync(DEV_OPENID_KEY) || DEFAULT_OPENIDS[0];
      }

      const res = await callFunction({ name: "authLogin", data });

      // ✅ 先存 storage（所有頁面都能讀到）
      wx.setStorageSync("auth", res);

      // ✅ 再存 globalData（有些 guard 可能用到）
      const app = getApp();
      app.globalData.openid = res.openid;
      app.globalData.auth = res;

      // ✅ invite bridge (priority)
      if (res && res.pendingInvite) {
        wx.hideLoading();
        wx.redirectTo({ url: "/pages/admin_invite_accept/admin_invite_accept" });
        return;
      }

      // ✅ consent check
      const status = await callFunction({ name: "privacyConsentStatusGet", data: {} });
      wx.hideLoading();

      if (status && status.consentRequired) {
        wx.redirectTo({
          url: `/pages/privacy_consent/privacy_consent?mode=consent&fromLogin=1`
        });
        return;
      }

      wx.redirectTo({
        url: res.isAdmin ? "/pages/admin_home/admin_home" : "/pages/user_home/user_home"
      });
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: e.message || "Login failed", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  }
});