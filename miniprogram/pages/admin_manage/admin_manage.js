// miniprogram/pages/admin_manage/admin_manage.js
import { callFunction } from "../../cloud/index";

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
    const myManaged = (auth.scopes || []).filter(x => ROLE_KEYS.includes(String(x)));

    this.setData({ meRole, myManaged });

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

  onReloadTap() {
    this.reloadAdmins();
  },

  async reloadAdmins() {
    try {
      const r = await callFunction({ name: "adminManageList", data: {} });

      const meRole = this.data.meRole;
      const auth = wx.getStorageSync("auth") || {};
      const myOpenid = String(auth.openid || "");
      const myManaged = this.data.myManaged || [];

      const admins = (r.admins || []).map((a) => {
        const roles = Array.isArray(a.managed_roles) ? a.managed_roles : [];
        const managed_roles_text = roles.length ? roles.join(", ") : "-";

        // canEdit still depends on role hierarchy AND not self
        let canEdit = a.openid !== myOpenid && canManageRole(meRole, a.role);

        // If you want an extra safety guard: require overlap for non-super
        if (meRole !== "SUPER_ADMIN" && canEdit) {
          canEdit = hasOverlap(roles, myManaged);
        }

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

    const meRole = this.data.meRole;
    const myManagedSet = toSet(this.data.myManaged || []);
    const managed = new Set(Array.isArray(admin.managed_roles) ? admin.managed_roles : []);

    // disabled rule:
    // - SUPER can edit all roles
    // - Non-SUPER: only roles within myManaged are editable; others disabled
    const managedRoleOptions = ROLE_KEYS.map((k) => {
      const disabled = meRole !== "SUPER_ADMIN" && !myManagedSet.has(k);
      return {
        key: k,
        checked: managed.has(k),
        disabled
      };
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

    // disabled ones won't change anyway, but we keep them stable
    const next = (this.data.managedRoleOptions || []).map((x) => {
      if (x.disabled) return x;
      return { ...x, checked: selected.has(x.key) };
    });

    this.setData({ managedRoleOptions: next });
  },

  async saveEdit() {
    const openid = String(this.data.editOpenid || "").trim();
    if (!openid) {
      wx.showToast({ title: "Missing openid", icon: "none" });
      return;
    }

    const role = (this.data.roleOptions[this.data.editRoleIndex] || {}).value || "ADMIN";

    // ✅ Only send editable roles to backend.
    // Backend will keep uneditable roles unchanged.
    const editableSelected = (this.data.managedRoleOptions || [])
      .filter((x) => !x.disabled && x.checked)
      .map((x) => x.key);

    // SUPER must ensure at least 1 role overall (since SUPER can edit all, editableSelected is the full set)
    if (this.data.meRole === "SUPER_ADMIN" && editableSelected.length === 0) {
      wx.showToast({ title: "Select at least one managed role", icon: "none" });
      return;
    }

    try {
      await callFunction({
        name: "adminManageUpdate",
        data: { openid, role, managed_roles: editableSelected }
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

  onLogout() {}
});
