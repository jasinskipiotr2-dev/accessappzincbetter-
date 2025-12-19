// miniprogram/pages/admin_home/admin_home.js
import { callFunction } from "../../cloud/index";

Page({
  data: {
    auth: {},
    scopesText: "",
    canAdminManage: false,

    admins: [],
    newOpenid: "",
    newScopes: "",
    roleOptions: ["ADMIN", "SENIOR_ADMIN"],
    roleIndex: 0
  },

  onShow() {
    const auth = wx.getStorageSync("auth") || {};
    if (!auth.isAdmin) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }

    const scopes = auth.scopes || [];
    this.setData({
      auth,
      scopesText: scopes.length ? scopes.join(", ") : "(none)",
      canAdminManage: scopes.includes("admin_manage")
    });

    if (scopes.includes("admin_manage")) {
      this.refreshAdmins();
    }
  },

  async refreshAdmins() {
    try {
      const res = await callFunction({ name: "adminListUsers", data: {} });
      this.setData({ admins: res.users || [] });
    } catch (e) {
      wx.showToast({ title: e.message || "Failed to load admins", icon: "none" });
    }
  },

  onNewOpenid(e) {
    this.setData({ newOpenid: e.detail.value });
  },

  onNewScopes(e) {
    this.setData({ newScopes: e.detail.value });
  },

  onRolePick(e) {
    this.setData({ roleIndex: Number(e.detail.value || 0) });
  },

  async createAdmin() {
    const openid = (this.data.newOpenid || "").trim();
    if (!openid) {
      wx.showToast({ title: "Missing openid", icon: "none" });
      return;
    }

    const role = this.data.roleOptions[this.data.roleIndex] || "ADMIN";
    const scopes = (this.data.newScopes || "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);

    try {
      await callFunction({
        name: "adminCreateUser",
        data: { newUser: { openid, role, scopes } }
      });

      wx.showToast({ title: "Created", icon: "success" });
      this.setData({ newOpenid: "", newScopes: "" });
      this.refreshAdmins();
    } catch (e) {
      wx.showToast({ title: e.message || "Create failed", icon: "none" });
    }
  },

  async setStatus(e) {
    const openid = e.currentTarget.dataset.openid;
    const status = e.currentTarget.dataset.status;

    try {
      await callFunction({ name: "adminSetStatus", data: { openid, status } });
      wx.showToast({ title: "Updated", icon: "success" });
      this.refreshAdmins();
    } catch (e2) {
      wx.showToast({ title: e2.message || "Update failed", icon: "none" });
    }
  },

  goClient() {
    wx.navigateTo({ url: "/pages/role/role" });
  },

  logout() {
    wx.removeStorageSync("auth");
    wx.redirectTo({ url: "/pages/login/login" });
  }
});
