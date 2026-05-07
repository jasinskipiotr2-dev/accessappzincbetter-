// miniprogram/pages/admin_home/admin_home.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

function isSeniorPlus(role) {
  return role === "SUPER_ADMIN" || role === "SENIOR_ADMIN";
}

function roleToText(role, i18n) {
  if (role === "SUPER_ADMIN") return i18n.roleSuper || "Super Admin";
  if (role === "SENIOR_ADMIN") return i18n.roleSenior || "Senior Admin";
  if (role === "ADMIN") return i18n.roleAdmin || "Admin";
  return i18n.roleAdmin || "Admin";
}

function roleToClass(role) {
  if (role === "SUPER_ADMIN") return "super";
  if (role === "SENIOR_ADMIN") return "senior";
  return "admin";
}

function syncAuthToGlobal(auth) {
  try {
    const app = getApp();

    app.globalData = app.globalData || {};
    app.globalData.openid = auth && auth.openid;
    app.globalData.auth = auth || null;
  } catch (_) {}
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_home"),
    common: buildI18n("common"),
    appVersion: APP_VERSION,

    adminRole: "ADMIN",
    adminRoleText: "",
    adminRoleClass: "admin",
    isSeniorPlus: false
  },

  onLoad() {},

  async onShow() {
    this.refreshI18n();

    try {
      const auth = await callFunction({
        name: "authLogin",
        data: {}
      });

      wx.setStorageSync("auth", auth);
      syncAuthToGlobal(auth);

      if (!auth || !auth.isAdmin) {
        wx.redirectTo({ url: "/pages/login/login" });
        return;
      }

      this.applyAdminAuth(auth);
    } catch (e) {
      const auth = wx.getStorageSync("auth");

      if (!auth || !auth.isAdmin) {
        wx.redirectTo({ url: "/pages/login/login" });
        return;
      }

      this.applyAdminAuth(auth);
    }
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");

    if (topbar && topbar.onPageScroll) {
      topbar.onPageScroll(e.scrollTop);
    }
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.refreshI18n();
  },

  refreshI18n() {
    const i18n = buildI18n("admin_home");
    const role = this.data.adminRole || "ADMIN";

    this.setData({
      i18n,
      common: buildI18n("common"),
      appVersion: APP_VERSION,
      adminRoleText: roleToText(role, i18n)
    });
  },

  applyAdminAuth(auth) {
    const i18n = this.data.i18n || buildI18n("admin_home");
    const role = String((auth && auth.role) || "ADMIN");

    this.setData({
      adminRole: role,
      adminRoleText: roleToText(role, i18n),
      adminRoleClass: roleToClass(role),
      isSeniorPlus: isSeniorPlus(role)
    });
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  openModule(e) {
    const key = e.currentTarget.dataset.key;
    const i18n = this.data.i18n || {};

    const auth = wx.getStorageSync("auth");

    if (!auth || !auth.isAdmin) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }

    const role = String(auth.role || "ADMIN");
    const seniorPlus = isSeniorPlus(role);
    const seniorOnly = key === "docs" || key === "audit" || key === "manage";

    if (seniorOnly && !seniorPlus) {
      wx.showToast({
        title: i18n.toastNoPermission || "No permission",
        icon: "none"
      });
      return;
    }

    const routes = {
      review: "/pages/admin_event_center/admin_event_center",
      visitor: "/pages/admin_visitor_analytics/admin_visitor_analytics",
      docs: "/pages/admin_docs/admin_docs",
      audit: "/pages/admin_audit_analytics/admin_audit_analytics",
      manage: "/pages/admin_manage/admin_manage"
    };

    const url = routes[key];

    if (!url) {
      wx.showToast({
        title: i18n.toastComingSoon || "Coming soon",
        icon: "none"
      });
      return;
    }

    wx.navigateTo({
      url,
      fail: () => {
        wx.showToast({
          title: i18n.toastComingSoon || "Coming soon",
          icon: "none"
        });
      }
    });
  }
});