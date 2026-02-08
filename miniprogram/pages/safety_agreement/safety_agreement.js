// miniprogram/pages/safety_agreement/safety_agreement.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { mdToRichNodes } = require("../../utils/md");

/* ===== onboarding keys ===== */
function keySafetyDone(role) {
  return `OB_SAFETY_DONE_V1_${role}`;
}
function keySafetyRecordId(role) {
  return `OB_SAFETY_RECORD_ID_V1_${role}`;
}
function keyDraft(role) {
  return `SA_DRAFT_V1_${role}`;
}

// optional: if you already have a central i18n lang storage, adjust here.
function getLang() {
  const v = String(wx.getStorageSync("lang") || "").trim();
  // your i18n uses eng/chs/cht in fake safety handler
  if (v === "chs" || v === "cht" || v === "eng") return v;
  return "eng";
}

Page({
  data: {
    role: "logistics",
    i18n: buildI18n("safetyAgreement"),

    /* ===== rules ===== */
    rulesFormat: "md",
    rulesContent: "",
    rulesNodes: [],
    safetyRuleVersionId: "",
    safetyRuleHash: "",
    hasRead: false,

    /* ===== agree + signature ===== */
    agreeChecked: false,
    signaturePath: "",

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
    this.setData({ role, i18n: buildI18n("safetyAgreement") });

    this.restoreDraft();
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
        data: {
          role: this.data.role,
          lang: getLang()
        }
      });

      const format = String((res && res.rulesFormat) || "md");
      const content = String((res && res.rulesContent) || "");
      const versionId = String((res && res.safetyRuleVersionId) || "");
      const hash = String((res && res.safetyRuleHash) || "");

      const nodes = format === "md" ? mdToRichNodes(content) : mdToRichNodes(content);

      this.setData({
        rulesFormat: format,
        rulesContent: content,
        rulesNodes: nodes,
        safetyRuleVersionId: versionId,
        safetyRuleHash: hash
      });

      wx.nextTick(() => this.afterRulesRenderedCheck());
    } catch (e) {
      // 如果這裡都失敗，代表 fake db 沒 seed 或路由沒掛上
      // 直接顯示空（不要從 i18n fallback）
      this.setData({
        rulesFormat: "md",
        rulesContent: "",
        rulesNodes: mdToRichNodes(""),
        safetyRuleVersionId: "",
        safetyRuleHash: ""
      });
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
    const arr = (e && e.detail && e.detail.value) || [];
    const checked = Array.isArray(arr) && arr.includes("agree");
    this.setData({ agreeChecked: checked });
    this.saveDraft();
  },

  /* ================= Draft ================= */

  restoreDraft() {
    const raw = wx.getStorageSync(keyDraft(this.data.role));
    if (!raw) return;

    try {
      const d = typeof raw === "string" ? JSON.parse(raw) : raw;
      this.setData({
        hasRead: !!d.hasRead,
        agreeChecked: !!d.agreeChecked,
        signaturePath: d.signaturePath || ""
      });
    } catch (_) {}
  },

  saveDraft() {
    const d = {
      hasRead: this.data.hasRead,
      agreeChecked: this.data.agreeChecked,
      signaturePath: this.data.signaturePath || ""
    };
    wx.setStorageSync(keyDraft(this.data.role), JSON.stringify(d));
  },

  clearDraft() {
    wx.removeStorageSync(keyDraft(this.data.role));
  },

  onUnload() {
    if (!this.data._submitting) this.saveDraft();
  },

  /* ================= Signature ================= */

  openSignPad() {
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
    const t = e.touches && e.touches[0];
    if (!t) return;
    this.setData({ _drawing: true, _lastX: t.x, _lastY: t.y });
  },

  onTouchMove(e) {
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
    this.initCanvas();
  },

  padSave() {
    wx.canvasToTempFilePath(
      {
        canvasId: "signCanvas",
        success: (res) => {
          this.setData({
            signaturePath: res.tempFilePath,
            signPadOpen: false
          });
          this.saveDraft();
          wx.showToast({ title: this.data.i18n.signSaved, icon: "success" });
        },
        fail: () => {
          wx.showToast({ title: this.data.i18n.signSaveFail, icon: "none" });
        }
      },
      this
    );
  },

  clearSignature() {
    this.setData({ signaturePath: "" });
    this.saveDraft();
  },

  /* ================= Submit ================= */

  async submit() {
    const i18n = this.data.i18n;
    if (this.data._submitting) return;

    if (!this.data.hasRead) {
      wx.showToast({ title: i18n.errNeedRead, icon: "none" });
      return;
    }
    if (!this.data.agreeChecked) {
      wx.showToast({ title: i18n.errNeedAgree, icon: "none" });
      return;
    }
    if (!this.data.signaturePath) {
      wx.showToast({ title: i18n.errNeedSign, icon: "none" });
      return;
    }

    // safety rules must be loaded
    if (!this.data.safetyRuleVersionId || !this.data.safetyRuleHash) {
      wx.showToast({ title: i18n.errSubmitFail || "Submit failed", icon: "none" });
      return;
    }

    this.setData({ _submitting: true });

    try {
      const res = await callFunction({
        name: "safetySubmit",
        data: {
          role: this.data.role,

          // ✅ new: store version + hash (avoid generic "rulesText")
          safetyRuleVersionId: this.data.safetyRuleVersionId,
          safetyRuleHash: this.data.safetyRuleHash,
          rulesFormat: this.data.rulesFormat,   // "md"
          rulesContent: this.data.rulesContent, // keep in record for fake simplicity (real can drop snapshot)

          signatureLocalPath: this.data.signaturePath
        }
      });

      const id = res && res.id ? String(res.id) : "";
      if (!id) throw new Error("Safety submit failed: missing id");

      wx.setStorageSync(keySafetyDone(this.data.role), true);
      wx.setStorageSync(keySafetyRecordId(this.data.role), id);

      this.clearDraft();

      wx.showToast({ title: i18n.submitted, icon: "success" });

      setTimeout(() => wx.navigateBack({ delta: 1 }), 350);
    } catch (e) {
      wx.showToast({
        title: (e && e.message) || (i18n.errSubmitFail || "Submit failed"),
        icon: "none"
      });
      this.setData({ _submitting: false });
    }
  }
});
