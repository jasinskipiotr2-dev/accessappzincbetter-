// miniprogram/pages/admin_home/admin_invite.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

const ROLE_KEYS = ["logistics", "supplier", "visitor"];

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_invite"),

    meRole: "ADMIN",
    myManaged: [],

    roleOptions: [],
    roleIndex: 0,

    managedRoleOptions: [],

    generating: false,
    inviteReady: false,

    inviteCode: "",
    invitePath: "",
    inviteUrlLink: "",
    inviteLink: ""
  },

  async onShow() {
    const auth = wx.getStorageSync("auth");
    if (!auth || !auth.isAdmin) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }

    wx.showShareMenu({ withShareTicket: false });

    const i18n = buildI18n("admin_invite");

    this.setData({
      i18n,
      meRole: String(auth.role || "ADMIN"),
      myManaged: (auth.scopes || []).filter((x) => ROLE_KEYS.includes(String(x))),
      inviteReady: false,
      inviteCode: "",
      invitePath: "",
      inviteUrlLink: "",
      inviteLink: ""
    });

    this.initOptions();
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    const i18n = buildI18n("admin_invite");

    const checkedMap = new Map(
      (this.data.managedRoleOptions || []).map((x) => [x.key, !!x.checked])
    );

    const rebuiltManaged = this.buildManagedRoleOptions(i18n, checkedMap);

    this.setData({
      i18n,
      managedRoleOptions: rebuiltManaged
    });
  },

  onShareAppMessage() {
    if (!this.data.inviteReady || !this.data.invitePath) {
      return { title: "Admin Invite", path: "/pages/user_home/user_home" };
    }
    return { title: "Admin Invitation", path: this.data.invitePath };
  },

  buildManagedRoleOptions(i18n, checkedMap) {
    const labels = {
      logistics: i18n.roleLogistics || "logistics",
      supplier: i18n.roleSupplier || "supplier",
      visitor: i18n.roleVisitor || "visitor"
    };

    return ROLE_KEYS
      .filter((k) => (this.data.myManaged || []).includes(k))
      .map((k) => ({
        key: k,
        label: labels[k] || k,
        checked: checkedMap ? !!checkedMap.get(k) : true
      }));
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

    const i18n = this.data.i18n || {};

    const managedRoleOptions = this.buildManagedRoleOptions(i18n, null).map((x) => ({
      ...x,
      checked: true
    }));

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

    const i18n = this.data.i18n || {};
    const roleOptions = this.data.roleOptions || [];
    if (roleOptions.length === 0) {
      wx.showToast({ title: i18n.toastPermissionDenied || "Permission denied", icon: "none" });
      return;
    }

    const target_role = roleOptions[this.data.roleIndex]?.value || "ADMIN";
    const managed_roles = (this.data.managedRoleOptions || [])
      .filter((x) => x.checked)
      .map((x) => x.key);

    if (managed_roles.length === 0) {
      wx.showToast({
        title: i18n.toastSelectAtLeastOneRole || "Select at least one role",
        icon: "none"
      });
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
      const inviteUrlLink = String((r && (r.url_link || r.urlLink)) || "");

      if (!inviteCode || !invitePath) throw new Error("Invalid invite response");

      const inviteLink = inviteUrlLink || invitePath;

      this.setData({
        generating: false,
        inviteReady: true,
        inviteCode,
        invitePath,
        inviteUrlLink,
        inviteLink
      });

      wx.showToast({ title: i18n.toastInviteGenerated || "Invite generated", icon: "success" });
    } catch (e) {
      console.error("[admin_invite] generateInvite failed:", e);
      this.setData({ generating: false });
      wx.showToast({
        title: e.message || (this.data.i18n.toastGenerateFailed || "Generate failed"),
        icon: "none"
      });
    }
  },

  copyLink() {
    const i18n = this.data.i18n || {};
    const link = String(this.data.inviteUrlLink || this.data.inviteLink || "").trim();
    if (!link) return;

    wx.setClipboardData({
      data: link,
      success: () => wx.showToast({ title: i18n.toastCopied || "Copied", icon: "success" })
    });
  },

  onLogout() {}
});
