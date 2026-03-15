// miniprogram/pages/safety_agreement/safety_agreement.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

/* =========================
 * Keys (match onboarding.js)
 * ========================= */
function draftKey(role, eventId) { return eventId ? `SA_DRAFT_EVT_V1_${eventId}` : `SA_DRAFT_V1_${role}`; }
function doneKey(role, eventId) { return eventId ? `OB_SAFETY_DONE_EVT_V1_${eventId}` : `OB_SAFETY_DONE_V1_${role}`; }
function recordIdKey(role, eventId) { return eventId ? `OB_SAFETY_RECORD_ID_EVT_V1_${eventId}` : `OB_SAFETY_RECORD_ID_V1_${role}`; }
function dirtyKey(eventId) { return `SA_DIRTY_EVT_V1_${eventId}`; }

function getLang() {
  const v = String(wx.getStorageSync("lang") || "").trim();

  // ✅ try to read content language options from i18n module (same source as fake handler)
  let codes = [];
  try {
    const i18n = require("../../i18n/index");
    const opts = (i18n && i18n.getContentLangOptions && i18n.getContentLangOptions()) || [];
    codes = opts.map((x) => String(x.code || "").trim()).filter(Boolean);
  } catch (_) {
    codes = [];
  }

  // ✅ fallback if i18n doesn't provide options
  if (!codes.length) codes = ["eng"];

  const fallback = (codes.includes("eng") ? "eng" : (codes[0] || "eng"));
  if (codes.includes(v)) return v;
  return fallback;
}

function readJsonStorage(key) {
  const raw = wx.getStorageSync(key);
  if (!raw) return null;
  try { return (typeof raw === "string") ? JSON.parse(raw) : raw; } catch (_) { return null; }
}

