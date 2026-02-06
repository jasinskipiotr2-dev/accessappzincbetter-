// miniprogram/pages/admin_manage/admin_manage.js
import { callFunction } from "../../cloud/index";

function canManageRole(requesterRole, targetRole) {
  if (requesterRole === "SUPER_ADMIN") return targetRole === "SENIOR_ADMIN" || targetRole === "ADMIN";
  if (requesterRole === "SENIOR_ADMIN") return targetRole === "ADMIN";
  return false;
}

Page({
  data: {
    admins: [],
    meRole: "ADMIN",

    editOpen: false,
    editOpenid: "",
    roleOptions: [],
    editRoleIndex: 0,

    managedRoleOptions: [] // [{key, checked}]
  },

  async onShow() {
    const auth = wx.getStorageSync("auth");
    if (!auth || !auth.isAdmin) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }

    this.setData({ meRole: String(auth.role || "ADMIN") });

    this.initRoleOptions();
    await this.reloadAdmins();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  initRoleOptions() {
    const meRole = this.data.meRole;

    // SUPER: can set SENIOR/ADMIN; SENIOR: ADMIN only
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

  // ✅ Refresh button handler (bindtap="onReloadTap")
  onReloadTap() {
    this.reloadAdmins();
  },

  // ✅ The real loader (no name collision)
  async reloadAdmins() {
    try {
      const r = await callFunction({ name: "adminManageList", data: {} });
      const meRole = this.data.meRole;
      const auth = wx.getStorageSync("auth") || {};
      const myOpenid = String(auth.openid || "");

      const admins = (r.admins || []).map((a) => {
        const roles = Array.isArray(a.managed_roles) ? a.managed_roles : [];
        const managed_roles_text = roles.length ? roles.join(", ") : "-";

        const canEdit = a.openid !== myOpenid && canManageRole(meRole, a.role);
        const canDelete = canEdit;

        return { ...a, managed_roles_text, canEdit, canDelete };
      });

      this.setData({ admins });
    } catch (e) {
      wx.showToast({ title: (e && e.message) || "Load failed", icon: "none" });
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

    const managed = new Set(Array.isArray(admin.managed_roles) ? admin.managed_roles : []);
    const managedRoleOptions = ["logistics", "supplier", "visitor"].map((k) => ({
      key: k,
      checked: managed.has(k)
    }));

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

  // ✅ checkbox-group change gives selected array
  onManagedRolesChange(e) {
    const val = (e && e.detail && e.detail.value) || [];
    const selected = new Set(val.map(String));
    const next = (this.data.managedRoleOptions || []).map((x) => ({
      ...x,
      checked: selected.has(x.key)
    }));
    this.setData({ managedRoleOptions: next });
  },

  async saveEdit() {
    const openid = String(this.data.editOpenid || "").trim();
    const role = (this.data.roleOptions[this.data.editRoleIndex] || {}).value || "ADMIN";
    const managed_roles = (this.data.managedRoleOptions || []).filter((x) => x.checked).map((x) => x.key);

    if (!openid) {
      wx.showToast({ title: "Missing openid", icon: "none" });
      return;
    }

    if (managed_roles.length === 0) {
      wx.showToast({ title: "Select at least one managed role", icon: "none" });
      return;
    }

    try {
      await callFunction({
        name: "adminManageUpdate",
        data: { openid, role, managed_roles }
      });

      wx.showToast({ title: "Saved", icon: "success" });
      this.closeEdit();
      await this.reloadAdmins();
    } catch (e) {
      wx.showToast({ title: (e && e.message) || "Save failed", icon: "none" });
    }
  },

  deleteAdmin(e) {
    const openid = String(e.currentTarget.dataset.openid || "").trim();
    if (!openid) return;

    wx.showModal({
      title: "Confirm",
      content: `Delete admin: ${openid}?`,
      success: async (res) => {
        if (!res.confirm) return;

        try {
          await callFunction({ name: "adminManageDelete", data: { openid } });
          wx.showToast({ title: "Deleted", icon: "success" });
          await this.reloadAdmins();
        } catch (err) {
          wx.showToast({ title: (err && err.message) || "Delete failed", icon: "none" });
        }
      }
    });
  },

  onLogout() {
    // top-bar handles it
  }
});
