// miniprogram/pages/admin_home/admin_manage.js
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

    managedRoleOptions: [] // [{key, checked, disabled}]
  },

  async onShow() {
    const auth = wx.getStorageSync("auth");
    if (!auth || !auth.isAdmin) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }

    const meRole = String(auth.role || "ADMIN");
    const myManaged = (auth.scopes || []).filter((x) => ROLE_KEYS.includes(String(x)));

    this.setData({
      i18n: buildI18n("admin_manage"),
      meRole,
      myManaged
    });

    this.initRoleOptions();
    await this.reloadAdmins();
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("admin_manage") });
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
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

    this.setData({ roleOptions: opts, editRoleIndex: 0 });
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

  goInvite() {
    wx.navigateTo({ url: "/pages/admin_invite/admin_invite" });
  },

  openEdit(e) {
    const openid = String(e.currentTarget.dataset.openid || "");
    const admin = (this.data.admins || []).find((x) => x.openid === openid);
    if (!admin) return;

    const roleOptions = this.data.roleOptions || [];
    let idx = roleOptions.findIndex((x) => x.value === admin.role);
    if (idx < 0) idx = 0;

    const meRole = this.data.meRole;
    const myManagedSet = toSet(this.data.myManaged || []);
    const managed = new Set(Array.isArray(admin.managed_roles) ? admin.managed_roles : []);

    const managedRoleOptions = ROLE_KEYS.map((k) => {
      const disabled = meRole !== "SUPER_ADMIN" && !myManagedSet.has(k);
      return { key: k, checked: managed.has(k), disabled };
    });

    this.setData({
      editOpen: true,
      editOpenid: openid,
      editRoleIndex: idx,
      managedRoleOptions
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

  onLogout() {}
});
