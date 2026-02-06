// miniprogram/pages/admin_invite/admin_invite.js
import { callFunction } from "../../cloud/index";

Page({
  data: {
    wechatId: "",
    searched: false,
    found: false,
    profile: null,

    meRole: "ADMIN",
    myManaged: [],

    roleOptions: [],
    roleIndex: 0,

    managedRoleOptions: [] // [{key, checked}]
  },

  async onShow() {
    const auth = wx.getStorageSync("auth");
    if (!auth || !auth.isAdmin) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }
    this.setData({
      meRole: String(auth.role || "ADMIN"),
      myManaged: (auth.scopes || []).filter(x => ["logistics","supplier","visitor"].includes(x))
    });

    this.initOptions();
  },

  initOptions() {
    const meRole = this.data.meRole;

    let roleOptions = [];
    if (meRole === "SUPER_ADMIN") {
      roleOptions = [{ label: "ADMIN", value: "ADMIN" }, { label: "SENIOR_ADMIN", value: "SENIOR_ADMIN" }];
    } else if (meRole === "SENIOR_ADMIN") {
      roleOptions = [{ label: "ADMIN", value: "ADMIN" }];
    } else {
      roleOptions = [];
    }

    const managedRoleOptions = ["logistics", "supplier", "visitor"]
      .filter(r => this.data.myManaged.includes(r))
      .map(r => ({ key: r, checked: true }));

    this.setData({ roleOptions, roleIndex: 0, managedRoleOptions });
  },

  onWechatInput(e) {
    this.setData({ wechatId: e.detail.value || "" });
  },

  async search() {
    const q = String(this.data.wechatId || "").trim();
    if (!q) return;

    try {
      const r = await callFunction({ name: "adminSearchWechatId", data: { wechatId: q } });
      this.setData({
        searched: true,
        found: !!r.found,
        profile: r.found ? r.profile : null
      });
    } catch (e) {
      wx.showToast({ title: e.message || "Search failed", icon: "none" });
    }
  },

  onPickRole(e) {
    this.setData({ roleIndex: Number(e.detail.value || 0) });
  },

  onManagedChange(e) {
    const selected = new Set((e.detail.value || []).map(String));
    const next = this.data.managedRoleOptions.map(x => ({ ...x, checked: selected.has(x.key) }));
    this.setData({ managedRoleOptions: next });
  },

  async sendInvite() {
    if (!this.data.found) return;

    const to_wechatId = String(this.data.profile.wechatId || "");
    const target_role = this.data.roleOptions[this.data.roleIndex]?.value || "ADMIN";
    const managed_roles = this.data.managedRoleOptions.filter(x => x.checked).map(x => x.key);

    if (managed_roles.length === 0) {
      wx.showToast({ title: "Select at least one role", icon: "none" });
      return;
    }

    try {
      await callFunction({
        name: "adminInviteCreate",
        data: { to_wechatId, target_role, managed_roles }
      });
      wx.showToast({ title: "Invite sent", icon: "success" });
      wx.navigateBack();
    } catch (e) {
      wx.showToast({ title: e.message || "Send failed", icon: "none" });
    }
  },

  onLogout() {}
});
