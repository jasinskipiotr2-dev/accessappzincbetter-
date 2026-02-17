// miniprogram/pages/safety_agreement/safety_agreement.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { mdToRichNodes } = require("../../utils/md");

/* =========================
 * Keys (match onboarding.js)
 * ========================= */
function draftKey(role, eventId) { return eventId ? `SA_DRAFT_EVT_V1_${eventId}` : `SA_DRAFT_V1_${role}`; }
function doneKey(role, eventId) { return eventId ? `OB_SAFETY_DONE_EVT_V1_${eventId}` : `OB_SAFETY_DONE_V1_${role}`; }
function recordIdKey(role, eventId) { return eventId ? `OB_SAFETY_RECORD_ID_EVT_V1_${eventId}` : `OB_SAFETY_RECORD_ID_V1_${role}`; }
function dirtyKey(eventId) { return `SA_DIRTY_EVT_V1_${eventId}`; }

/** i18n lang key：eng/chs/cht */
function getLang() {
  const v = String(wx.getStorageSync("lang") || "").trim();
  if (v === "chs" || v === "cht" || v === "eng") return v;
  return "eng";
}

/** safe parse storage */
function readJsonStorage(key) {
  const raw = wx.getStorageSync(key);
  if (!raw) return null;
  try { return (typeof raw === "string") ? JSON.parse(raw) : raw; } catch (_) { return null; }
}

