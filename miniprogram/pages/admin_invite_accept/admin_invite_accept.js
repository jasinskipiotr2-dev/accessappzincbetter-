// miniprogram/pages/admin_invite_accept/admin_invite_accept.js
const { callFunction } = require("../../cloud/index");
const { buildI18n } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

function decodeScene(scene) {
  try {
    const s = decodeURIComponent(String(scene || ""));
    const parts = s.split("&").map((x) => x.split("="));
    const obj = {};
    parts.forEach(([k, v]) => {
      if (!k) return;
      obj[String(k)] = v == null ? "" : String(v);
    });
    return obj;
  } catch (_) {
    return {};
  }
}

function syncAuthToGlobal(auth) {
  try {
    const app = getApp();
    app.globalData = app.globalData || {};
    app.globalData.openid = auth && auth.openid;
    app.globalData.auth = auth || null;
  } catch (_) {}
}

function roleKeyToLabel(k, i18n) {
  const key = String(k || "").trim();
  if (key === "logistics") return i18n.roleLogistics || "Logistics";
  if (key === "supplier") return i18n.roleSupplier || "Supplier";
  if (key === "visitor") return i18n.roleVisitor || "Visitor";
  return key;
}

function formatManagedRolesText(inv, i18n) {
  const roles = Array.isArray(inv && inv.managed_roles) ? inv.managed_roles : [];
  if (!roles.length) return "-";
  return roles.map((k) => roleKeyToLabel(k, i18n)).join(", ");
}

function isAdminFromAuth(auth) {
  if (!auth) return false;

  if (auth.isAdmin === true) return true;
  if (auth.is_admin === true) return true;

  const role = String(auth.role || "").toUpperCase();
  if (role === "ADMIN" || role === "SUPER_ADMIN" || role === "SENIOR_ADMIN") return true;

  const roles = Array.isArray(auth.roles) ? auth.roles : [];
  if (roles.map((x) => String(x).toUpperCase()).includes("ADMIN")) return true;

  return false;
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_invite_accept"),
    status: "loading",
    acting: false,
    invite_code: "",
    invite: null
  },

  async onLoad(options) {
    const auth = wx.getStorageSync("auth");
    if (!auth) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }

    let ic = String((options && options.ic) || "").trim();

    if (!ic && options && options.scene) {
      const q = decodeScene(options.scene);
      ic = String(q.ic || "").trim();
    }

    if (!ic) {
      this.setData({ status: "invalid" });
      return;
    }

    this.setData({ invite_code: ic, status: "loading" });
    await this.loadInvite(ic);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    setTimeout(() => {
      this.refreshI18n();
    }, 0);
  },

  onLogout() {},

  refreshI18n() {
    const i18n = buildI18n("admin_invite_accept");

    let invite = this.data.invite;
    if (invite) {
      invite = { ...invite, managed_roles_text: formatManagedRolesText(invite, i18n) };
    }

    this.setData({ i18n, invite });
  },

  async loadInvite(invite_code) {
    const i18n = this.data.i18n || {};
    try {
      const r = await callFunction({ name: "inviteGetByCode", data: { invite_code } });
      if (!r || !r.found) {
        this.setData({ status: "invalid", invite: null });
        return;
      }

      const inv = r.invite || {};
      inv.managed_roles_text = formatManagedRolesText(inv, i18n);

      this.setData({ status: "ready", invite: inv });
    } catch (e) {
      wx.showToast({
        title: e.message || i18n.toastLoadFailed || "Load failed",
        icon: "none"
      });
      this.setData({ status: "invalid", invite: null });
    }
  },

  async accept() {
    await this.act("accept");
  },

  async reject() {
    await this.act("reject");
  },

  async act(decision) {
    if (this.data.acting) return;
  
    const i18n = this.data.i18n || {};
    const invite_code = String(this.data.invite_code || "").trim();
    if (!invite_code) return;
  
    this.setData({ acting: true });
  
    try {
      const r = await callFunction({
        name: "inviteRedeemCode",
        data: { invite_code, decision }
      });
  
      if (r && r.ok === false && r.code === "ALREADY_ADMIN") {
        wx.showToast({
          title: i18n.toastAlreadyAdmin || "Already an admin",
          icon: "none"
        });
  
        setTimeout(() => {
          wx.reLaunch({ url: "/pages/admin_home/admin_home" });
        }, 600);
  
        return;
      }
  
      const auth = await callFunction({ name: "authLogin", data: {} });
      wx.setStorageSync("auth", auth);
      syncAuthToGlobal(auth);
  
      if (decision === "accept") {
        wx.showToast({ title: i18n.toastAccepted || "Accepted", icon: "success" });
      } else {
        wx.showToast({ title: i18n.toastRejected || "Rejected", icon: "success" });
      }
  
      const isAdmin = isAdminFromAuth(auth);
      wx.reLaunch({
        url: isAdmin ? "/pages/admin_home/admin_home" : "/pages/user_home/user_home"
      });
    } catch (err) {
      wx.showToast({
        title: err.message || i18n.toastFailed || "Action failed",
        icon: "none"
      });
      this.setData({ acting: false });
    }
  },

  async reLoginAndGoHome() {
    const i18n = this.data.i18n || {};
    try {
      const auth = await callFunction({ name: "authLogin", data: {} });
      wx.setStorageSync("auth", auth);
      syncAuthToGlobal(auth);

      const isAdmin = isAdminFromAuth(auth);
      wx.reLaunch({
        url: isAdmin ? "/pages/admin_home/admin_home" : "/pages/user_home/user_home"
      });
    } catch (e) {
      wx.showToast({
        title: e.message || i18n.toastFailed || "Action failed",
        icon: "none"
      });
      wx.redirectTo({ url: "/pages/login/login" });
    }
  },

  goHome() {
    this.reLoginAndGoHome();
  }
});