async function persistSignatureFile(tempPath, role, eventId) {
  const p = String(tempPath || "").trim();
  if (!p) return "";
  if (p.indexOf(wx.env.USER_DATA_PATH) === 0) return p;

  const fs = wx.getFileSystemManager();
  const dir = `${wx.env.USER_DATA_PATH}/user/safety_signatures/${role}`;
  const dst = `${dir}/${eventId || "NEW"}.png`;

  try {
    await new Promise((resolve) => {
      fs.mkdir({ dirPath: dir, recursive: true, complete: () => resolve() });
    });
  } catch (_) {}

  try {
    const savedPath = await new Promise((resolve, reject) => {
      fs.saveFile({
        tempFilePath: p,
        filePath: dst,
        success: (res) => resolve(res.savedFilePath || dst),
        fail: reject
      });
    });
    return String(savedPath || dst);
  } catch (_) {
    return p;
  }
}

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    eventId: "",
    readonly: false,

    i18n: buildI18n("safetyAgreement"),

    // ===== NEW: docs =====
    docs: [],
    bundleHash: "",
    readMap: {},
    hasRead: false,
    hasDocs: false,

    // agree + signature
    agreeChecked: false,
    signaturePath: "",
    signatureFileId: "",

    // sign pad
    signPadOpen: false,

    // drawing
    _ctx: null,
    _drawing: false,
    _lastX: 0,
    _lastY: 0,

    _submitting: false
  },

  async onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();

    const lockFlag = String(options.lock || "").trim(); // "1"/"0"
    const readonly = (lockFlag === "1");

    this.setData({
      role,
      eventId,
      readonly,
      i18n: buildI18n("safetyAgreement")
    });

    await this.restoreDraft();
    await this.loadRules();
  },

  onShow() {
    this.setData({ i18n: buildI18n("safetyAgreement") });
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("safetyAgreement") });
    this.loadRules();
  },

  /* ================= Docs Load ================= */

  async loadRules() {
    try {
      const raw = await callFunction({
        name: "safetyGetContent",
        data: { role: this.data.role, lang: getLang() }
      });

      const res = (raw && raw.result) ? raw.result : raw;

      const docs = (Array.isArray(res && res.docs) ? res.docs : []).map((d) => {
        const title = String((d && (d.title || d.fileName || d.docId)) || "");
        let titleClass = "sa-doc-title";
      
        if (title.length >= 28) titleClass = "sa-doc-title sa-doc-title-sm";
        else if (title.length >= 18) titleClass = "sa-doc-title sa-doc-title-md";
      
        return { ...d, _titleText: title, _titleClass: titleClass };
      });
      const bundleHash = String((res && res.bundleHash) || "");
      const hasDocs = docs.length > 0;

      const oldReadMap = this.data.readMap || {};
      const nextMap = {};
      docs.forEach((d) => { nextMap[d.docId] = !!oldReadMap[d.docId]; });

      const hasRead = hasDocs ? docs.every((d) => !!nextMap[d.docId]) : true;
      const agreeChecked = hasDocs ? !!this.data.agreeChecked : true;

      this.setData({
        docs,
        bundleHash,
        readMap: nextMap,
        hasDocs,
        hasRead,
        agreeChecked
      }, () => this.saveDraft());

      try {
        console.log("[SA] raw=", raw);
        console.log("[SA] parsed=", res);
        console.log("[SA] lang=", getLang(), "docs=", (docs || []).map(d => ({
          docId: d.docId,
          versionId: d.versionId,
          fileId: d.fileId,
          localPath: d.localPath,
          localKey: d.localKey,
          fileHash: d.fileHash
        })));
      } catch (_) {}
    } catch (e) {
      try { console.error("[SA] safetyGetContent failed:", e); } catch (_) {}

      this.setData({
        docs: [],
        bundleHash: "",
        readMap: {},
        hasDocs: false,
        hasRead: true,
        agreeChecked: true
      }, () => this.saveDraft());
    }
  },

  recomputeHasRead() {
    const docs = this.data.docs || [];
    const readMap = this.data.readMap || {};
    const hasDocs = docs.length > 0;
    const hasRead = hasDocs ? docs.every((d) => !!readMap[d.docId]) : true;

    this.setData({
      hasDocs,
      hasRead,
      agreeChecked: hasDocs ? this.data.agreeChecked : true
    }, () => this.saveDraft());
  },

  async openDoc(e) {
    const docId = String(e.currentTarget.dataset.docid || "").trim();
    if (!docId) return;

    const doc = (this.data.docs || []).find((x) => x && x.docId === docId);
    if (!doc) return;

    const i18n = this.data.i18n || {};

    try {
      const app = getApp();
      const useFake = !!(app && app.globalData && app.globalData.useFakeCloud);

      if (useFake) {
        const p = String(doc.localPath || "").trim();
        if (!p) {
          wx.showToast({ title: i18n.noPdfTip || "PDF not available.", icon: "none" });
          return;
        }
        await new Promise((resolve, reject) => {
          wx.openDocument({
            filePath: p,
            showMenu: true,
            success: resolve,
            fail: reject
          });
        });
      } else {
        const fileId = String(doc.fileId || "").trim();
        if (!fileId) {
          wx.showToast({ title: i18n.noPdfTip || "PDF not available.", icon: "none" });
          return;
        }
        await this.openPdfByFileId(fileId);
      }

      const readMap = { ...(this.data.readMap || {}) };
      readMap[docId] = true;
      this.setData({ readMap });
      this.recomputeHasRead();
      this.saveDraft();
    } catch (err) {
      const msg = (err && (err.errMsg || err.message)) || "";
      if (msg.includes("cancel")) return;
      wx.showToast({ title: i18n.openFail || "Failed to open.", icon: "none" });
    }
  },

  async openPdfByFileId(fileId) {
    const fid = String(fileId || "").trim();
    if (!fid) throw new Error("Missing fileId");

    const r = await wx.cloud.getTempFileURL({ fileList: [fid] });
    const list = (r && r.fileList) || [];
    const url = String((list[0] && (list[0].tempFileURL || list[0].tempFileUrl)) || "");
    if (!url) throw new Error("No temp url");

    const dl = await new Promise((resolve, reject) => {
      wx.downloadFile({ url, success: resolve, fail: reject });
    });

    const tempPath = String((dl && dl.tempFilePath) || "");
    if (!tempPath) throw new Error("Download failed");

    await new Promise((resolve, reject) => {
      wx.openDocument({
        filePath: tempPath,
        fileType: "pdf",
        showMenu: true,
        success: resolve,
        fail: reject
      });
    });
  },

  /* ================= Agree ================= */

  onAgreeChange(e) {
    if (this.data.readonly) return;
    if (!this.data.hasDocs) return;

    const arr = (e && e.detail && e.detail.value) || [];
    const checked = Array.isArray(arr) && arr.includes("agree");
    this.setData({ agreeChecked: checked }, () => this.saveDraft());
  },

  /* ================= Draft ================= */

  async restoreDraft() {
    const d = readJsonStorage(draftKey(this.data.role, this.data.eventId));
    if (!d) return;

    const signaturePath = String(d.signaturePath || "").trim();
    const signatureFileId = String(d.signatureFileId || "").trim();

    const docs = Array.isArray(d.docs) ? d.docs : [];
    const readMap = d.readMap || {};
    const bundleHash = String(d.bundleHash || "").trim();

    const hasDocs = docs.length > 0;
    const hasRead = hasDocs ? docs.every((x) => x && x.docId && readMap[x.docId]) : true;
    const agreeChecked = hasDocs ? !!d.agreeChecked : true;

    this.setData({
      docs,
      readMap,
      bundleHash,
      hasDocs,
      hasRead,
      agreeChecked,
      signaturePath,
      signatureFileId
    });
  },

  saveDraft() {
    const hasDocs = !!this.data.hasDocs;

    const d = {
      docs: this.data.docs || [],
      readMap: this.data.readMap || {},
      bundleHash: this.data.bundleHash || "",
      hasRead: hasDocs ? !!this.data.hasRead : true,

      agreeChecked: hasDocs ? !!this.data.agreeChecked : true,

      signaturePath: this.data.signaturePath || "",
      signatureFileId: this.data.signatureFileId || ""
    };
    wx.setStorageSync(draftKey(this.data.role, this.data.eventId), JSON.stringify(d));
  },

  onUnload() {
    if (!this.data._submitting) this.saveDraft();
  },

  /* ================= Signature ================= */

  openSignPad() {
    const i18n = this.data.i18n || {};
    if (this.data.readonly) {
      wx.showToast({ title: i18n.readonlyHint || "Read-only during review", icon: "none" });
      return;
    }
    this.setData({ signPadOpen: true });
    wx.nextTick(() => this.initCanvas());
  },

  closeSignPad() { this.setData({ signPadOpen: false }); },

  noop() {},

  initCanvas() {
    const ctx = wx.createCanvasContext("signCanvas", this);
    ctx.setStrokeStyle("#111");
    ctx.setLineWidth(4);
    ctx.setLineCap("round");
    ctx.setLineJoin("round");
    ctx.setFillStyle("#fff");
    ctx.fillRect(0, 0, 9999, 9999);
    ctx.draw();
    this.setData({ _ctx: ctx });
  },

  onTouchStart(e) {
    if (this.data.readonly) return;
    const t = e.touches && e.touches[0];
    if (!t) return;
    this.setData({ _drawing: true, _lastX: t.x, _lastY: t.y });
  },

  onTouchMove(e) {
    if (this.data.readonly) return;
    if (!this.data._drawing) return;
    const t = e.touches && e.touches[0];
    if (!t) return;

    const ctx = this.data._ctx;
    if (!ctx) return;

    ctx.beginPath();
    ctx.moveTo(this.data._lastX, this.data._lastY);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.draw(true);

    this.setData({ _lastX: t.x, _lastY: t.y });
  },

  onTouchEnd() { this.setData({ _drawing: false }); },

  padClear() { if (!this.data.readonly) this.initCanvas(); },

  padSave() {
    if (this.data.readonly) return;

    const i18n = this.data.i18n || {};

    wx.canvasToTempFilePath(
      {
        canvasId: "signCanvas",
        success: async (res) => {
          const persisted = await persistSignatureFile(
            res.tempFilePath,
            this.data.role,
            this.data.eventId
          );

          this.setData({
            signaturePath: persisted,
            signatureFileId: "",
            signPadOpen: false
          });

          this.saveDraft();
          wx.showToast({ title: i18n.signSaved || "Saved", icon: "success" });
        },
        fail: () => {
          wx.showToast({ title: i18n.signSaveFail || "Save failed", icon: "none" });
        }
      },
      this
    );
  },

  clearSignature() {
    if (this.data.readonly) return;

    this.setData({ signaturePath: "", signatureFileId: "" });
    this.saveDraft();
  },

  /* ================= Submit ================= */

  async submit() {
    const i18n = this.data.i18n || {};
    if (this.data._submitting) return;

    if (this.data.readonly) {
      wx.showToast({ title: i18n.readonlyHint || "Read-only during review", icon: "none" });
      return;
    }

    const hasDocs = !!this.data.hasDocs;

    if (hasDocs && !this.data.hasRead) {
      wx.showToast({ title: i18n.errNeedRead || "Please read all documents", icon: "none" });
      return;
    }
    if (hasDocs && !this.data.agreeChecked) {
      wx.showToast({ title: i18n.errNeedAgree || "Please agree", icon: "none" });
      return;
    }

    if (!this.data.signaturePath && !this.data.signatureFileId) {
      wx.showToast({ title: i18n.errNeedSign || "Signature required", icon: "none" });
      return;
    }

    if (hasDocs && !this.data.bundleHash) {
      wx.showToast({ title: i18n.noDocsTip || "No safety documents have been published yet.", icon: "none" });
      return;
    }

    this.setData({ _submitting: true });

    try {
      if (this.data.signaturePath) {
        const persisted = await persistSignatureFile(
          this.data.signaturePath,
          this.data.role,
          this.data.eventId
        );
        this.setData({ signaturePath: persisted });
      }

      const lang = getLang();
      const docsSnapshot = (this.data.docs || []).map((d) => ({
        docId: d.docId,
        versionId: d.versionId,
        fileHash: d.fileHash || "",
        lang
      }));

      this.saveDraft();

      wx.setStorageSync(doneKey(this.data.role, this.data.eventId), true);
      wx.removeStorageSync(recordIdKey(this.data.role, this.data.eventId));

      if (this.data.eventId) wx.setStorageSync(dirtyKey(this.data.eventId), true);

      wx.showToast({ title: i18n.savedOk || i18n.submitted || "Saved", icon: "success" });
      setTimeout(() => wx.navigateBack({ delta: 1 }), 250);
    } catch (e) {
      wx.showToast({ title: (e && e.message) || (i18n.errSubmitFail || "Save failed"), icon: "none" });
      this.setData({ _submitting: false });
    }
  }
});