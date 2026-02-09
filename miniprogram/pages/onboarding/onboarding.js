// miniprogram/pages/onboarding/onboarding.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

function keyBasicDone(role) { return `OB_BASIC_DONE_V1_${role}`; }
function keySafetyDone(role) { return `OB_SAFETY_DONE_V1_${role}`; }
function keyBasicRecordId(role) { return `OB_BASIC_RECORD_ID_V1_${role}`; }
function keySafetyRecordId(role) { return `OB_SAFETY_RECORD_ID_V1_${role}`; }

function keyBasicDraft(role) { return `BF_DRAFT_V1_${role}`; }
function keySafetyDraft(role) { return `SA_DRAFT_V1_${role}`; }

function clearDraftByRole(role) {
  // ✅ new flow reset (new=1) 才用：清乾淨
  wx.removeStorageSync(keyBasicDone(role));
  wx.removeStorageSync(keySafetyDone(role));
  wx.removeStorageSync(keyBasicRecordId(role));
  wx.removeStorageSync(keySafetyRecordId(role));
  wx.removeStorageSync(keyBasicDraft(role));
  wx.removeStorageSync(keySafetyDraft(role));
}

function clearOnboardingFlagsOnly(role) {
  // ✅ submit success 後用：保留 drafts，避免回去看內容變空
  wx.removeStorageSync(keyBasicDone(role));
  wx.removeStorageSync(keySafetyDone(role));
  wx.removeStorageSync(keyBasicRecordId(role));
  wx.removeStorageSync(keySafetyRecordId(role));
}

function setBasicDraft(role, basicFormRecord) {
  const form =
    (basicFormRecord && basicFormRecord.form && typeof basicFormRecord.form === "object")
      ? basicFormRecord.form
      : (basicFormRecord || {});
  wx.setStorageSync(keyBasicDraft(role), JSON.stringify(form));
}

function setSafetyDraft(role, safetyRecord) {
  const signaturePath =
    (safetyRecord && (safetyRecord.signaturePath || (safetyRecord.signature && safetyRecord.signature.value))) || "";

  wx.setStorageSync(keySafetyDraft(role), JSON.stringify({
    hasRead: true,
    agreeChecked: true,
    signaturePath,

    safetyRuleVersionId: String((safetyRecord && safetyRecord.safetyRuleVersionId) || "").trim(),
    safetyRuleHash: String((safetyRecord && safetyRecord.safetyRuleHash) || "").trim(),
    rulesFormat: String((safetyRecord && safetyRecord.rulesFormat) || "md"),
    rulesContent: String((safetyRecord && safetyRecord.rulesContent) || ""),
    title: String((safetyRecord && safetyRecord.title) || "")
  }));
}

function backToEventsOrFallback(role) {
  const pages = getCurrentPages();
  if (pages && pages.length >= 2) {
    const prev = pages[pages.length - 2];
    if (prev && prev.route === "pages/events/events") {
      wx.navigateBack({ delta: 1 });
      return;
    }
  }
  wx.redirectTo({ url: `/pages/events/events?role=${role}` });
}

/* ✅ 依文字長度選字體大小 */
function pickFontSizeByLen(text, rules, fallback) {
  const s = String(text || "");
  const n = s.length;
  for (const r of rules) {
    if (n <= r.max) return r.size;
  }
  return fallback;
}

function computeBtnState(isExistingEvent, i18n) {
  const submitText = (isExistingEvent ? (i18n.resubmit || i18n.submit) : i18n.submit) || "Submit";
  const cancelText = i18n.cancelEntry || "Cancel";

  const submitBtnFontSize = pickFontSizeByLen(
    submitText,
    [{ max: 6, size: 46 }, { max: 10, size: 40 }, { max: 14, size: 34 }, { max: 99, size: 30 }],
    30
  );

  const cancelEntryBtnFontSize = pickFontSizeByLen(
    cancelText,
    [{ max: 6, size: 40 }, { max: 10, size: 36 }, { max: 14, size: 32 }, { max: 99, size: 30 }],
    30
  );

  return { submitText, submitBtnFontSize, cancelEntryBtnFontSize };
}

