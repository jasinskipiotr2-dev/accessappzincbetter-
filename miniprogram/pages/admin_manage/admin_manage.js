// miniprogram/pages/admin_manage/admin_manage.js
const { callFunction } = require("../../cloud/index");
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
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

  for (const x of (b || [])) {
    if (A.has(String(x))) return true;
  }

  return false;
}

function adminRoleToLabel(role, i18n) {
  const r = String(role || "").trim();

  if (r === "SUPER_ADMIN") return i18n.roleSuperAdmin || "Super Admin";
  if (r === "SENIOR_ADMIN") return i18n.roleSeniorAdmin || "Senior Admin";
  if (r === "ADMIN") return i18n.roleAdmin || "Admin";

  return r || "-";
}

function adminRoleRank(role) {
  const r = String(role || "").trim();

  if (r === "SUPER_ADMIN") return 0;
  if (r === "SENIOR_ADMIN") return 1;
  if (r === "ADMIN") return 2;

  return 9;
}

function adminNameForSort(admin) {
  return String(
    (admin && (admin.adminName || admin.displayName || admin.openid)) || ""
  );
}

function roleKeyToLabel(k, i18n) {
  const key = String(k || "").trim();

  if (key === "logistics") return i18n.roleLogistics || "Logistics";
  if (key === "supplier") return i18n.roleSupplier || "Supplier";
  if (key === "visitor") return i18n.roleVisitor || "Visitor";

  return key;
}

function formatManagedRolesText(roles, i18n) {
  const arr = Array.isArray(roles) ? roles : [];

  if (!arr.length) {
    return "-";
  }

  return arr.map((k) => roleKeyToLabel(k, i18n)).join(", ");
}

function formatStatus(status, i18n) {
  const s = String(status || "");

  if (s === "pending") return i18n.statusPending || "Pending";
  if (s === "activated") return i18n.statusActivated || "Awaiting Response";
  if (s === "accepted") return i18n.statusAccepted || "Accepted";
  if (s === "expired") return i18n.statusExpired || "Expired";

  return s || "-";
}

function formatTime(ts) {
  const n = Number(ts || 0);
  if (!n) return "-";

  try {
    const d = new Date(n);
    const Y = d.getFullYear();
    const M = `${d.getMonth() + 1}`.padStart(2, "0");
    const D = `${d.getDate()}`.padStart(2, "0");
    const h = `${d.getHours()}`.padStart(2, "0");
    const m = `${d.getMinutes()}`.padStart(2, "0");

    return `${Y}-${M}-${D} ${h}:${m}`;
  } catch (_) {
    return "-";
  }
}

function normalizeDaysInput(v) {
  const n = Math.floor(Number(v || 0));

  if (!Number.isFinite(n)) return 1;

  return Math.min(30, Math.max(1, n));
}

function canManageAdminsFromAuth(auth) {
  if (!auth) return false;

  const role = String(auth.role || "").toUpperCase();

  if (role === "SUPER_ADMIN" || role === "SENIOR_ADMIN") {
    return true;
  }

  const scopes = Array.isArray(auth.scopes) ? auth.scopes.map(String) : [];
  return scopes.includes("admin_manage");
}

function pickOpenid(obj) {
  return String(
    (obj && (
      obj.openid ||
      obj._openid ||
      obj.openId ||
      obj.OPENID
    )) ||
    ""
  ).trim();
}

