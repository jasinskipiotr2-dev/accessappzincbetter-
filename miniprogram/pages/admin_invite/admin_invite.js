// miniprogram/pages/admin_invite/admin_invite.js
import { callFunction } from "../../cloud/index";

Page({
  data: {
    meRole: "ADMIN",
    myManaged: [],

    roleOptions: [],
    roleIndex: 0,

    managedRoleOptions: [], // [{key, checked}]

    generating: false,
    inviteReady: false,
    inviteCode: "",
    invitePath: "",
    inviteLink: ""
  },

  async onShow() {
    const auth = wx.getStorageSync("auth");
    if (!auth || !auth.isAdmin) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }

    // allow share button
    wx.showShareMenu({ withShareTicket: false });

    this.setData({
      meRole: String(auth.role || "ADMIN"),
      myManaged: (auth.scopes || []).filter((x) => ["logistics", "supplier", "visitor"].includes(x)),
      inviteReady: false,
      inviteCode: "",
      invitePath: "",
      inviteLink: ""
    });

    this.initOptions();
  },

  onShareAppMessage() {
    if (!this.data.inviteReady || !this.data.invitePath) {
      return { title: "Admin Invite", path: "/pages/user_home/user_home" };
    }
    return {
      title: "Admin Invitation",
      path: this.data.invitePath
    };
  },

  initOptions() {
    const meRole = this.data.meRole;

    let roleOptions = [];
    if (meRole === "SUPER_ADMIN") {
      roleOptions = [
        { label: "ADMIN", value: "ADMIN" },
        { label: "SENIOR_ADMIN", value: "SENIOR_ADMIN" }
      ];
    } else if (meRole === "SENIOR_ADMIN") {
      roleOptions = [{ label: "ADMIN", value: "ADMIN" }];
    } else {
      roleOptions = [];
    }

    const managedRoleOptions = ["logistics", "supplier", "visitor"]
      .filter((r) => this.data.myManaged.includes(r))
      .map((r) => ({ key: r, checked: true }));

    this.setData({
      roleOptions,
      roleIndex: 0,
      managedRoleOptions
    });
  },

  onPickRole(e) {
    this.setData({ roleIndex: Number(e.detail.value || 0) });
  },

  onManagedChange(e) {
    const selected = new Set((e.detail.value || []).map(String));
    const next = (this.data.managedRoleOptions || []).map((x) => ({
      ...x,
      checked: selected.has(x.key)
    }));
    this.setData({ managedRoleOptions: next });
  },

  async generateInvite() {
    if (this.data.generating) return;

    const roleOptions = this.data.roleOptions || [];
    if (roleOptions.length === 0) {
      wx.showToast({ title: "Permission denied", icon: "none" });
      return;
    }

    const target_role = roleOptions[this.data.roleIndex]?.value || "ADMIN";
    const managed_roles = (this.data.managedRoleOptions || []).filter((x) => x.checked).map((x) => x.key);

    if (managed_roles.length === 0) {
      wx.showToast({ title: "Select at least one role", icon: "none" });
      return;
    }

    this.setData({ generating: true });

    try {
      const r = await callFunction({
        name: "adminInviteCreate",
        data: { target_role, managed_roles }
      });

      const inviteCode = String((r && r.invite_code) || "");
      const invitePath = String((r && r.path) || "");
      if (!inviteCode || !invitePath) throw new Error("Invalid invite response");

      // for display only: build a readable "link"
      // mini program doesn't have a real URL; show path so user can copy/share it.
      const inviteLink = invitePath;

      this.setData({
        generating: false,
        inviteReady: true,
        inviteCode,
        invitePath,
        inviteLink
      });

      wx.showToast({ title: "Invite generated", icon: "success" });
    } catch (e) {
      this.setData({ generating: false });
      wx.showToast({ title: e.message || "Generate failed", icon: "none" });
    }
  },

  copyLink() {
    const link = String(this.data.inviteLink || "").trim();
    if (!link) return;
    wx.setClipboardData({
      data: link,
      success: () => wx.showToast({ title: "Copied", icon: "success" })
    });
  },

  onLogout() {}
});
