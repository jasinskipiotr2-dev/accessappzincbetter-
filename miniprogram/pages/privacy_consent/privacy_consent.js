// miniprogram/pages/privacy_consent/privacy_consent.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getLang } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const { safeArr } = require("../../utils/user-page-common");
const {
  getTempUrlByFileId,
  downloadToTempFile,
  openDocumentFile
} = require("../../utils/draft-upload");

function buildReadStateMap(docs, prevMap) {
  const next = {};

  safeArr(docs).forEach((doc) => {
    const key = String((doc && doc.docKey) || "").trim();

    if (!key) return;

    next[key] = !!(prevMap && prevMap[key]);
  });

  return next;
}

function computeHasRead(docs, readMap) {
  const requiredKeys = safeArr(docs)
    .map((x) => String((x && x.docKey) || "").trim())
    .filter(Boolean);

  if (requiredKeys.length === 0) return false;

  return requiredKeys.every((k) => !!readMap[k]);
}

function buildDocTitleClass(title) {
  const text = String(title || "");

  if (text.length >= 28) return "pc-doc-title pc-doc-title-sm";
  if (text.length >= 18) return "pc-doc-title pc-doc-title-md";

  return "pc-doc-title";
}

function decorateDocs(docs, i18n) {
  return safeArr(docs).map((x) => {
    const title = String(
      x && (
        x.title ||
        (x.docKey === "terms" ? i18n.termsLabel : i18n.privacyLabel) ||
        x.fileName ||
        x.docKey
      ) || ""
    );

    return {
      ...x,
      _titleText: title,
      _titleClass: buildDocTitleClass(title)
    };
  });
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("privacy_consent"),
    common: buildI18n("common"),

    mode: "consent",
    loading: false,
    saving: false,

    docs: [],
    readMap: {},
    hasRead: false,
    hasDocs: false,
    agreeChecked: false,

    termsVersionId: "",
    privacyVersionId: "",
    acceptedAt: 0
  },

  onLoad(query) {
    const mode = String((query && query.mode) || "consent");

    this.setData({
      mode: mode === "view" ? "view" : "consent"
    });
  },

  async onShow() {
    this.setData({
      i18n: buildI18n("privacy_consent"),
      common: buildI18n("common")
    });

    await this.load();
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.setData({
      i18n: buildI18n("privacy_consent"),
      common: buildI18n("common")
    });

    this.load();
  },

  async load() {
    this.setData({ loading: true });

    try {
      const lang = getLang() || "eng";
      const [current, status] = await Promise.all([
        callFunction({
          name: "privacyConsentGetCurrent",
          data: { lang }
        }),
        callFunction({
          name: "privacyConsentStatusGet",
          data: {}
        })
      ]);

      const docs = decorateDocs(
        current && current.docs ? current.docs : [],
        this.data.i18n || {}
      );
      const readMap = buildReadStateMap(docs, this.data.readMap);
      const hasDocs = docs.length > 0;
      const hasRead = hasDocs ? computeHasRead(docs, readMap) : false;

      this.setData({
        docs,
        readMap,
        hasDocs,
        hasRead,
        agreeChecked: hasDocs ? !!this.data.agreeChecked : false,
        termsVersionId: String((current && current.termsVersionId) || ""),
        privacyVersionId: String((current && current.privacyVersionId) || ""),
        acceptedAt: Number((status && status.acceptedAt) || 0)
      });
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.i18n.loadFail || "Load failed",
        icon: "none"
      });

      this.setData({
        docs: [],
        readMap: {},
        hasDocs: false,
        hasRead: false,
        agreeChecked: false,
        termsVersionId: "",
        privacyVersionId: "",
        acceptedAt: 0
      });
    } finally {
      this.setData({ loading: false });
    }
  },

  recomputeHasRead() {
    const docs = safeArr(this.data.docs);
    const readMap = this.data.readMap || {};
    const hasDocs = docs.length > 0;
    const hasRead = hasDocs ? computeHasRead(docs, readMap) : false;

    this.setData({
      hasDocs,
      hasRead,
      agreeChecked: hasDocs ? this.data.agreeChecked : false
    });
  },

  async openPdf(e) {
    const item = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.item) || {};
    const docKey = String((item && item.docKey) || "").trim();

    try {
      const tempUrl = String((item && item.tempUrl) || "").trim();
      const fileId = String((item && item.fileId) || "").trim();
      const localPath = String((item && item.localPath) || "").trim();

      if (tempUrl) {
        const tempPath = await downloadToTempFile(tempUrl);

        await openDocumentFile(tempPath, "pdf");
      } else if (fileId) {
        const url = await getTempUrlByFileId(fileId);
        const tempPath = await downloadToTempFile(url);

        await openDocumentFile(tempPath, "pdf");
      } else if (localPath) {
        await openDocumentFile(localPath, "pdf");
      } else {
        wx.showToast({
          title: this.data.i18n.noAttachment || "No attachment",
          icon: "none"
        });
        return;
      }

      if (this.data.mode === "consent" && docKey) {
        const readMap = {
          ...this.data.readMap,
          [docKey]: true
        };

        this.setData({ readMap });
        this.recomputeHasRead();
      }
    } catch (e2) {
      wx.showToast({
        title: e2.message || this.data.i18n.openFail || "Open failed",
        icon: "none"
      });
    }
  },

  onAgreeChange(e) {
    if (this.data.mode !== "consent") return;
    if (!this.data.hasDocs) return;

    const arr = (e && e.detail && e.detail.value) || [];
    const checked = Array.isArray(arr) && arr.includes("agree");

    this.setData({ agreeChecked: checked });
  },

  async submitConsent() {
    if (this.data.mode !== "consent") return;

    if (!this.data.hasRead) {
      wx.showToast({
        title: this.data.i18n.mustReadBoth || "Please read all documents",
        icon: "none"
      });
      return;
    }

    if (!this.data.agreeChecked) {
      wx.showToast({
        title: this.data.i18n.mustAgree || "Please agree before continuing",
        icon: "none"
      });
      return;
    }

    this.setData({ saving: true });

    wx.showLoading({
      title: this.data.i18n.submitting || "Submitting..."
    });

    try {
      const lang = getLang() || "eng";

      await callFunction({
        name: "privacyConsentSubmit",
        data: {
          lang,
          termsVersionId: this.data.termsVersionId,
          privacyVersionId: this.data.privacyVersionId,
          agree: true
        }
      });

      wx.hideLoading();

      wx.showToast({
        title: this.data.i18n.submitted || "Submitted",
        icon: "success"
      });

      const auth = wx.getStorageSync("auth") || {};
      const nextUrl = auth && auth.isAdmin
        ? "/pages/admin_home/admin_home"
        : "/pages/user_home/user_home";

      setTimeout(() => {
        wx.redirectTo({ url: nextUrl });
      }, 250);
    } catch (e) {
      wx.hideLoading();

      wx.showToast({
        title: e.message || this.data.i18n.submitFail || "Submit failed",
        icon: "none"
      });
    } finally {
      this.setData({ saving: false });
    }
  }
});