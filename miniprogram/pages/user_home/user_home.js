// miniprogram/pages/user_home/user_home.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getLang } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const {
  getTempUrlByFileId,
  downloadToTempFile,
  openDocumentFile
} = require("../../utils/draft-upload");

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

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("user_home"),
    common: buildI18n("common"),
    privacyI18n: buildI18n("privacy_consent"),
    emergencyPhone: ""
  },

  onShow() {
    const i18n = buildI18n("user_home");
    this.setData({
      i18n,
      common: buildI18n("common"),
      privacyI18n: buildI18n("privacy_consent"),
      emergencyPhone: i18n.emergencyPhone || ""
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
    this.setData({
      i18n,
      common: buildI18n("common"),
      privacyI18n: buildI18n("privacy_consent"),
      emergencyPhone: i18n.emergencyPhone || ""
    });
  },

  onLogout() {
    ["logistics", "supplier", "visitor"].forEach(clearDraftByRole);
  },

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