/** 把 tempFilePath 轉成持久檔案（避免 temp 檔被回收） */
async function persistSignatureFile(tempPath, role, eventId) {
  const p = String(tempPath || "").trim();
  if (!p) return "";

  // 已經在 user_data_path 就不用再存
  if (p.indexOf(wx.env.USER_DATA_PATH) === 0) return p;

  const fs = wx.getFileSystemManager();
  const dir = `${wx.env.USER_DATA_PATH}/safety_signatures`;
  const dst = `${dir}/sig_${role}_${eventId || "NEW"}.png`;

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

/** cloud://fileId -> temp URL（給 <image> 顯示用） */
async function getPreviewUrlFromFileId(fileId) {
  const app = getApp();
  const useFake = !!(app && app.globalData && app.globalData.useFakeCloud);
  if (useFake) return "";
  
  const fid = String(fileId || "").trim();
  if (!fid) return "";
  if (!wx.cloud || !wx.cloud.getTempFileURL) return "";
  try {
    const r = await wx.cloud.getTempFileURL({ fileList: [fid] });
    const list = (r && r.fileList) || [];
    const u = list[0] && (list[0].tempFileURL || list[0].tempFileUrl);
    return String(u || "");
  } catch (_) {
    return "";
  }
}

Page({
  data: {
    role: "logistics",
    eventId: "",
    readonly: false,

    i18n: buildI18n("safetyAgreement"),

    /* ===== rules ===== */
    rulesFormat: "md",
    rulesContent: "",
    rulesNodes: [],
    title: "",
    safetyRuleVersionId: "",
    safetyRuleHash: "",
    hasRead: false,

    /* ===== agree + signature ===== */
    agreeChecked: false,

    // 本機路徑（wxfile://... 或 USER_DATA_PATH）
    signaturePath: "",
    // 雲端 fileId（cloud://...）
    signatureFileId: "",
    // 顯示用 temp URL（當只有 fileId）
    signaturePreviewUrl: "",

    /* ===== sign pad ===== */
    signPadOpen: false,

    /* ===== drawing ===== */
    _ctx: null,
    _drawing: false,
    _lastX: 0,
    _lastY: 0,

    _submitting: false
  },

  async onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();

    // ✅ lock=1：審核中不可修改；只有 rejected 才 lock=0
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

  onLangChange() {
    this.setData({ i18n: buildI18n("safetyAgreement") });
    this.loadRules();
  },

  /* ================= Rules ================= */

  async loadRules() {
    try {
      const res = await callFunction({
        name: "safetyGetContent",
        data: { role: this.data.role, lang: getLang() }
      });

      const format = String((res && res.rulesFormat) || "md");
      const content = String((res && res.rulesContent) || "");
      const versionId = String((res && res.safetyRuleVersionId) || "");
      const hash = String((res && res.safetyRuleHash) || "");
      const title = String((res && res.title) || "");

      this.setData({
        rulesFormat: format,
        rulesContent: content,
        rulesNodes: mdToRichNodes(content),
        title,
        safetyRuleVersionId: versionId,
        safetyRuleHash: hash
      });

      // ✅ 更新 meta + snapshot
      this.saveDraft();

      wx.nextTick(() => this.afterRulesRenderedCheck());
    } catch (_) {
      this.setData({ rulesNodes: mdToRichNodes(this.data.rulesContent || "") });
      wx.nextTick(() => this.afterRulesRenderedCheck());
    }
  },

  afterRulesRenderedCheck() {
    const q = wx.createSelectorQuery().in(this);
    q.select("#rulesBox").boundingClientRect();
    q.select("#rulesInner").boundingClientRect();
    q.exec((res) => {
      const box = res && res[0];
      const inner = res && res[1];
      if (!box || !inner) return;

      if (inner.height <= box.height + 2) {
        if (!this.data.hasRead) {
          this.setData({ hasRead: true });
          this.saveDraft();
        }
      }
    });
  },

  onRulesScroll(e) {
    if (this.data.hasRead) return;

    const d = e.detail || {};
    const scrollTop = Number(d.scrollTop || 0);
    const scrollHeight = Number(d.scrollHeight || 0);

    const q = wx.createSelectorQuery().in(this);
    q.select("#rulesBox").boundingClientRect();
    q.exec((res) => {
      const box = res && res[0];
      if (!box) return;

      const viewH = Number(box.height || 0);
      if (scrollTop + viewH >= scrollHeight - 60) this.onRulesReachBottom();
    });
  },

  onRulesReachBottom() {
    if (this.data.hasRead) return;
    this.setData({ hasRead: true });
    this.saveDraft();
  },

  /* ================= Agree ================= */

  onAgreeChange(e) {
    if (this.data.readonly) return;

    const arr = (e && e.detail && e.detail.value) || [];
    const checked = Array.isArray(arr) && arr.includes("agree");
    this.setData({ agreeChecked: checked });
    this.saveDraft();
  },

  /* ================= Draft ================= */

  async restoreDraft() {
    const d = readJsonStorage(draftKey(this.data.role, this.data.eventId));
    if (!d) return;

    const signaturePath = String(d.signaturePath || "").trim();
    const signatureFileId = String(d.signatureFileId || "").trim();

    this.setData({
      hasRead: !!d.hasRead,
      agreeChecked: !!d.agreeChecked,

      signaturePath,
      signatureFileId,
      signaturePreviewUrl: "",

      rulesFormat: String(d.rulesFormat || this.data.rulesFormat || "md"),
      rulesContent: String(d.rulesContent || this.data.rulesContent || ""),
      title: String(d.title || this.data.title || ""),
      safetyRuleVersionId: String(d.safetyRuleVersionId || this.data.safetyRuleVersionId || ""),
      safetyRuleHash: String(d.safetyRuleHash || this.data.safetyRuleHash || "")
    });

    if (String(d.rulesContent || "").length > 0) {
      this.setData({ rulesNodes: mdToRichNodes(String(d.rulesContent || "")) });
    }

    // ✅ fileId-only 時補顯示 URL
    if (!signaturePath && signatureFileId) {
      const u = await getPreviewUrlFromFileId(signatureFileId);
      if (u) this.setData({ signaturePreviewUrl: u });
    }
  },

  saveDraft() {
    const d = {
      hasRead: this.data.hasRead,
      agreeChecked: this.data.agreeChecked,

      signaturePath: this.data.signaturePath || "",
      signatureFileId: this.data.signatureFileId || "",

      rulesFormat: this.data.rulesFormat || "md",
      rulesContent: this.data.rulesContent || "",
      title: this.data.title || "",
      safetyRuleVersionId: this.data.safetyRuleVersionId || "",
      safetyRuleHash: this.data.safetyRuleHash || ""
    };
    wx.setStorageSync(draftKey(this.data.role, this.data.eventId), JSON.stringify(d));
  },

  onUnload() {
    if (!this.data._submitting) this.saveDraft();
  },

  /* ================= Signature ================= */

  openSignPad() {
    if (this.data.readonly) {
      wx.showToast({ title: this.data.i18n.readonlyHint || "審核中不可修改", icon: "none" });
      return;
    }
    this.setData({ signPadOpen: true });
    wx.nextTick(() => this.initCanvas());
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

  onTouchEnd() {
    this.setData({ _drawing: false });
  },

  padClear() {
    if (this.data.readonly) return;
    this.initCanvas();
  },

  padSave() {
    if (this.data.readonly) return;

    wx.canvasToTempFilePath(
      {
        canvasId: "signCanvas",
        success: async (res) => {
          const persisted = await persistSignatureFile(
            res.tempFilePath,
            this.data.role,
            this.data.eventId
          );

          // ✅ 重新簽名：清掉舊 cloud fileId，避免 resubmit 沿用舊簽名
          this.setData({
            signaturePath: persisted,
            signatureFileId: "",
            signaturePreviewUrl: "",
            signPadOpen: false
          });

          this.saveDraft();
          wx.showToast({ title: this.data.i18n.signSaved || "Saved", icon: "success" });
        },
        fail: () => {
          wx.showToast({ title: this.data.i18n.signSaveFail || "Save failed", icon: "none" });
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
    });
    this.saveDraft();
  },

  /* ================= Submit (LOCAL ONLY) ================= */

  async submit() {
    const i18n = this.data.i18n;
    if (this.data._submitting) return;

    if (this.data.readonly) {
      wx.showToast({ title: i18n.readonlyHint || "審核中不可修改", icon: "none" });
      return;
    }

    if (!this.data.hasRead) {
      wx.showToast({ title: i18n.errNeedRead, icon: "none" });
      return;
    }
    if (!this.data.agreeChecked) {
      wx.showToast({ title: i18n.errNeedAgree, icon: "none" });
      return;
    }

    // ✅ signatureFileId 或 signaturePath 任一存在即可
    if (!this.data.signaturePath && !this.data.signatureFileId) {
      wx.showToast({ title: i18n.errNeedSign, icon: "none" });
      return;
    }

    if (!this.data.safetyRuleVersionId || !this.data.safetyRuleHash) {
      wx.showToast({ title: i18n.errSubmitFail || "Save failed", icon: "none" });
      return;
    }

    this.setData({ _submitting: true });

    try {
      // ✅ 確保本機簽名檔持久化（避免 uploadFile file not found）
      if (this.data.signaturePath) {
        const persisted = await persistSignatureFile(
          this.data.signaturePath,
          this.data.role,
          this.data.eventId
        );
        this.setData({ signaturePath: persisted });
      }

      // ✅ 落盤 draft
      this.saveDraft();

      // ✅ onboarding flags
      wx.setStorageSync(doneKey(this.data.role, this.data.eventId), true);
      wx.removeStorageSync(recordIdKey(this.data.role, this.data.eventId));

      // ✅ existing event: mark dirty
      if (this.data.eventId) {
        wx.setStorageSync(dirtyKey(this.data.eventId), true);
      }

      wx.showToast({ title: i18n.savedOk || i18n.submitted || "Saved", icon: "success" });
      setTimeout(() => wx.navigateBack({ delta: 1 }), 250);
    } catch (e) {
      wx.showToast({ title: (e && e.message) || (i18n.errSubmitFail || "Save failed"), icon: "none" });
      this.setData({ _submitting: false });
    }
  }
});
