// miniprogram/pages/safety_agreement/safety_agreement.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { mdToRichNodes } = require("../../utils/md");

/* ===== onboarding keys ===== */
function keySafetyDone(role) {
  return `OB_SAFETY_DONE_V1_${role}`;
}
function keyDraft(role) {
  return `SA_DRAFT_V1_${role}`;
}

/** 你的 i18n lang key：eng/chs/cht */
function getLang() {
  const v = String(wx.getStorageSync("lang") || "").trim();
  if (v === "chs" || v === "cht" || v === "eng") return v;
  return "eng";
}

/** 把 tempFilePath 轉成持久檔案（避免重啟/回收 temp 檔後消失） */
async function persistSignatureFile(tempPath, role) {
  const p = String(tempPath || "").trim();
  if (!p) return "";

  // 已經是 user_data_path 的檔案就不用再存一次
  if (p.indexOf(wx.env.USER_DATA_PATH) === 0) return p;

  const fs = wx.getFileSystemManager();
  const dir = `${wx.env.USER_DATA_PATH}/safety_signatures`;
  const dst = `${dir}/sig_${role}.png`;

  // mkdir (recursive)
  try {
    await new Promise((resolve) => {
      fs.mkdir({
        dirPath: dir,
        recursive: true,
        complete: () => resolve()
      });
    });
  } catch (_) {}

  // saveFile 會把 temp 檔複製到 user_data_path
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
    // fallback: 若 saveFile 失敗，就先留 tempPath（至少本次會話可用）
    return p;
  }
}

/** 安全 parse storage */
function readJsonStorage(key) {
  const raw = wx.getStorageSync(key);
  if (!raw) return null;
  try {
    return (typeof raw === "string") ? JSON.parse(raw) : raw;
  } catch (_) {
    return null;
  }
}

Page({
  data: {
    role: "logistics",
    i18n: buildI18n("safetyAgreement"),

    /* ===== rules ===== */
    rulesFormat: "md",
    rulesContent: "",
    rulesNodes: [],
    title: "",
    safetyRuleVersionId: "",
    safetyRuleHash: "",
    // 目前頁面邏輯仍需要它來控制「滑到底才能勾」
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

    // 先載入 draft，讓 UI 立即回填
    this.restoreDraft();

    // 再拉規則（可能會更新 version/hash/content/title）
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
      // ✅ 規則內容仍然從雲端拿（因為是 admin 發布的）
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
      const title = String((res && res.title) || "");

      const nodes = mdToRichNodes(content);

      this.setData({
        rulesFormat: format,
        rulesContent: content,
        rulesNodes: nodes,
        title,
        safetyRuleVersionId: versionId,
        safetyRuleHash: hash
      });

      // ✅ 把最新的 rule meta/content/title 存到 draft，避免 onboarding 送審缺資料
      this.saveDraft();

      wx.nextTick(() => this.afterRulesRenderedCheck());
    } catch (_) {
      // 即使失敗，也保持現狀（不要清空使用者已填的內容）
      // 但 rules 區塊顯示空，並且不要寫入 draft 覆蓋掉舊的 rule meta
      this.setData({
        rulesNodes: mdToRichNodes(this.data.rulesContent || ""),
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
    const d = readJsonStorage(keyDraft(this.data.role));
    if (!d) return;

    this.setData({
      hasRead: !!d.hasRead,
      agreeChecked: !!d.agreeChecked,
      signaturePath: String(d.signaturePath || "").trim(),

      // ✅ A 方案：restore rule meta/content/title（若存在）
      rulesFormat: String(d.rulesFormat || this.data.rulesFormat || "md"),
      rulesContent: String(d.rulesContent || this.data.rulesContent || ""),
      title: String(d.title || this.data.title || ""),
      safetyRuleVersionId: String(d.safetyRuleVersionId || this.data.safetyRuleVersionId || ""),
      safetyRuleHash: String(d.safetyRuleHash || this.data.safetyRuleHash || "")
    });

    // draft 內容回填後，先 render 一次（避免等雲端 loadRules 才有內容）
    if (String(d.rulesContent || "").length > 0) {
      this.setData({ rulesNodes: mdToRichNodes(String(d.rulesContent || "")) });
    }
  },

  saveDraft() {
    const d = {
      hasRead: this.data.hasRead,
      agreeChecked: this.data.agreeChecked,
      signaturePath: this.data.signaturePath || "",

      // ✅ A 方案：完整保存 rule identity + snapshot
      // onboarding 送審時要用 version/hash 驗證，也要帶 snapshot（或至少 content）
      rulesFormat: this.data.rulesFormat || "md",
      rulesContent: this.data.rulesContent || "",
      title: this.data.title || "",
      safetyRuleVersionId: this.data.safetyRuleVersionId || "",
      safetyRuleHash: this.data.safetyRuleHash || ""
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
        success: async (res) => {
          const persisted = await persistSignatureFile(res.tempFilePath, this.data.role);
          this.setData({
            signaturePath: persisted,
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

  /* ================= Submit (LOCAL ONLY) ================= */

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

    // ✅ 必須有 version/hash：因為 onboarding 最終會呼叫 safetySubmit（real 端會 assert）
    if (!this.data.safetyRuleVersionId || !this.data.safetyRuleHash) {
      wx.showToast({ title: i18n.errSubmitFail || "Save failed", icon: "none" });
      return;
    }

    this.setData({ _submitting: true });

    try {
      // ✅ 確保簽名是持久檔（避免 temp 檔被回收）
      const persisted = await persistSignatureFile(this.data.signaturePath, this.data.role);
      this.setData({ signaturePath: persisted });

      // ✅ 存草稿（包含 rule meta/content/title）
      this.saveDraft();

      // ✅ 只標記本地完成，不送 DB
      wx.setStorageSync(keySafetyDone(this.data.role), true);

      wx.showToast({ title: i18n.savedOk || i18n.submitted || "Saved", icon: "success" });
      setTimeout(() => wx.navigateBack({ delta: 1 }), 300);

    } catch (e) {
      wx.showToast({ title: (e && e.message) || (i18n.errSubmitFail || "Save failed"), icon: "none" });
      this.setData({ _submitting: false });
    }
  }
});
