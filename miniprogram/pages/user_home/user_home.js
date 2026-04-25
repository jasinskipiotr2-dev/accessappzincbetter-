// miniprogram/pages/user_home/user_home.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getLang } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const {
  getTempUrlByFileId,
  downloadToTempFile,
  openDocumentFile
} = require("../../utils/draft-upload");

const APP_VERSION = "v1.0.0";

function clearDraftByRole(role) {
  // onboarding flags
  wx.removeStorageSync(`OB_BASIC_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_BASIC_RECORD_ID_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_RECORD_ID_V1_${role}`);

  // drafts
  wx.removeStorageSync(`BF_DRAFT_V1_${role}`);
  wx.removeStorageSync(`SA_DRAFT_V1_${role}`);
}

function syncAuthToGlobal(auth) {
  try {
    const app = getApp();
    app.globalData = app.globalData || {};
    app.globalData.openid = auth && auth.openid;
    app.globalData.auth = auth || null;
  } catch (_) {}
}

function isAdminFromAuth(auth) {
  if (!auth) return false;
  if (auth.isAdmin === true || auth.is_admin === true) return true;

  const role = String(auth.role || "").toUpperCase();
  if (role === "ADMIN" || role === "SUPER_ADMIN" || role === "SENIOR_ADMIN") return true;

  const roles = Array.isArray(auth.roles) ? auth.roles : [];
  return roles.map((x) => String(x).toUpperCase()).includes("ADMIN");
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("user_home"),
    common: buildI18n("common"),
    privacyI18n: buildI18n("privacy_consent"),
    emergencyPhone: "",

    canSwitchAdmin: false,

    aboutOpen: false,
    aboutMode: "info", // info | invite
    aboutTapCount: 0,
    appVersion: APP_VERSION,

    inviteCode: "",
    inviteChecking: false
  },

  onShow() {
    const i18n = buildI18n("user_home");
    const auth = wx.getStorageSync("auth");

    this.setData({
      i18n,
      common: buildI18n("common"),
      privacyI18n: buildI18n("privacy_consent"),
      emergencyPhone: i18n.emergencyPhone || "",
      canSwitchAdmin: isAdminFromAuth(auth)
    });
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    const i18n = buildI18n("user_home");
    const auth = wx.getStorageSync("auth");

    this.setData({
      i18n,
      common: buildI18n("common"),
      privacyI18n: buildI18n("privacy_consent"),
      emergencyPhone: i18n.emergencyPhone || "",
      canSwitchAdmin: isAdminFromAuth(auth)
    });
  },

  onLogout() {
    ["logistics", "supplier", "visitor"].forEach(clearDraftByRole);
  },

  onAbout() {
    this.setData({
      aboutOpen: true,
      aboutMode: "info",
      aboutTapCount: 0,
      inviteCode: "",
      inviteChecking: false
    });
  },

  closeAbout() {
    if (this.data.inviteChecking) return;
    this.setData({
      aboutOpen: false,
      aboutMode: "info",
      aboutTapCount: 0,
      inviteCode: "",
      inviteChecking: false
    });
  },

  backToAbout() {
    if (this.data.inviteChecking) return;
    this.setData({
      aboutMode: "info",
      aboutTapCount: 0,
      inviteCode: ""
    });
  },

  onVersionTap() {
    const next = Number(this.data.aboutTapCount || 0) + 1;

    if (next >= 5) {
      this.setData({
        aboutMode: "invite",
        aboutTapCount: 0,
        inviteCode: ""
      });
      return;
    }

    this.setData({ aboutTapCount: next });
  },

  onInviteCodeInput(e) {
    this.setData({
      inviteCode: String((e && e.detail && e.detail.value) || "").trim().toUpperCase()
    });
  },

  async acceptInviteCode() {
    if (this.data.inviteChecking) return;

    const i18n = this.data.i18n || {};
    const invite_code = String(this.data.inviteCode || "").trim().toUpperCase();

    if (!invite_code) {
      wx.showToast({
        title: i18n.toastMissingInviteCode || "Please enter invite code",
        icon: "none"
      });
      return;
    }

    this.setData({ inviteChecking: true });

    try {
      const check = await callFunction({
        name: "inviteGetByCode",
        data: { invite_code }
      });

      if (!check || !check.found) {
        throw new Error(i18n.toastInviteInvalid || "Invalid or expired invite code");
      }

      await callFunction({
        name: "inviteRedeemCode",
        data: { invite_code, decision: "accept" }
      });

      const auth = await callFunction({ name: "authLogin", data: {} });
      wx.setStorageSync("auth", auth);
      syncAuthToGlobal(auth);

      wx.showToast({
        title: i18n.toastInviteAccepted || "Invite accepted",
        icon: "success"
      });

      wx.redirectTo({
        url: isAdminFromAuth(auth) ? "/pages/admin_home/admin_home" : "/pages/user_home/user_home"
      });
    } catch (e) {
      wx.showToast({
        title: (e && e.message) || i18n.toastInviteAcceptFailed || "Failed to accept invite",
        icon: "none"
      });
      this.setData({ inviteChecking: false });
    }
  },

  noop() {},

  callEmergency() {
    const phone = this.data.emergencyPhone || "";
    if (!phone) return;
    wx.makePhoneCall({ phoneNumber: phone });
  },

  async openPolicyDoc(docKey) {
    try {
      const lang = getLang() || "eng";
      const r = await callFunction({ name: "privacyConsentGetCurrent", data: { lang } });
      const docs = Array.isArray(r && r.docs) ? r.docs : [];
      const item = docs.find((x) => String((x && x.docKey) || "").trim() === String(docKey || "").trim());

      if (!item) {
        wx.showToast({ title: this.data.privacyI18n.noDocs, icon: "none" });
        return;
      }

      const fileId = String((item && item.fileId) || "").trim();
      const localPath = String((item && item.localPath) || "").trim();

      if (fileId) {
        const tempUrl = await getTempUrlByFileId(fileId);
        if (!tempUrl) throw new Error(this.data.privacyI18n.openFail);

        const tempPath = await downloadToTempFile(tempUrl);
        await openDocumentFile(tempPath, "pdf");
        return;
      }

      if (localPath) {
        await openDocumentFile(localPath, "pdf");
        return;
      }

      wx.showToast({ title: this.data.privacyI18n.noAttachment, icon: "none" });
    } catch (e) {
      wx.showToast({ title: e.message || this.data.privacyI18n.openFail, icon: "none" });
    }
  },

  openTermsDoc() {
    this.openPolicyDoc("terms");
  },

  openPrivacyDoc() {
    this.openPolicyDoc("privacy");
  },

  goLogistics() {
    wx.navigateTo({ url: "/pages/events/events?role=logistics" });
  },

  goSupplier() {
    wx.navigateTo({ url: "/pages/events/events?role=supplier" });
  },

  goVisitor() {
    wx.navigateTo({ url: "/pages/events/events?role=visitor" });
  }
});