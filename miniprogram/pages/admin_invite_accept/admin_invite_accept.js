// miniprogram/pages/admin_invite_accept/admin_invite_accept.js
import { callFunction } from "../../cloud/index";

Page({
  data: {
    invites: []
  },

  async onShow() {
    const auth = wx.getStorageSync("auth");
    if (!auth) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }

    await this.reload();
  },

  async reload() {
    try {
      const r = await callFunction({ name: "inviteInboxList", data: {} });
      const invites = (r.invites || []).map((x) => {
        const roles = Array.isArray(x.managed_roles) ? x.managed_roles : [];
        return {
          ...x,
          managed_roles_text: roles.length ? roles.join(", ") : "-"
        };
      });
      this.setData({ invites });
    } catch (e) {
      wx.showToast({ title: e.message || "Load failed", icon: "none" });
    }
  },  

  async respond(e) {
    const inviteId = String(e.currentTarget.dataset.id || "");
    const decision = String(e.currentTarget.dataset.decision || "");
    if (!inviteId) return;

    try {
      await callFunction({ name: "inviteRespond", data: { inviteId, decision } });

      // refresh auth (user became admin if accepted)
      const auth = await callFunction({ name: "authLogin", data: {} });
      wx.setStorageSync("auth", auth);

      if (decision === "accept") {
        wx.showToast({ title: "Accepted", icon: "success" });
        wx.redirectTo({ url: "/pages/admin_home/admin_home" });
      } else {
        wx.showToast({ title: "Rejected", icon: "success" });
        await this.reload();
        if ((this.data.invites || []).length === 0) {
          wx.redirectTo({ url: "/pages/user_home/user_home" });
        }
      }
    } catch (err) {
      wx.showToast({ title: err.message || "Failed", icon: "none" });
    }
  },

  goHome() {
    wx.redirectTo({ url: "/pages/user_home/user_home" });
  },

  onLogout() {}
});
