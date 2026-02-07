// miniprogram/pages/admin_invite_accept/admin_invite_accept.js
import { callFunction } from "../../cloud/index";

function decodeScene(scene) {
  // scene is URL-encoded; we expect something like "ic=XXXX"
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

Page({
  data: {
    status: "loading", // loading | ready | invalid
    acting: false,
    invite_code: "",
    invite: null
  },

  async onLoad(options) {
    // Ensure logged-in (fake or real)
    const auth = wx.getStorageSync("auth");
    if (!auth) {
      wx.redirectTo({ url: "/pages/login/login" });
      return;
    }

    // read invite code from query
    let ic = String((options && options.ic) || "").trim();

    // read from scene (qr)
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

  async onShow() {
    // Do nothing; we load on onLoad
  },

  async loadInvite(invite_code) {
    try {
      const r = await callFunction({ name: "inviteGetByCode", data: { invite_code } });
      if (!r || !r.found) {
        this.setData({ status: "invalid", invite: null });
        return;
      }

      const inv = r.invite || {};
      const roles = Array.isArray(inv.managed_roles) ? inv.managed_roles : [];
      inv.managed_roles_text = roles.length ? roles.join(", ") : "-";

      this.setData({ status: "ready", invite: inv });
    } catch (e) {
      wx.showToast({ title: e.message || "Load failed", icon: "none" });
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

    const invite_code = String(this.data.invite_code || "").trim();
    if (!invite_code) return;

    this.setData({ acting: true });

    try {
      await callFunction({ name: "inviteRedeemCode", data: { invite_code, decision } });

      // refresh auth (user became admin if accepted)
      const auth = await callFunction({ name: "authLogin", data: {} });
      wx.setStorageSync("auth", auth);

      if (decision === "accept") {
        wx.showToast({ title: "Accepted", icon: "success" });
        wx.redirectTo({ url: "/pages/admin_home/admin_home" });
      } else {
        wx.showToast({ title: "Rejected", icon: "success" });
        wx.redirectTo({ url: "/pages/user_home/user_home" });
      }
    } catch (err) {
      wx.showToast({ title: err.message || "Failed", icon: "none" });
      this.setData({ acting: false });
    }
  },

  goHome() {
    wx.redirectTo({ url: "/pages/user_home/user_home" });
  },

  onLogout() {}
});