/* =========================
 * Local draft helpers
 * ========================= */

function readJsonStorage(key) {
  const raw = wx.getStorageSync(key);
  if (!raw) return null;
  try {
    return (typeof raw === "string") ? JSON.parse(raw) : raw;
  } catch (_) {
    return null;
  }
}

function getLocalBasicDraft(role) {
  const d = readJsonStorage(keyBasicDraft(role));
  if (!d || typeof d !== "object") return null;
  return d;
}

function getLocalSafetyDraft(role) {
  const d = readJsonStorage(keySafetyDraft(role));
  if (!d || typeof d !== "object") return null;
  return {
    hasRead: !!d.hasRead,
    agreeChecked: !!d.agreeChecked,
    signaturePath: String(d.signaturePath || "").trim(),

    safetyRuleVersionId: String(d.safetyRuleVersionId || "").trim(),
    safetyRuleHash: String(d.safetyRuleHash || "").trim(),
    rulesFormat: String(d.rulesFormat || "md"),
    rulesContent: String(d.rulesContent || ""),
    title: String(d.title || "")
  };
}

function ensureCloudReadyError(e) {
  const msg = String((e && (e.message || e.errMsg)) || "");
  return msg || "Cloud unavailable";
}

/* =========================
 * Cloud upload helpers (REAL only)
 * ========================= */

function canUseWxCloudUpload() {
  return !!(wx.cloud && typeof wx.cloud.uploadFile === "function");
}

function extFromNameOrPath(nameOrPath) {
  const s = String(nameOrPath || "");
  const m = s.match(/\.([a-zA-Z0-9]+)$/);
  return m ? m[1].toLowerCase() : "";
}

async function uploadLocalFileToCloud(localPath, cloudPath) {
  // wx.cloud.uploadFile expects filePath
  const res = await wx.cloud.uploadFile({ cloudPath, filePath: localPath });
  const fileID = res && res.fileID ? String(res.fileID) : "";
  if (!fileID) throw new Error("uploadFile failed: missing fileID");
  return fileID;
}

// Upload signature (png) and return fileID
async function uploadSafetySignature(role, signatureLocalPath) {
  const ts = Date.now();
  const cloudPath = `uploads/safety_signatures/${role}/sig_${ts}.png`;
  return await uploadLocalFileToCloud(signatureLocalPath, cloudPath);
}

// Upload basic attachments (e.g., waybill[]) and return patched form
async function uploadBasicAttachments(role, form) {
  const f = { ...(form || {}) };

  // 目前 schema 只有 logistics 的 waybill attachments
  const list = Array.isArray(f.waybill) ? f.waybill.slice() : [];
  if (list.length === 0) return f;

  const patched = [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {};
    const url = String(it.url || "").trim();
    const name = String(it.name || `waybill_${Date.now()}_${i}`);
    const type = String(it.type || "file");

    // already uploaded?
    const existingFileId = String(it.fileId || it.fileID || "").trim();
    if (existingFileId) {
      patched.push({ ...it, fileId: existingFileId });
      continue;
    }

    if (!url) {
      // keep, let server validation handle if required
      patched.push({ ...it });
      continue;
    }

    const ext = extFromNameOrPath(name) || extFromNameOrPath(url) || "dat";
    const ts = Date.now();
    const cloudPath = `uploads/basic_attachments/${role}/waybill/${ts}_${i}.${ext}`;

    const fileId = await uploadLocalFileToCloud(url, cloudPath);

    // ✅ DB 只存 fileId + meta，不存 local url
    patched.push({
      name,
      type,
      fileId,
      url: ""  // 清空本機路徑，避免誤用
    });
  }

  f.waybill = patched;
  return f;
}

/* =========================
 * Submit helpers
 * ========================= */

async function submitBasicToDB(role) {
  const form0 = getLocalBasicDraft(role);
  if (!form0) throw new Error("Missing basic form draft");

  let form = form0;

  // ✅ REAL：先 upload attachments，再送 DB
  if (canUseWxCloudUpload()) {
    form = await uploadBasicAttachments(role, form0);
    // 回寫 draft，避免下一次又重傳
    wx.setStorageSync(keyBasicDraft(role), JSON.stringify(form));
  }

  const res = await callFunction({
    name: "basicSubmit",
    data: { role, form, ts: Date.now() }
  });

  const id = res && res.id ? String(res.id) : "";
  if (!id) throw new Error("basicSubmit failed: missing id");
  return id;
}

