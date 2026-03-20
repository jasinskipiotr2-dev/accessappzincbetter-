// miniprogram/pages/admin_manage/admin_manage.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

const ROLE_KEYS = ["logistics", "supplier", "visitor"];

function canManageRole(requesterRole, targetRole) {
  if (requesterRole === "SUPER_ADMIN") return targetRole === "SENIOR_ADMIN" || targetRole === "ADMIN";
  if (requesterRole === "SENIOR_ADMIN") return targetRole === "ADMIN";
  return false;
}

function toSet(arr) {
  return new Set((arr || []).map(String));
}

function hasOverlap(a, b) {
  const A = toSet(a);
  for (const x of (b || [])) if (A.has(String(x))) return true;
  return false;
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_manage"),

    admins: [],
    meRole: "ADMIN",
    myManaged: [],

    editOpen: false,
    editOpenid: "",
    roleOptions: [],
    editRoleIndex: 0,

    managedRoleOptions: [], // [{key, checked, disabled}]

    inviteOpen: false,
    inviteRoleIndex: 0,
    inviteManagedRoleOptions: [],
    generatingInvite: false,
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

    const meRole = String(auth.role || "ADMIN");
    const myManaged = (auth.scopes || []).filter((x) => ROLE_KEYS.includes(String(x)));

    this.setData({
      i18n: buildI18n("admin_manage"),
      meRole,
      myManaged
    });

    this.initRoleOptions();
    this.resetInviteState();
    this.initInviteOptions();
    await this.reloadAdmins();
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    const i18n = buildI18n("admin_manage");

    const editCheckedMap = new Map(
      (this.data.managedRoleOptions || []).map((x) => [x.key, !!x.checked])
    );
    const inviteCheckedMap = new Map(
      (this.data.inviteManagedRoleOptions || []).map((x) => [x.key, !!x.checked])
    );

    this.setData({
      i18n,
      managedRoleOptions: this.buildEditManagedRoleOptions(editCheckedMap),
      inviteManagedRoleOptions: this.buildInviteManagedRoleOptions(i18n, inviteCheckedMap)
    });
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onShareAppMessage() {
    if (!this.data.inviteReady || !this.data.invitePath) {
      return { title: "Admin Invite", path: "/pages/user_home/user_home" };
    }
    return { title: "Admin Invitation", path: this.data.invitePath };
  },

  initRoleOptions() {
    const meRole = this.data.meRole;

    let opts = [];
    if (meRole === "SUPER_ADMIN") {
      opts = [
        { label: "ADMIN", value: "ADMIN" },
        { label: "SENIOR_ADMIN", value: "SENIOR_ADMIN" }
      ];
    } else if (meRole === "SENIOR_ADMIN") {
      opts = [{ label: "ADMIN", value: "ADMIN" }];
    } else {
      opts = [];
    }

    this.setData({
      roleOptions: opts,
      editRoleIndex: 0,
      inviteRoleIndex: 0
    });
  },

  buildEditManagedRoleOptions(checkedMap, adminManaged) {
    const meRole = this.data.meRole;
    const myManagedSet = toSet(this.data.myManaged || []);
    const managed = checkedMap
      ? new Set(
          Array.from(checkedMap.entries())
            .filter(([, checked]) => !!checked)
            .map(([key]) => key)
        )
      : new Set(Array.isArray(adminManaged) ? adminManaged : []);

    return ROLE_KEYS.map((k) => {
      const disabled = meRole !== "SUPER_ADMIN" && !myManagedSet.has(k);
      return { key: k, checked: managed.has(k), disabled };
    });
  },

  buildInviteManagedRoleOptions(i18n, checkedMap) {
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

  initInviteOptions() {
    const i18n = this.data.i18n || {};
    const inviteManagedRoleOptions = this.buildInviteManagedRoleOptions(i18n, null);

    this.setData({
      inviteRoleIndex: 0,
      inviteManagedRoleOptions
    });
  },

  resetInviteState() {
    this.setData({
      inviteOpen: false,
      inviteRoleIndex: 0,
      generatingInvite: false,
      inviteReady: false,
      inviteCode: "",
      invitePath: "",
      inviteUrlLink: "",
      inviteLink: ""
    });
  },

  onReloadTap() {
    this.reloadAdmins();
  },

  async reloadAdmins() {
    const i18n = this.data.i18n || {};
    try {
      const r = await callFunction({ name: "adminManageList", data: {} });

      const meRole = this.data.meRole;
      const auth = wx.getStorageSync("auth") || {};
      const myOpenid = String(auth.openid || "");
      const myManaged = this.data.myManaged || [];

      const admins = (r.admins || []).map((a) => {
        const roles = Array.isArray(a.managed_roles) ? a.managed_roles : [];
        const managed_roles_text = roles.length ? roles.join(", ") : "-";

        let canEdit = a.openid !== myOpenid && canManageRole(meRole, a.role);

        if (meRole !== "SUPER_ADMIN" && canEdit) {
          canEdit = hasOverlap(roles, myManaged);
        }

        const canDelete = canEdit;

        return { ...a, managed_roles_text, canEdit, canDelete };
      });

      this.setData({ admins });
    } catch (e) {
      wx.showToast({ title: (e && e.message) || i18n.toastLoadFailed || "Load failed", icon: "none" });
    }
  },

  openInvite() {
    const i18n = this.data.i18n || {};
    const roleOptions = this.data.roleOptions || [];

    if (roleOptions.length === 0) {
      wx.showToast({ title: i18n.toastPermissionDenied || "Permission denied", icon: "none" });
      return;
    }

    this.resetInviteState();
    this.initInviteOptions();
    this.setData({ inviteOpen: true });
  },

  closeInvite() {
    this.setData({
      inviteOpen: false,
      generatingInvite: false
    });
  },

  onInvitePickRole(e) {
    this.setData({ inviteRoleIndex: Number((e && e.detail && e.detail.value) || 0) });
  },

  onInviteManagedChange(e) {
    const selected = new Set(((e && e.detail && e.detail.value) || []).map(String));
    const next = (this.data.inviteManagedRoleOptions || []).map((x) => ({
      ...x,
      checked: selected.has(x.key)
    }));
    this.setData({ inviteManagedRoleOptions: next });
  },

  async generateInvite() {
    if (this.data.generatingInvite) return;

    const i18n = this.data.i18n || {};
    const roleOptions = this.data.roleOptions || [];
    if (roleOptions.length === 0) {
      wx.showToast({ title: i18n.toastPermissionDenied || "Permission denied", icon: "none" });
      return;
    }

    const target_role = roleOptions[this.data.inviteRoleIndex]?.value || "ADMIN";
    const managed_roles = (this.data.inviteManagedRoleOptions || [])
      .filter((x) => x.checked)
      .map((x) => x.key);

    if (managed_roles.length === 0) {
      wx.showToast({
        title: i18n.toastSelectAtLeastOneRole || "Select at least one role",
        icon: "none"
      });
      return;
    }

    this.setData({ generatingInvite: true });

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
        generatingInvite: false,
        inviteReady: true,
        inviteCode,
        invitePath,
        inviteUrlLink,
        inviteLink
      });

      wx.showToast({ title: i18n.toastInviteGenerated || "Invite generated", icon: "success" });
    } catch (e) {
      console.error("[admin_manage] generateInvite failed:", e);
      this.setData({ generatingInvite: false });
      wx.showToast({
        title: e.message || (i18n.toastGenerateFailed || "Generate failed"),
        icon: "none"
      });
    }
  },

  copyInviteLink() {
    const i18n = this.data.i18n || {};
    const link = String(this.data.inviteUrlLink || this.data.inviteLink || "").trim();
    if (!link) return;

    wx.setClipboardData({
      data: link,
      success: () => wx.showToast({ title: i18n.toastCopied || "Copied", icon: "success" })
    });
  },

  openEdit(e) {
    const openid = String(e.currentTarget.dataset.openid || "");
    const admin = (this.data.admins || []).find((x) => x.openid === openid);
    if (!admin) return;

    const roleOptions = this.data.roleOptions || [];
    let idx = roleOptions.findIndex((x) => x.value === admin.role);
    if (idx < 0) idx = 0;

    this.setData({
      editOpen: true,
      editOpenid: openid,
      editRoleIndex: idx,
      managedRoleOptions: this.buildEditManagedRoleOptions(null, admin.managed_roles)
    });
  },

  closeEdit() {
    this.setData({ editOpen: false, editOpenid: "" });
  },

  onPickRole(e) {
    const idx = Number((e && e.detail && e.detail.value) || 0);
    this.setData({ editRoleIndex: idx });
  },

  onManagedRolesChange(e) {
    const val = (e && e.detail && e.detail.value) || [];
    const selected = new Set(val.map(String));

    const next = (this.data.managedRoleOptions || []).map((x) => {
      if (x.disabled) return x;
      return { ...x, checked: selected.has(x.key) };
    });

    this.setData({ managedRoleOptions: next });
  },

  async saveEdit() {
    const i18n = this.data.i18n || {};
    const openid = String(this.data.editOpenid || "").trim();
    if (!openid) {
      wx.showToast({ title: i18n.toastMissingOpenid || "Missing openid", icon: "none" });
      return;
    }

    const role = (this.data.roleOptions[this.data.editRoleIndex] || {}).value || "ADMIN";

    const editableSelected = (this.data.managedRoleOptions || [])
      .filter((x) => !x.disabled && x.checked)
      .map((x) => x.key);

    if (this.data.meRole === "SUPER_ADMIN" && editableSelected.length === 0) {
      wx.showToast({ title: i18n.toastSelectAtLeastOne || "Select at least one managed role", icon: "none" });
      return;
    }

    try {
      await callFunction({
        name: "adminManageUpdate",
        data: { openid, role, managed_roles: editableSelected }
      });

      wx.showToast({ title: i18n.toastSaved || "Saved", icon: "success" });
      this.closeEdit();
      await this.reloadAdmins();
    } catch (e) {
      wx.showToast({ title: (e && e.message) || i18n.toastSaveFailed || "Save failed", icon: "none" });
    }
  },

  deleteAdmin(e) {
    const i18n = this.data.i18n || {};
    const openid = String(e.currentTarget.dataset.openid || "").trim();
    if (!openid) return;

    wx.showModal({
      title: i18n.confirmTitle || "Confirm",
      content: `${i18n.confirmDeleteBodyPrefix || "Delete admin: "}${openid}?`,
      success: async (res) => {
        if (!res.confirm) return;

        try {
          await callFunction({ name: "adminManageDelete", data: { openid } });
          wx.showToast({ title: i18n.toastDeleted || "Deleted", icon: "success" });
          await this.reloadAdmins();
        } catch (err) {
          wx.showToast({ title: (err && err.message) || i18n.toastDeleteFailed || "Delete failed", icon: "none" });
        }
      }
    });
  },

  noop() {},

  onLogout() {}
});