// miniprogram/pages/safety_agreement/safety_agreement.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getLang } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const {
  readJsonStorage,
  writeJsonStorage,
  getTempUrlByFileId,
  downloadToTempFile,
  openDocumentFile,
  persistTempFileToUserData
} = require("../../utils/draft-upload");

function draftKey(role, eventId) {
  return eventId ? `SA_DRAFT_EVT_V1_${eventId}` : `SA_DRAFT_V1_${role}`;
}

function doneKey(role, eventId) {
  return eventId ? `OB_SAFETY_DONE_EVT_V1_${eventId}` : `OB_SAFETY_DONE_V1_${role}`;
}

function recordIdKey(role, eventId) {
  return eventId ? `OB_SAFETY_RECORD_ID_EVT_V1_${eventId}` : `OB_SAFETY_RECORD_ID_V1_${role}`;
}

function dirtyKey(eventId) {
  return `SA_DIRTY_EVT_V1_${eventId}`;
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

async function persistSignatureFile(tempPath, role, eventId) {
  const p = String(tempPath || "").trim();

  if (!p) return "";

  return await persistTempFileToUserData(
    p,
    "user",
    `safety_signatures/${String(role || "unknown")}/${String(eventId || "NEW")}`,
    "signature.png",
    ".png"
  );
}

function normalizeDocs(arr) {
  return Array.isArray(arr) ? arr.filter((x) => x && x.docId) : [];
}

function buildReadMapFromDocs(docs, srcMap) {
  const out = {};
  const map = srcMap || {};

  normalizeDocs(docs).forEach((d) => {
    out[String(d.docId)] = !!map[String(d.docId)];
  });

  return out;
}

function computeHasRead(docs, readMap) {
  const list = normalizeDocs(docs);

  if (!list.length) return true;

  return list.every((d) => !!(readMap && readMap[d.docId]));
}

function buildDocTitleClass(title) {
  const text = String(title || "");

  if (text.length >= 28) return "sa-doc-title sa-doc-title-sm";
  if (text.length >= 18) return "sa-doc-title sa-doc-title-md";

  return "sa-doc-title";
}

function decorateDocs(docs) {
  return normalizeDocs(docs).map((d) => {
    const title = String((d && (d.title || d.fileName || d.docId)) || "");

    return {
      ...d,
      _titleText: title,
      _titleClass: buildDocTitleClass(title)
    };
  });
}

function pickSignatureFileIdFromRecord(rec) {
  return String(
    (rec && (
      rec.signatureFileId ||
      rec.signature_file_id ||
      (rec.signature && (
        rec.signature.fileId ||
        rec.signature.fileID ||
        (rec.signature.type === "cloudFileID" ? rec.signature.value : "")
      ))
    )) || ""
  ).trim();
}

function pickSignaturePathFromRecord(rec) {
  const direct = String((rec && (rec.signaturePath || rec.signature_path)) || "").trim();

  if (direct) return direct;

  const sig = rec && rec.signature;

  if (sig && String(sig.type || "").trim() === "localTempPath") {
    return String(sig.value || "").trim();
  }

  return "";
}

function buildDraftFromSafetyRecord(rec) {
  const docs = Array.isArray(rec && rec.docsSnapshot)
    ? rec.docsSnapshot
        .filter((x) => x && x.docId)
        .map((x) => ({
          docId: String(x.docId || "").trim(),
          versionId: String(x.versionId || "").trim(),
          versionName: String(x.versionName || "").trim(),
          defaultLang: String(x.defaultLang || "").trim(),
          langUsed: String(x.langUsed || "").trim(),
          title: String(x.title || "").trim(),
          fileName: String(x.fileName || "").trim(),
          fileHash: String(x.fileHash || "").trim(),
          fileId: String(x.fileId || "").trim(),
          localPath: ""
        }))
    : [];

  const readMap = {};

  docs.forEach((d) => {
    readMap[d.docId] = true;
  });

  return {
    docs,
    readMap,
    bundleHash: String((rec && rec.bundleHash) || "").trim(),
    hasRead: true,
    agreeChecked: true,
    signatureFileId: pickSignatureFileIdFromRecord(rec),
    signaturePath: pickSignaturePathFromRecord(rec)
  };
}

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    eventId: "",
    readonly: false,

    i18n: buildI18n("safetyAgreement"),

    canSwitchAdmin: false,
    appVersion: APP_VERSION,

    docs: [],
    bundleHash: "",
    readMap: {},
    hasRead: false,
    hasDocs: false,

    agreeChecked: false,
    signaturePath: "",
    signatureFileId: "",
    signaturePreviewUrl: "",

    signPadOpen: false,

    _ctx: null,
    _drawing: false,
    _lastX: 0,
    _lastY: 0,

    _submitting: false
  },

  async onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();

    const lockFlag = String(options.lock || "").trim();
    const readonly = lockFlag === "1";
    const auth = wx.getStorageSync("auth");

    this.setData({
      role,
      eventId,
      readonly,
      i18n: buildI18n("safetyAgreement"),
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });

    await this.restoreDraft();
    await this.hydrateExistingSafetyRecordIfNeeded();
    await this.loadRules();
    await this.ensureSignaturePreview();
  },

  async onShow() {
    const auth = wx.getStorageSync("auth");

    this.setData({
      i18n: buildI18n("safetyAgreement"),
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });

    await this.hydrateExistingSafetyRecordIfNeeded();
    await this.loadRules();
    await this.ensureSignaturePreview();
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

  async onLangChange() {
    const auth = wx.getStorageSync("auth");

    this.setData({
      i18n: buildI18n("safetyAgreement"),
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });

    await this.hydrateExistingSafetyRecordIfNeeded();
    await this.loadRules();
    await this.ensureSignaturePreview();
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  async hydrateExistingSafetyRecordIfNeeded() {
    const role = String(this.data.role || "").trim();
    const eventId = String(this.data.eventId || "").trim();

    if (!eventId) return;

    try {
      let safetyId = String(wx.getStorageSync(recordIdKey(role, eventId)) || "").trim();

      if (!safetyId) {
        const evRes = await callFunction({
          name: "eventGet",
          data: { role, eventId }
        });

        const ev = evRes && evRes.event;

        safetyId = String((ev && ev.safetyAgreementId) || "").trim();
      }

      if (!safetyId) return;

      const recRes = await callFunction({
        name: "safetyGet",
        data: { role, id: safetyId }
      });

      const rec = (recRes && (recRes.safetyAgreement || recRes.record)) || null;

      if (!rec) return;

      const draft = buildDraftFromSafetyRecord(rec);

      writeJsonStorage(draftKey(role, eventId), draft);
      wx.setStorageSync(recordIdKey(role, eventId), safetyId);
      wx.setStorageSync(doneKey(role, eventId), true);

      this.setData({
        docs: draft.docs,
        readMap: draft.readMap,
        bundleHash: draft.bundleHash,
        hasDocs: draft.docs.length > 0,
        hasRead: !!draft.hasRead,
        agreeChecked: !!draft.agreeChecked,
        signaturePath: draft.signaturePath,
        signatureFileId: draft.signatureFileId,
        signaturePreviewUrl: ""
      });
    } catch (_) {}
  },

  async loadRules() {
    try {
      const raw = await callFunction({
        name: "safetyGetContent",
        data: {
          role: this.data.role,
          lang: getLang()
        }
      });
      const res = raw && raw.result ? raw.result : raw;

      const docs = decorateDocs(Array.isArray(res && res.docs) ? res.docs : []);
      const bundleHash = String((res && res.bundleHash) || "");
      const hasDocs = docs.length > 0;

      const oldReadMap = this.data.readMap || {};
      const nextMap = buildReadMapFromDocs(docs, oldReadMap);

      const hasRead = hasDocs
        ? (this.data.hasRead || computeHasRead(docs, nextMap))
        : true;
      const agreeChecked = hasDocs
        ? (this.data.agreeChecked || hasRead)
        : true;

      this.setData({
        docs,
        bundleHash,
        readMap: nextMap,
        hasDocs,
        hasRead,
        agreeChecked
      }, () => this.saveDraft());
    } catch (_) {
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
    const hasRead = hasDocs ? computeHasRead(docs, readMap) : true;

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
      const tempUrl = String(doc.tempUrl || "").trim();
      const fileId = String(doc.fileId || "").trim();
      const localPath = String(doc.localPath || "").trim();

      if (tempUrl) {
        const tempPath = await downloadToTempFile(tempUrl);

        await openDocumentFile(tempPath, "pdf");
      } else if (localPath) {
        await openDocumentFile(localPath, "pdf");
      } else if (fileId) {
        await this.openPdfByFileId(fileId);
      } else {
        wx.showToast({
          title: i18n.noPdfTip || "PDF not available.",
          icon: "none"
        });
        return;
      }

      const readMap = {
        ...(this.data.readMap || {}),
        [docId]: true
      };

      this.setData({ readMap });
      this.recomputeHasRead();
      this.saveDraft();
    } catch (err) {
      const msg = (err && (err.errMsg || err.message)) || "";

      if (msg.includes("cancel")) return;

      wx.showToast({
        title: i18n.openFail || "Failed to open.",
        icon: "none"
      });
    }
  },

  async openPdfByFileId(fileId) {
    const url = await getTempUrlByFileId(fileId);
    const tempPath = await downloadToTempFile(url);

    await openDocumentFile(tempPath, "pdf");
  },

  onAgreeChange(e) {
    if (this.data.readonly) return;
    if (!this.data.hasDocs) return;

    const arr = (e && e.detail && e.detail.value) || [];
    const checked = Array.isArray(arr) && arr.includes("agree");

    this.setData({ agreeChecked: checked }, () => this.saveDraft());
  },

  async restoreDraft() {
    const d = readJsonStorage(draftKey(this.data.role, this.data.eventId));

    if (!d) return;

    const docs = normalizeDocs(d.docs);
    const readMap = buildReadMapFromDocs(docs, d.readMap || {});
    const bundleHash = String(d.bundleHash || "").trim();

    const signaturePath = String(d.signaturePath || "").trim();
    const signatureFileId = String(d.signatureFileId || "").trim();

    const hasDocs = docs.length > 0;
    const hasRead = hasDocs ? computeHasRead(docs, readMap) : true;
    const agreeChecked = hasDocs ? !!d.agreeChecked : true;

    this.setData({
      docs,
      readMap,
      bundleHash,
      hasDocs,
      hasRead,
      agreeChecked,
      signaturePath,
      signatureFileId,
      signaturePreviewUrl: ""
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

    writeJsonStorage(draftKey(this.data.role, this.data.eventId), d);
  },

  onUnload() {
    if (!this.data._submitting) {
      this.saveDraft();
    }
  },

  async ensureSignaturePreview() {
    const signaturePath = String(this.data.signaturePath || "").trim();
    const signatureFileId = String(this.data.signatureFileId || "").trim();

    if (signaturePath) {
      if (this.data.signaturePreviewUrl) {
        this.setData({ signaturePreviewUrl: "" });
      }

      return;
    }

    if (!signatureFileId) {
      if (this.data.signaturePreviewUrl) {
        this.setData({ signaturePreviewUrl: "" });
      }

      return;
    }

    try {
      const url = await getTempUrlByFileId(signatureFileId);

      this.setData({
        signaturePreviewUrl: String(url || "").trim()
      });
    } catch (_) {
      this.setData({ signaturePreviewUrl: "" });
    }
  },

  openSignPad() {
    const i18n = this.data.i18n || {};

    if (this.data.readonly) {
      wx.showToast({
        title: i18n.readonlyHint || "Read-only during review",
        icon: "none"
      });
      return;
    }

    this.setData({ signPadOpen: true });

    wx.nextTick(() => {
      this.initCanvas();
    });
  },

  closeSignPad() {
    this.setData({ signPadOpen: false });
  },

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

    this.setData({
      _drawing: true,
      _lastX: t.x,
      _lastY: t.y
    });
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

    this.setData({
      _lastX: t.x,
      _lastY: t.y
    });
  },

  onTouchEnd() {
    this.setData({ _drawing: false });
  },

  padClear() {
    if (!this.data.readonly) {
      this.initCanvas();
    }
  },

  padSave() {
    if (this.data.readonly) return;

    const i18n = this.data.i18n || {};

    wx.canvasToTempFilePath(
      {
        canvasId: "signCanvas",
        success: async (res) => {
          try {
            const saved = await persistSignatureFile(
              res.tempFilePath,
              this.data.role,
              this.data.eventId
            );

            this.setData({
              signaturePath: saved,
              signatureFileId: "",
              signaturePreviewUrl: ""
            }, () => this.saveDraft());

            this.closeSignPad();
          } catch (e) {
            wx.showToast({
              title: e.message || i18n.signSaveFail || "Save failed",
              icon: "none"
            });
          }
        },
        fail: (e) => {
          wx.showToast({
            title: (e && e.errMsg) || i18n.signSaveFail || "Save failed",
            icon: "none"
          });
        }
      },
      this
    );
  },

  clearSignature() {
    if (this.data.readonly) return;

    this.setData({
      signaturePath: "",
      signatureFileId: "",
      signaturePreviewUrl: ""
    }, () => this.saveDraft());
  },

  async submit() {
    if (this.data.readonly) return;
    if (this.data._submitting) return;

    const i18n = this.data.i18n || {};

    if (this.data.hasDocs && !this.data.hasRead) {
      wx.showToast({
        title: i18n.readTodo || "Please read all documents",
        icon: "none"
      });
      return;
    }

    if (this.data.hasDocs && !this.data.agreeChecked) {
      wx.showToast({
        title: i18n.agreeDisabled || "Read all documents to enable",
        icon: "none"
      });
      return;
    }

    if (!this.data.signaturePath && !this.data.signatureFileId) {
      wx.showToast({
        title: i18n.signatureRequired || "Please sign first",
        icon: "none"
      });
      return;
    }

    this.setData({ _submitting: true });

    try {
      this.saveDraft();

      wx.setStorageSync(doneKey(this.data.role, this.data.eventId), true);
      wx.removeStorageSync(recordIdKey(this.data.role, this.data.eventId));

      if (this.data.eventId) {
        wx.setStorageSync(dirtyKey(this.data.eventId), true);
      }

      wx.showToast({
        title: i18n.savedOk || "Saved",
        icon: "success"
      });

      setTimeout(() => {
        wx.navigateBack({ delta: 1 });
      }, 250);
    } catch (e) {
      wx.showToast({
        title: e.message || "Save failed",
        icon: "none"
      });
    } finally {
      this.setData({ _submitting: false });
    }
  }
});