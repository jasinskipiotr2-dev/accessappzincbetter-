// miniprogram/pages/admin_home/admin_home.js
import { callFunction } from "../../cloud/index";

const ROLE_OPTIONS_BY_ROLE = {
  SUPER_ADMIN: ["ADMIN", "SENIOR_ADMIN"],
  SENIOR_ADMIN: ["ADMIN"],
  ADMIN: [] // normally no create
};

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
    const canAdminManage = scopes.includes("admin_manage");

    // ✅ role-based UI options
    const myRole = auth.role || "ADMIN";
    const roleOptions = ROLE_OPTIONS_BY_ROLE[myRole] || [];

    this.setData({
      auth,
      scopesText: scopes.length ? scopes.join(", ") : "(none)",
      canAdminManage,

      roleOptions,
      roleIndex: 0 // reset to first available
    });

    if (canAdminManage) {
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

    // ✅ If SENIOR_ADMIN, roleOptions will only be ["ADMIN"]
    if (!this.data.roleOptions.length) {
      wx.showToast({ title: "No permission to create admins", icon: "none" });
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

      // refresh list (and login dropdown if you added devListLoginOpenids)
      this.refreshAdmins();
    } catch (e) {
      wx.showToast({ title: e.message || "Create failed", icon: "none" });
    }
  },

  async deleteAdmin(e) {
    const openid = e.currentTarget.dataset.openid;
    if (!openid) return;

    wx.showModal({
      title: "Confirm Delete",
      content: `Delete admin: ${openid} ?`,
      confirmText: "Delete",
      cancelText: "Cancel",
      success: async (res) => {
        if (!res.confirm) return;

        try {
          await callFunction({ name: "adminDeleteUser", data: { openid } });
          wx.showToast({ title: "Deleted", icon: "success" });
          this.refreshAdmins();
        } catch (err) {
          wx.showToast({ title: err.message || "Delete failed", icon: "none" });
        }
      }
    });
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