/** 若 draft 缺 version/hash，直接向雲端拿最新 active 規則補齊 */
async function ensureSafetyRuleMeta(role, draft) {
  const cur = draft || {};
  const hasMeta = !!(cur.safetyRuleVersionId && cur.safetyRuleHash);
  if (hasMeta) return cur;

  const r = await callFunction({
    name: "safetyGetContent",
    data: { role, lang: String(wx.getStorageSync("lang") || "eng") }
  });

  const safetyRuleVersionId = String((r && r.safetyRuleVersionId) || "").trim();
  const safetyRuleHash = String((r && r.safetyRuleHash) || "").trim();

  if (!safetyRuleVersionId || !safetyRuleHash) throw new Error("Safety rule not published yet");

  const patched = {
    ...cur,
    safetyRuleVersionId,
    safetyRuleHash,
    rulesFormat: String((r && r.rulesFormat) || cur.rulesFormat || "md"),
    rulesContent: String((r && r.rulesContent) || cur.rulesContent || ""),
    title: String((r && r.title) || cur.title || "")
  };

  wx.setStorageSync(keySafetyDraft(role), JSON.stringify({
    hasRead: !!patched.hasRead,
    agreeChecked: !!patched.agreeChecked,
    signaturePath: patched.signaturePath,

    safetyRuleVersionId: patched.safetyRuleVersionId,
    safetyRuleHash: patched.safetyRuleHash,
    rulesFormat: patched.rulesFormat,
    rulesContent: patched.rulesContent,
    title: patched.title
  }));

  return patched;
}

async function submitSafetyToDB(role) {
  let d = getLocalSafetyDraft(role);
  if (!d) throw new Error("Missing safety agreement draft");

  if (!d.hasRead || !d.agreeChecked) throw new Error("Safety agreement not completed");
  if (!d.signaturePath) throw new Error("Missing signature");

  d = await ensureSafetyRuleMeta(role, d);

  // ✅ REAL：先 upload signature -> fileID；FAKE：用 local path
  let signatureFileId = "";
  let signatureLocalPath = d.signaturePath;

  if (canUseWxCloudUpload()) {
    signatureFileId = await uploadSafetySignature(role, d.signaturePath);
    signatureLocalPath = ""; // 既然已上傳，就不要再送 localPath
    // 回寫 draft，避免下次又上傳（你也可以加 fileId 欄位，但目前 draft schema 未定）
  }

  const res = await callFunction({
    name: "safetySubmit",
    data: {
      role,
      safetyRuleVersionId: d.safetyRuleVersionId,
      safetyRuleHash: d.safetyRuleHash,
      rulesFormat: d.rulesFormat,
      rulesContent: d.rulesContent,
      title: d.title,

      signatureFileId,
      signatureLocalPath
    }
  });

  const id = res && res.id ? String(res.id) : "";
  if (!id) throw new Error("safetySubmit failed: missing id");
  return id;
}