function pickMyOpenidFromSources(r, auth) {
  return String(
    (r && (r.myOpenid || r.openid || r._openid)) ||
    pickOpenid(auth) ||
    ""
  ).trim();
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_manage"),
    appVersion: APP_VERSION,

    admins: [],
    meRole: "ADMIN",
    myManaged: [],
    canManageAdmins: false,

    editOpen: false,
    editOpenid: "",
    editAdminName: "",
    editCanEditRole: false,
    roleOptions: [],
    editRoleIndex: 0,
    editRoleDropdownOpen: false,

    managedRoleOptions: [],

    inviteOpen: false,
    inviteRoleIndex: 0,
    inviteRoleDropdownOpen: false,
    inviteManagedRoleOptions: [],
    inviteExpireDays: "1",
    generatingInvite: false,
    inviteReady: false,
    inviteCode: "",
    invitePath: "",
    inviteUrlLink: "",
    inviteLink: "",

    inviteRecords: [],
    inviteLoading: false,
    inviteHistoryOpen: false
  },

  onShow() {
    const auth = wx.getStorageSync("auth");

    if (!auth || !auth.isAdmin) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }

    wx.showShareMenu({ withShareTicket: false });

    const meRole = String(auth.role || "ADMIN");
    const myManaged = (auth.scopes || []).filter((x) => ROLE_KEYS.includes(String(x)));
    const canManageAdmins = canManageAdminsFromAuth(auth);

    this.setData({
      meRole,
      myManaged,
      canManageAdmins
    });

    this.refreshI18n();
    this.initRoleOptions();
    this.resetInviteState();
    this.initInviteOptions();
    this.reloadAll();
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    setTimeout(() => {
      this.refreshI18n();
      this.initRoleOptions();
    }, 0);
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");

    if (topbar && topbar.onPageScroll) {
      topbar.onPageScroll(e.scrollTop);
    }
  },

  onShareAppMessage(res) {
    const i18n = this.data.i18n || {};
    const target = res && res.target;
    const pathFromButton = target && target.dataset ? String(target.dataset.path || "") : "";
    const path = pathFromButton || String(this.data.invitePath || "");

    return {
      title: i18n.shareInviteTitle || "Admin Invitation",
      path: path || "/pages/user_home/user_home"
    };
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  noop() {},

  refreshI18n() {
    const i18n = buildI18n("admin_manage");

    const editCheckedMap = new Map(
      (this.data.managedRoleOptions || []).map((x) => [x.key, !!x.checked])
    );
    const inviteCheckedMap = new Map(
      (this.data.inviteManagedRoleOptions || []).map((x) => [x.key, !!x.checked])
    );

    const admins = (this.data.admins || []).map((a) => {
      const canEdit = !!a.canEdit;
      const canDelete = !!a.canDelete;

      return {
        ...a,
        roleText: adminRoleToLabel(a.role, i18n),
        adminNameLabel: a.isSelf
          ? (i18n.labelAdminNameSelf || `${i18n.labelAdminName || "Admin Name"} (You)`)
          : (i18n.labelAdminName || "Admin Name"),
        managed_roles_text: formatManagedRolesText(a.managed_roles, i18n),

        editDisabled: !canEdit,
        removeDisabled: !canDelete
      };
    });

    this.setData({
      i18n,
      appVersion: APP_VERSION,
      admins,
      managedRoleOptions: this.buildEditManagedRoleOptions(editCheckedMap),
      inviteManagedRoleOptions: this.buildInviteManagedRoleOptions(i18n, inviteCheckedMap),
      inviteRecords: this.decorateInviteRecords(this.data.inviteRecords || [], i18n)
    });
  },

  initRoleOptions() {
    const i18n = this.data.i18n || {};
    const meRole = this.data.meRole;

    let opts = [];

    if (meRole === "SUPER_ADMIN") {
      opts = [
        { label: i18n.roleAdmin || "Admin", value: "ADMIN" },
        { label: i18n.roleSeniorAdmin || "Senior Admin", value: "SENIOR_ADMIN" }
      ];
    } else if (meRole === "SENIOR_ADMIN") {
      opts = [
        { label: i18n.roleAdmin || "Admin", value: "ADMIN" }
      ];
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

      return {
        key: k,
        checked: managed.has(k),
        disabled
      };
    });
  },

  buildInviteManagedRoleOptions(i18n, checkedMap) {
    return ROLE_KEYS
      .filter((k) => (this.data.myManaged || []).includes(k))
      .map((k) => ({
        key: k,
        label: roleKeyToLabel(k, i18n || {}),
        checked: checkedMap ? !!checkedMap.get(k) : true
      }));
  },

  initInviteOptions() {
    const i18n = this.data.i18n || {};
    const inviteManagedRoleOptions = this.buildInviteManagedRoleOptions(i18n, null);

    this.setData({
      inviteRoleIndex: 0,
      inviteRoleDropdownOpen: false,
      inviteManagedRoleOptions,
      inviteExpireDays: "1"
    });
  },

  resetInviteState() {
    this.setData({
      inviteOpen: false,
      inviteRoleIndex: 0,
      inviteRoleDropdownOpen: false,
      inviteExpireDays: "1",
      generatingInvite: false,
      inviteReady: false,
      inviteCode: "",
      invitePath: "",
      inviteUrlLink: "",
      inviteLink: ""
    });
  },

  async reloadAll() {
    await this.reloadAdmins();

    if (this.data.canManageAdmins) {
      await this.reloadInvites();
    } else {
      this.setData({
        inviteRecords: [],
        inviteLoading: false,
        inviteHistoryOpen: false
      });
    }
  },

  async reloadAdmins() {
    const i18n = this.data.i18n || {};

    try {
      const r = await callFunction({
        name: "adminManageList",
        data: {}
      });

      const meRole = this.data.meRole;
      const auth = wx.getStorageSync("auth") || {};
      const myOpenid = pickMyOpenidFromSources(r, auth);
      const myManaged = this.data.myManaged || [];
      const canManageAdmins =
        r && typeof r.canManageAdmins === "boolean"
          ? r.canManageAdmins
          : this.data.canManageAdmins;

      const admins = (r.admins || []).map((a) => {
        const actionOpenid = pickOpenid(a);
        const roles = Array.isArray(a.managed_roles) ? a.managed_roles : [];
        const managed_roles_text = formatManagedRolesText(roles, i18n);
        const isSelf = !!actionOpenid && !!myOpenid && actionOpenid === myOpenid;

        let canEditRole = !isSelf && canManageAdmins && canManageRole(meRole, a.role);

        if (meRole !== "SUPER_ADMIN" && canEditRole) {
          canEditRole = hasOverlap(roles, myManaged);
        }

        const canEditName = isSelf || canEditRole;
        const canEdit = !!canEditName;
        const canDelete = !!(isSelf || canEditRole);
        const sortGroup = isSelf ? 0 : (canEditRole ? 1 : 2);

        return {
          ...a,

          actionOpenid,
          openid: actionOpenid || String(a.openid || ""),

          isSelf,
          canEditRole,
          canEditName,
          canEdit,
          canDelete,

          editDisabled: !canEdit,
          removeDisabled: !canDelete,

          sortGroup,

          adminName: String(a.adminName || a.admin_name || a.displayName || a.display_name || ""),
          adminNameLabel: isSelf
            ? (i18n.labelAdminNameSelf || `${i18n.labelAdminName || "Admin Name"} (You)`)
            : (i18n.labelAdminName || "Admin Name"),
          roleText: adminRoleToLabel(a.role, i18n),
          inviterName: String(a.inviterName || a.inviter_name || ""),
          managed_roles_text
        };
      });

      admins.sort((a, b) => {
        if (a.sortGroup !== b.sortGroup) return a.sortGroup - b.sortGroup;

        const ra = adminRoleRank(a.role);
        const rb = adminRoleRank(b.role);

        if (ra !== rb) return ra - rb;

        return adminNameForSort(a).localeCompare(adminNameForSort(b));
      });

      this.setData({
        admins,
        canManageAdmins
      });
    } catch (e) {
      wx.showToast({
        title: (e && e.message) || i18n.toastLoadFailed || "Load failed",
        icon: "none"
      });
    }
  },

  decorateInviteRecords(records, i18nArg) {
    const i18n = i18nArg || this.data.i18n || {};

    return (records || []).map((x) => {
      const inviteCode = String(x.invite_code || x.code || "").trim();
      const invitePath = String(x.path || "").trim();
      const inviteUrlLink = String(x.url_link || x.urlLink || "").trim();
      const inviteLink = inviteUrlLink || invitePath;

      return {
        ...x,
        target_role_text: adminRoleToLabel(x.target_role, i18n),
        invite_code_text: inviteCode || "-",
        path: invitePath,
        url_link: inviteUrlLink,
        inviteLink,
        managed_roles_text: formatManagedRolesText(x.managed_roles, i18n),
        status_text: formatStatus(x.status, i18n),
        created_at_text: formatTime(x.created_at),
        expires_at_text: formatTime(x.expires_at),
        redeemed_at_text: formatTime(x.redeemed_at),
        redeemed_name: String(x.redeemed_name || x.redeemed_by_name || "").trim(),
        hasInviteCode: !!inviteCode,
        hasExternalLink: !!inviteUrlLink,
        invite_link_text:
          inviteLink ||
          (i18n.inviteLinkUnavailable || "No external link is available. Please use Share.")
      };
    });
  },

  async reloadInvites() {
    const i18n = this.data.i18n || {};

    this.setData({ inviteLoading: true });

    try {
      const r = await callFunction({
        name: "adminInviteList",
        data: {}
      });
      const inviteRecords = this.decorateInviteRecords((r && r.invites) || []);

      this.setData({
        inviteRecords,
        inviteLoading: false
      });
    } catch (e) {
      this.setData({ inviteLoading: false });

      wx.showToast({
        title: (e && e.message) || i18n.toastLoadInviteFailed || "Failed to load invitation history",
        icon: "none"
      });
    }
  },

  toggleInviteHistory() {
    this.setData({
      inviteHistoryOpen: !this.data.inviteHistoryOpen
    });
  },

  openInvite() {
    const i18n = this.data.i18n || {};
    const roleOptions = this.data.roleOptions || [];

    if (!this.data.canManageAdmins || !roleOptions.length) {
      wx.showToast({
        title: i18n.toastPermissionDenied || "Permission denied",
        icon: "none"
      });
      return;
    }

    this.resetInviteState();
    this.initInviteOptions();
    this.setData({ inviteOpen: true });
  },

  closeInvite() {
    this.setData({
      inviteOpen: false,
      inviteRoleDropdownOpen: false,
      generatingInvite: false
    });
  },

  toggleInviteRoleDropdown() {
    const roleOptions = this.data.roleOptions || [];
    if (!roleOptions.length) return;

    this.setData({
      inviteRoleDropdownOpen: !this.data.inviteRoleDropdownOpen,
      editRoleDropdownOpen: false
    });
  },

  onInviteRoleSelect(e) {
    const idx = Number((e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.index) || 0);

    this.setData({
      inviteRoleIndex: idx,
      inviteRoleDropdownOpen: false
    });
  },

  onInviteExpireDaysInput(e) {
    const raw = String((e && e.detail && e.detail.value) || "").replace(/[^\d]/g, "");

    this.setData({ inviteExpireDays: raw });
  },

  toggleEditRoleDropdown() {
    if (!this.data.editCanEditRole) return;

    const roleOptions = this.data.roleOptions || [];
    if (!roleOptions.length) return;

    this.setData({
      editRoleDropdownOpen: !this.data.editRoleDropdownOpen,
      inviteRoleDropdownOpen: false
    });
  },

  onEditRoleSelect(e) {
    if (!this.data.editCanEditRole) return;

    const idx = Number((e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.index) || 0);

    this.setData({
      editRoleIndex: idx,
      editRoleDropdownOpen: false
    });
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

    if (!this.data.canManageAdmins || !roleOptions.length) {
      wx.showToast({
        title: i18n.toastPermissionDenied || "Permission denied",
        icon: "none"
      });
      return;
    }

    const target_role = roleOptions[this.data.inviteRoleIndex]?.value || "ADMIN";
    const managed_roles = (this.data.inviteManagedRoleOptions || [])
      .filter((x) => x.checked)
      .map((x) => x.key);

    if (!managed_roles.length) {
      wx.showToast({
        title: i18n.toastSelectAtLeastOneRole || "Select at least one role",
        icon: "none"
      });
      return;
    }

    const expires_days = normalizeDaysInput(this.data.inviteExpireDays);

    this.setData({
      generatingInvite: true,
      inviteExpireDays: String(expires_days)
    });

    try {
      const r = await callFunction({
        name: "adminInviteCreate",
        data: {
          target_role,
          managed_roles,
          expires_days
        }
      });

      const inviteCode = String((r && (r.invite_code || (r.invite && r.invite.invite_code))) || "");
      const invitePath = String((r && (r.path || (r.invite && r.invite.path))) || "");
      const inviteUrlLink = String(
        (r && (r.url_link || r.urlLink || (r.invite && (r.invite.url_link || r.invite.urlLink)))) || ""
      );

      if (!inviteCode || !invitePath) {
        throw new Error("Invalid invite response");
      }

      const inviteLink = inviteUrlLink || invitePath;

      this.setData({
        generatingInvite: false,
        inviteReady: true,
        inviteCode,
        invitePath,
        inviteUrlLink,
        inviteLink,
        inviteHistoryOpen: true
      });

      await this.reloadInvites();

      wx.showToast({
        title: i18n.toastInviteGenerated || "Invitation generated",
        icon: "success"
      });
    } catch (e) {
      console.error("[admin_manage] generateInvite failed:", e);

      this.setData({ generatingInvite: false });
      wx.showToast({
        title: e.message || i18n.toastGenerateFailed || "Generate failed",
        icon: "none"
      });
    }
  },

  copyInviteCode() {
    const i18n = this.data.i18n || {};
    const code = String(this.data.inviteCode || "").trim();

    if (!code) {
      wx.showToast({
        title: i18n.toastNoInviteCode || "No invite code",
        icon: "none"
      });
      return;
    }

    wx.setClipboardData({
      data: code,
      success: () => wx.showToast({ title: i18n.toastCopied || "Copied", icon: "success" })
    });
  },

  copyHistoryInviteCode(e) {
    const i18n = this.data.i18n || {};
    const code = String((e.currentTarget.dataset.code) || "").trim();

    if (!code) {
      wx.showToast({
        title: i18n.toastNoInviteCode || "No invite code",
        icon: "none"
      });
      return;
    }

    wx.setClipboardData({
      data: code,
      success: () => wx.showToast({ title: i18n.toastCopied || "Copied", icon: "success" })
    });
  },

  copyInviteLink() {
    const i18n = this.data.i18n || {};
    const link = String(this.data.inviteUrlLink || this.data.inviteLink || "").trim();

    if (!link) {
      wx.showToast({
        title: i18n.toastNoExternalLink || "No external link is available",
        icon: "none"
      });
      return;
    }

    wx.setClipboardData({
      data: link,
      success: () => wx.showToast({ title: i18n.toastCopied || "Copied", icon: "success" })
    });
  },

  copyHistoryInviteLink(e) {
    const i18n = this.data.i18n || {};
    const link = String((e.currentTarget.dataset.link) || "").trim();

    if (!link) {
      wx.showToast({
        title: i18n.toastNoExternalLink || "No external link is available",
        icon: "none"
      });
      return;
    }

    wx.setClipboardData({
      data: link,
      success: () => wx.showToast({ title: i18n.toastCopied || "Copied", icon: "success" })
    });
  },

  revokeInvite(e) {
    const i18n = this.data.i18n || {};
    const invite_code = String((e.currentTarget.dataset.code) || "").trim();

    if (!invite_code) return;

    wx.showModal({
      title: i18n.confirmTitle || "Confirm",
      content: i18n.confirmRevokeInvite || "Are you sure you want to revoke this invitation?",
      success: async (res) => {
        if (!res.confirm) return;

        try {
          await callFunction({
            name: "adminInviteRevoke",
            data: { invite_code }
          });

          wx.showToast({
            title: i18n.toastInviteRevoked || "Invitation revoked",
            icon: "success"
          });

          await this.reloadInvites();
        } catch (err) {
          wx.showToast({
            title: (err && err.message) || i18n.toastInviteActionFailed || "Invitation action failed",
            icon: "none"
          });
        }
      }
    });
  },

  openEdit(e) {
    const openid = String(e.currentTarget.dataset.openid || "").trim();
    const i18n = this.data.i18n || {};

    if (!openid) return;

    const admin = (this.data.admins || []).find(
      (x) => String(x.actionOpenid || x.openid || "") === openid
    );

    if (!admin) return;

    if (!admin.isSelf && !admin.canEdit) {
      wx.showToast({
        title: i18n.toastPermissionDenied || "Permission denied",
        icon: "none"
      });
      return;
    }

    const roleOptions = this.data.roleOptions || [];
    let idx = roleOptions.findIndex((x) => x.value === admin.role);

    if (idx < 0) {
      idx = 0;
    }

    const editCanEditRole = !!admin.canEditRole;

    this.setData({
      editOpen: true,
      editOpenid: openid,
      editAdminName: String(admin.adminName || ""),
      editCanEditRole,
      editRoleIndex: idx,
      editRoleDropdownOpen: false,
      managedRoleOptions: editCanEditRole
        ? this.buildEditManagedRoleOptions(null, admin.managed_roles)
        : []
    });
  },

  onEditAdminNameInput(e) {
    this.setData({
      editAdminName: String((e && e.detail && e.detail.value) || "").slice(0, 32)
    });
  },

  closeEdit() {
    this.setData({
      editOpen: false,
      editOpenid: "",
      editAdminName: "",
      editCanEditRole: false,
      editRoleDropdownOpen: false
    });
  },

  onManagedRolesChange(e) {
    if (!this.data.editCanEditRole) return;

    const val = (e && e.detail && e.detail.value) || [];
    const selected = new Set(val.map(String));

    const next = (this.data.managedRoleOptions || []).map((x) => {
      if (x.disabled) return x;

      return {
        ...x,
        checked: selected.has(x.key)
      };
    });

    this.setData({ managedRoleOptions: next });
  },

  async saveEdit() {
    const i18n = this.data.i18n || {};
    const openid = String(this.data.editOpenid || "").trim();

    if (!openid) {
      wx.showToast({
        title: i18n.toastMissingOpenid || "Missing openid",
        icon: "none"
      });
      return;
    }

    const adminName = String(this.data.editAdminName || "").trim();
    const editCanEditRole = !!this.data.editCanEditRole;

    try {
      if (!editCanEditRole) {
        await callFunction({
          name: "adminManageUpdate",
          data: {
            openid,
            adminName
          }
        });
      } else {
        const role = (this.data.roleOptions[this.data.editRoleIndex] || {}).value || "ADMIN";

        const editableSelected = (this.data.managedRoleOptions || [])
          .filter((x) => !x.disabled && x.checked)
          .map((x) => x.key);

        if (this.data.meRole === "SUPER_ADMIN" && !editableSelected.length) {
          wx.showToast({
            title: i18n.toastSelectAtLeastOne || "Select at least one managed role",
            icon: "none"
          });
          return;
        }

        await callFunction({
          name: "adminManageUpdate",
          data: {
            openid,
            role,
            managed_roles: editableSelected,
            adminName
          }
        });
      }

      wx.showToast({
        title: i18n.toastSaved || "Saved",
        icon: "success"
      });

      this.closeEdit();
      await this.reloadAdmins();
    } catch (e) {
      wx.showToast({
        title: (e && e.message) || i18n.toastSaveFailed || "Save failed",
        icon: "none"
      });
    }
  },

  deleteAdmin(e) {
    const i18n = this.data.i18n || {};
    const openid = String(e.currentTarget.dataset.openid || "").trim();

    if (!openid) return;

    const admin = (this.data.admins || []).find(
      (x) => String(x.actionOpenid || x.openid || "") === openid
    );
    const isSelf = !!(admin && admin.isSelf);
    const adminName = String((admin && admin.adminName) || "").trim() || "-";

    wx.showModal({
      title: i18n.confirmTitle || "Confirm",
      content: isSelf
        ? (i18n.confirmRemoveSelfPermission || "Remove your own admin permission?")
        : `${i18n.confirmRemovePermissionBodyPrefix || "Remove admin permission: "}${adminName}?`,
      confirmText: i18n.btnRemovePermission || i18n.btnDelete || "Remove",
      success: async (res) => {
        if (!res.confirm) return;

        try {
          const r = await callFunction({
            name: "adminManageDelete",
            data: { openid }
          });

          wx.showToast({
            title: i18n.toastPermissionRemoved || i18n.toastDeleted || "Removed",
            icon: "success"
          });

          if (isSelf || (r && r.selfRemoved)) {
            try {
              const freshAuth = await callFunction({
                name: "authLogin",
                data: {}
              });

              wx.setStorageSync("auth", freshAuth);
            } catch (_) {
              wx.removeStorageSync("auth");
            }

            setTimeout(() => {
              wx.reLaunch({ url: "/pages/user_home/user_home" });
            }, 350);
            return;
          }

          await this.reloadAdmins();
        } catch (err) {
          wx.showToast({
            title: (err && err.message) || i18n.toastRemovePermissionFailed || i18n.toastDeleteFailed || "Remove failed",
            icon: "none"
          });
        }
      }
    });
  }
});