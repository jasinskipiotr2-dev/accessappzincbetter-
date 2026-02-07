import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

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
  if (key === "logistics") return i18n.roleLogistics || "logistics";
  if (key === "supplier") return i18n.roleSupplier || "supplier";
  if (key === "visitor") return i18n.roleVisitor || "visitor";
  return key;
}

function formatManagedRolesText(inv, i18n) {
  const roles = Array.isArray(inv && inv.managed_roles) ? inv.managed_roles : [];
  if (!roles.length) return "-";
  return roles.map((k) => roleKeyToLabel(k, i18n)).join(", ");
}

Page({
  data: {
    i18n: buildI18n("admin_invite_accept"),
    status: "loading", // loading | ready | invalid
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

  // ✅ triggered by top-bar
  onLangChange() {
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
      wx.showToast({ title: e.message || i18n.toastLoadFailed || "Load failed", icon: "none" });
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
      await callFunction({ name: "inviteRedeemCode", data: { invite_code, decision } });

      const auth = await callFunction({ name: "authLogin", data: {} });
      wx.setStorageSync("auth", auth);
      syncAuthToGlobal(auth);

      if (decision === "accept") {
        wx.showToast({ title: i18n.toastAccepted || "Accepted", icon: "success" });
        wx.reLaunch({ url: "/pages/admin_home/admin_home" });
        return;
      }

      wx.showToast({ title: i18n.toastRejected || "Rejected", icon: "success" });
      wx.reLaunch({ url: "/pages/user_home/user_home" });
    } catch (err) {
      wx.showToast({ title: err.message || i18n.toastFailed || "Failed", icon: "none" });
      this.setData({ acting: false });
    }
  },

  goHome() {
    wx.reLaunch({ url: "/pages/user_home/user_home" });
  },

  onLogout() {}
});