Page({
  data: {
    role: "logistics",
    i18n: buildI18n("onboarding"),
    common: buildI18n("common"),

    basicDone: false,
    safetyDone: false,
    canSubmit: false,

    isExistingEvent: false,
    eventId: "",
    eventStatus: "",

    canShowSubmit: true,
    submitText: "",
    canCancelEntry: false,

    submitBtnFontSize: 46,
    cancelEntryBtnFontSize: 40,

    _navigatingToChild: false,
    _submitted: false,
    _submittingFinal: false
  },

  onLoad(options) {
    const role = options.role || "logistics";
    const isNew = String(options.new || "") === "1";
    const eventId = String(options.eventId || "").trim();

    const i18n = buildI18n("onboarding");
    const common = buildI18n("common");

    const isExistingEvent = !!eventId;
    const { submitText, submitBtnFontSize, cancelEntryBtnFontSize } = computeBtnState(isExistingEvent, i18n);

    if (eventId) {
      this.setData({
        role, i18n, common,
        isExistingEvent: true,
        eventId,
        submitText,
        submitBtnFontSize,
        cancelEntryBtnFontSize,
        canShowSubmit: true
      });
      return;
    }

    // ✅ new flow: only when user explicitly started a new event
    if (isNew) clearDraftByRole(role);

    this.setData({
      role, i18n, common,
      isExistingEvent: false,
      eventId: "",
      eventStatus: "",
      submitText,
      submitBtnFontSize,
      cancelEntryBtnFontSize,
      canShowSubmit: true,
      canCancelEntry: false
    });
  },

  async onShow() {
    const i18n = buildI18n("onboarding");
    const common = buildI18n("common");

    const { submitText, submitBtnFontSize, cancelEntryBtnFontSize } =
      computeBtnState(this.data.isExistingEvent, i18n);

    this.setData({
      i18n,
      common,
      _navigatingToChild: false,
      submitText,
      submitBtnFontSize,
      cancelEntryBtnFontSize
    });

    if (this.data.isExistingEvent) {
      await this.refreshExistingEvent();
    } else {
      this.refreshState();
    }
  },

  onHide() {
    if (this.data.isExistingEvent) return;
    if (!this.data._navigatingToChild && !this.data._submitted) {
      // user abandoned the new event
      clearDraftByRole(this.data.role);
    }
  },

  onUnload() {
    if (this.data.isExistingEvent) return;
    if (!this.data._navigatingToChild && !this.data._submitted) {
      clearDraftByRole(this.data.role);
    }
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    const i18n = buildI18n("onboarding");
    const common = buildI18n("common");

    const { submitText, submitBtnFontSize, cancelEntryBtnFontSize } =
      computeBtnState(this.data.isExistingEvent, i18n);

    this.setData({
      i18n,
      common,
      submitText,
      submitBtnFontSize,
      cancelEntryBtnFontSize
    });

    if (this.data.isExistingEvent) {
      this.refreshExistingEvent();
    } else {
      this.refreshState();
    }
  },

  onLogout() {},

  refreshState() {
    const role = this.data.role;
    const basicDone = !!wx.getStorageSync(keyBasicDone(role));
    const safetyDone = !!wx.getStorageSync(keySafetyDone(role));

    this.setData({
      basicDone,
      safetyDone,
      canSubmit: basicDone && safetyDone,
      canShowSubmit: true,
      canCancelEntry: false
    });
  },

  async refreshExistingEvent() {
    try {
      const role = this.data.role;

      const res = await callFunction({
        name: "eventGet",
        data: { role, eventId: this.data.eventId }
      });

      const ev = res && res.event;
      const st = String((ev && ev.status) || "");

      const canResubmit = (st === "entry_rejected");
      const canCancel = (st === "entry_pending" || st === "entry_rejected" || st === "submitted");

      this.setData({
        eventStatus: st,
        canCancelEntry: canCancel,
        canShowSubmit: canResubmit
      });

      if (!(st === "entry_pending" || st === "entry_rejected" || st === "submitted")) {
        this.setData({ basicDone: true, safetyDone: true, canSubmit: false });
        return;
      }

      const evBasicId = String((ev && ev.basicFormId) || "").trim();
      const evSafetyId = String((ev && ev.safetyAgreementId) || "").trim();

      const useBasicId = evBasicId;
      const useSafetyId = evSafetyId;

      let basicOk = false;
      let safetyOk = false;

      if (useBasicId) {
        try {
          const r = await callFunction({ name: "basicGet", data: { role, id: useBasicId } });
          const basic = (r && (r.basicForm || r.record)) || null;
          if (basic) {
            wx.setStorageSync(keyBasicDone(role), true);
            setBasicDraft(role, basic);
            basicOk = true;
          }
        } catch (e) {}
      }

      if (useSafetyId) {
        try {
          const r = await callFunction({ name: "safetyGet", data: { role, id: useSafetyId } });
          const safety = (r && (r.safetyAgreement || r.record)) || null;
          if (safety) {
            wx.setStorageSync(keySafetyDone(role), true);
            setSafetyDraft(role, safety);
            safetyOk = true;
          }
        } catch (e) {}
      }

      const doneBasic = basicOk || !!wx.getStorageSync(keyBasicDone(role));
      const doneSafety = safetyOk || !!wx.getStorageSync(keySafetyDone(role));

      this.setData({
        basicDone: doneBasic,
        safetyDone: doneSafety,
        canSubmit: canResubmit ? (doneBasic && doneSafety) : false
      });

    } catch (e) {
      wx.showToast({ title: e.message || "Load event failed", icon: "none" });
      this.setData({ canCancelEntry: false, canShowSubmit: false, canSubmit: false });
    }
  },

  goBasicForm() {
    this.setData({ _navigatingToChild: true });
    wx.navigateTo({ url: `/pages/basic_form/basic_form?role=${this.data.role}` });
  },

  goSafety() {
    this.setData({ _navigatingToChild: true });
    wx.navigateTo({ url: `/pages/safety_agreement/safety_agreement?role=${this.data.role}` });
  },

  async cancelEntry() {
    const i18n = this.data.i18n;

    wx.showModal({
      title: i18n.cancelConfirmTitle || "確認取消",
      content: i18n.cancelConfirmBody || "取消後將無法恢復，確定要取消入場申請嗎？",
      confirmText: i18n.confirm || "確定",
      cancelText: i18n.cancel || "返回",
      confirmColor: "#b42318",
      success: async (r) => {
        if (!r.confirm) return;

        try {
          await callFunction({
            name: "eventCancel",
            data: { role: this.data.role, eventId: this.data.eventId }
          });

          wx.showToast({ title: i18n.cancelledToast || "已取消", icon: "success" });
          backToEventsOrFallback(this.data.role);
        } catch (e) {
          wx.showToast({ title: e.message || "Cancel failed", icon: "none" });
        }
      }
    });
  },

  /**
   * ✅ FINAL SUBMIT
   * - Read drafts from local storage
   * - (REAL) upload files to cloud storage
   * - Submit basic + safety to DB (get ids)
   * - Create/resubmit event with those ids
   * - After success: keep drafts, only clear OB flags
   */
  async finalSubmit() {
    if (!this.data.canSubmit) return;
    if (this.data._submittingFinal) return;

    const role = this.data.role;
    const i18n = this.data.i18n || {};

    const basicDraft = getLocalBasicDraft(role);
    const safetyDraft = getLocalSafetyDraft(role);

    if (!basicDraft) {
      wx.showToast({ title: i18n.submitHint || "Incomplete", icon: "none" });
      return;
    }
    if (!safetyDraft || !safetyDraft.hasRead || !safetyDraft.agreeChecked || !safetyDraft.signaturePath) {
      wx.showToast({ title: i18n.submitHint || "Incomplete", icon: "none" });
      return;
    }

    this.setData({ _submittingFinal: true });

    try {
      const basicFormId = await submitBasicToDB(role);
      const safetyAgreementId = await submitSafetyToDB(role);

      wx.setStorageSync(keyBasicRecordId(role), basicFormId);
      wx.setStorageSync(keySafetyRecordId(role), safetyAgreementId);

      if (this.data.isExistingEvent) {
        await callFunction({
          name: "eventResubmit",
          data: { role, eventId: this.data.eventId, basicFormId, safetyAgreementId }
        });

        this.setData({ _submitted: true });
        clearOnboardingFlagsOnly(role);

        wx.showToast({ title: i18n.resubmitted || i18n.submitted || "Submitted", icon: "success" });
        backToEventsOrFallback(role);
        return;
      }

      await callFunction({
        name: "eventCreate",
        data: { role, basicFormId, safetyAgreementId }
      });

      this.setData({ _submitted: true });
      clearOnboardingFlagsOnly(role);

      wx.showToast({ title: i18n.submitted || "Submitted", icon: "success" });
      wx.redirectTo({ url: `/pages/events/events?role=${role}` });

    } catch (e) {
      wx.showToast({
        title: ensureCloudReadyError(e) || (i18n.errSubmitFail || "Submit failed"),
        icon: "none"
      });
    } finally {
      this.setData({ _submittingFinal: false });
    }
  }
});
