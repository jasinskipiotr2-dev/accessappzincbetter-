// miniprogram/pages/user_home/user_home.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getLang } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const {
  getTempUrlByFileId,
  downloadToTempFile,
  openDocumentFile
} = require("../../utils/draft-upload");

function clearDraftByRole(role) {
  wx.removeStorageSync(`OB_BASIC_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_BASIC_RECORD_ID_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_RECORD_ID_V1_${role}`);
  wx.removeStorageSync(`BF_DRAFT_V1_${role}`);
  wx.removeStorageSync(`SA_DRAFT_V1_${role}`);
}

function isAdminFromAuth(auth) {
  if (!auth) return false;
  if (auth.isAdmin === true || auth.is_admin === true) return true;

  const role = String(auth.role || "").toUpperCase();

  if (role === "ADMIN" || role === "SUPER_ADMIN" || role === "SENIOR_ADMIN") {
    return true;
  }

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
    appVersion: APP_VERSION
  },

  onShow() {
    const i18n = buildI18n("user_home");
    const auth = wx.getStorageSync("auth");

    this.setData({
      i18n,
      common: buildI18n("common"),
      privacyI18n: buildI18n("privacy_consent"),
      emergencyPhone: i18n.emergencyPhone || "",
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");

    if (topbar && topbar.onPageScroll) {
      topbar.onPageScroll(e.scrollTop);
    }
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
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });
  },

  onLogout() {
    ["logistics", "supplier", "visitor"].forEach(clearDraftByRole);
  },

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  callEmergency() {
    const phone = this.data.emergencyPhone || "";

    if (!phone) return;

    wx.makePhoneCall({ phoneNumber: phone });
  },

  async openPolicyDoc(docKey) {
    try {
      const lang = getLang() || "eng";
      const r = await callFunction({
        name: "privacyConsentGetCurrent",
        data: { lang }
      });
      const docs = Array.isArray(r && r.docs) ? r.docs : [];
      const item = docs.find(
        (x) => String((x && x.docKey) || "").trim() === String(docKey || "").trim()
      );

      if (!item) {
        wx.showToast({
          title: this.data.privacyI18n.noDocs || "No document",
          icon: "none"
        });
        return;
      }

      const tempUrl = String((item && item.tempUrl) || "").trim();
      const fileId = String((item && item.fileId) || "").trim();
      const localPath = String((item && item.localPath) || "").trim();

      if (tempUrl) {
        const tempPath = await downloadToTempFile(tempUrl);

        await openDocumentFile(tempPath, "pdf");
        return;
      }

      if (fileId) {
        const url = await getTempUrlByFileId(fileId);
        const tempPath = await downloadToTempFile(url);

        await openDocumentFile(tempPath, "pdf");
        return;
      }

      if (localPath) {
        await openDocumentFile(localPath, "pdf");
        return;
      }

      wx.showToast({
        title: this.data.privacyI18n.noAttachment || "No attachment",
        icon: "none"
      });
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.privacyI18n.openFail || "Open failed",
        icon: "none"
      });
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