// miniprogram/pages/onboarding/onboarding.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

/* =========================
 * Storage keys (event-scoped for existing event)
 * ========================= */
function keyBasicDone(role, eventId) {
  return eventId ? `OB_BASIC_DONE_EVT_V1_${eventId}` : `OB_BASIC_DONE_V1_${role}`;
}
function keySafetyDone(role, eventId) {
  return eventId ? `OB_SAFETY_DONE_EVT_V1_${eventId}` : `OB_SAFETY_DONE_V1_${role}`;
}
function keyBasicRecordId(role, eventId) {
  return eventId ? `OB_BASIC_RECORD_ID_EVT_V1_${eventId}` : `OB_BASIC_RECORD_ID_V1_${role}`;
}
function keySafetyRecordId(role, eventId) {
  return eventId ? `OB_SAFETY_RECORD_ID_EVT_V1_${eventId}` : `OB_SAFETY_RECORD_ID_V1_${role}`;
}

function keyBasicDraft(role, eventId) {
  return eventId ? `BF_DRAFT_EVT_V1_${eventId}` : `BF_DRAFT_V1_${role}`;
}
function keySafetyDraft(role, eventId) {
  return eventId ? `SA_DRAFT_EVT_V1_${eventId}` : `SA_DRAFT_V1_${role}`;
}

// ✅ dirty flags: only set when user pressed "submit" on basic/safety page (meaning committed locally)
function keyBasicDirty(eventId) { return `BF_DIRTY_EVT_V1_${eventId}`; }
function keySafetyDirty(eventId) { return `SA_DIRTY_EVT_V1_${eventId}`; }

function readJsonStorage(key) {
  const raw = wx.getStorageSync(key);
  if (!raw) return null;
  try { return (typeof raw === "string") ? JSON.parse(raw) : raw; } catch (_) { return null; }
}

function clearDraftByRole(role) {
  // ✅ new event reset only (role-scoped)
  wx.removeStorageSync(keyBasicDone(role, ""));
  wx.removeStorageSync(keySafetyDone(role, ""));
  wx.removeStorageSync(keyBasicRecordId(role, ""));
  wx.removeStorageSync(keySafetyRecordId(role, ""));
  wx.removeStorageSync(keyBasicDraft(role, ""));
  wx.removeStorageSync(keySafetyDraft(role, ""));
}

function clearOnboardingFlagsOnly(role, eventId) {
  // ✅ keep drafts (event-scoped or role-scoped)
  wx.removeStorageSync(keyBasicDone(role, eventId));
  wx.removeStorageSync(keySafetyDone(role, eventId));
  wx.removeStorageSync(keyBasicRecordId(role, eventId));
  wx.removeStorageSync(keySafetyRecordId(role, eventId));
}

/* =========================
 * Draft setters (from DB record -> local draft)
 * ========================= */
function setBasicDraft(role, eventId, basicFormRecord) {
  const form =
    (basicFormRecord && basicFormRecord.form && typeof basicFormRecord.form === "object")
      ? basicFormRecord.form
      : (basicFormRecord || {});
  wx.setStorageSync(keyBasicDraft(role, eventId), JSON.stringify(form));
}

function setSafetyDraft(role, eventId, safetyRecord) {
  const sigFileId =
    String(
      (safetyRecord && (
        safetyRecord.signatureFileId ||
        safetyRecord.signature_file_id ||
        (safetyRecord.signature && (
          safetyRecord.signature.fileId ||
          safetyRecord.signature.fileID ||
          safetyRecord.signature.value
        ))
      )) || ""
    ).trim();

  const signaturePath =
    String((safetyRecord && (safetyRecord.signaturePath || "")) || "").trim();

  wx.setStorageSync(keySafetyDraft(role, eventId), JSON.stringify({
    hasRead: true,
    agreeChecked: true,

    // ✅ 優先存 fileId，path 只留本機用
    signatureFileId: sigFileId,
    signaturePath: sigFileId ? "" : signaturePath,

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

/* =========================
 * UI helpers
 * ========================= */
function pickFontSizeByLen(text, rules, fallback) {
  const s = String(text || "");
  const n = s.length;
  for (const r of rules) if (n <= r.max) return r.size;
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

function ensureCloudReadyError(e) {
  const msg = String((e && (e.message || e.errMsg)) || "");
  return msg || "Cloud unavailable";
}

/* =========================
 * Local draft getters
 * ========================= */
function getLocalBasicDraft(role, eventId) {
  const d = readJsonStorage(keyBasicDraft(role, eventId));
  if (!d || typeof d !== "object") return null;
  return d;
}

function getLocalSafetyDraft(role, eventId) {
  const d = readJsonStorage(keySafetyDraft(role, eventId));
  if (!d || typeof d !== "object") return null;

  const docs = Array.isArray(d.docs) ? d.docs : [];
  const readMap = d.readMap || {};
  const computedHasRead = docs.length > 0 && docs.every((x) => x && x.docId && readMap[x.docId]);

  return {
    docs,
    readMap,
    bundleHash: String(d.bundleHash || "").trim(),

    hasRead: !!d.hasRead || computedHasRead,
    agreeChecked: !!d.agreeChecked,

    signatureFileId: String(d.signatureFileId || "").trim(),
    signaturePath: String(d.signaturePath || "").trim()
  };
}

/* =========================
 * Cloud upload helpers (REAL only)
 * ========================= */
function canUseWxCloudUpload() {
  const app = getApp();
  const useFake = !!(app && app.globalData && app.globalData.useFakeCloud);
  if (useFake) return false;
  return !!(wx.cloud && typeof wx.cloud.uploadFile === "function");
}

function extFromNameOrPath(nameOrPath) {
  const s = String(nameOrPath || "");
  const m = s.match(/\.([a-zA-Z0-9]+)$/);
  return m ? m[1].toLowerCase() : "";
}

function safeFileName(name) {
  return String(name || "file")
    .replace(/[^\w.\-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
}

async function uploadLocalFileToCloud(localPath, cloudPath) {
  const res = await wx.cloud.uploadFile({ cloudPath, filePath: localPath });
  const fileID = res && res.fileID ? String(res.fileID) : "";
  if (!fileID) throw new Error("uploadFile failed: missing fileID");
  return fileID;
}

async function uploadSafetySignature(role, eventId, openid, signatureLocalPath) {
  const ts = Date.now();
  const r = String(role || "unknown").trim();
  const eid = String(eventId || "NO_EVENT").trim();
  const oid = String(openid || "NO_OPENID").trim();

  const cloudPath = `user/safety_signatures/${r}/${eid}/${oid}_${ts}.png`;
  return await uploadLocalFileToCloud(signatureLocalPath, cloudPath);
}

async function uploadBasicAttachments(role, eventId, openid, form) {
  const f = { ...(form || {}) };

  // 目前 schema 只有 logistics: waybill
  const list = Array.isArray(f.waybill) ? f.waybill.slice() : [];
  if (list.length === 0) return f;

  const r = String(role || "unknown").trim();
  const eid = String(eventId || "NO_EVENT").trim();
  const oid = String(openid || "NO_OPENID").trim();

  const patched = [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {};
    const url = String(it.url || "").trim();
    const name = String(it.name || `waybill_${Date.now()}_${i}`);
    const type = String(it.type || "file");

    const existingFileId = String(it.fileId || it.fileID || "").trim();
    if (existingFileId) {
      patched.push({ ...it, fileId: existingFileId });
      continue;
    }

    if (!url) {
      patched.push({ ...it });
      continue;
    }

    const ts = Date.now();
    const safeName = safeFileName(name) || `file_${ts}_${i}`;
    const cloudPath = `user/basic_attachments/${r}/${eid}/${oid}_${ts}_${safeName}`;

    const fileId = await uploadLocalFileToCloud(url, cloudPath);
    patched.push({
      name,
      type,
      fileId,
      url: ""
    });
  }

  f.waybill = patched;
  return f;
}

/* =========================
 * Submit helpers
 * ========================= */
async function submitBasicToDB(role, eventId, openid) {
  const form0 = getLocalBasicDraft(role, eventId);
  if (!form0) throw new Error("Missing basic form draft");

  let form = form0;

  if (canUseWxCloudUpload()) {
    form = await uploadBasicAttachments(role, eventId, openid, form0);
    wx.setStorageSync(keyBasicDraft(role, eventId), JSON.stringify(form));
  }

  const res = await callFunction({
    name: "basicSubmit",
    data: { role, form, ts: Date.now() }
  });

  const id = res && res.id ? String(res.id) : "";
  if (!id) throw new Error("basicSubmit failed: missing id");
  return id;
}

async function submitSafetyToDB(role, eventId, openid) {
  let d = getLocalSafetyDraft(role, eventId);
  if (!d) throw new Error("Missing safety agreement draft");
  if (!d.hasRead || !d.agreeChecked) throw new Error("Safety agreement not completed");

  const docs = Array.isArray(d.docs) ? d.docs : [];
  const hasDocs = docs.length > 0;
  const bundleHash = String(d.bundleHash || "").trim();

  const signatureFileIdFromDraft = String(d.signatureFileId || "").trim();
  const signaturePath = String(d.signaturePath || "").trim();
  if (!signatureFileIdFromDraft && !signaturePath) throw new Error("Missing signature");

  let signatureFileId = signatureFileIdFromDraft;
  let signatureLocalPath = signaturePath;

  // 若 draft 裡其實存的是 cloud fileID，就直接沿用
  if (!signatureFileId && /^cloud:\/\//.test(signatureLocalPath)) {
    signatureFileId = signatureLocalPath;
    signatureLocalPath = "";
  }

  // REAL：只有本地檔才需要上傳
  if (canUseWxCloudUpload() && signatureLocalPath) {
    const looksLocal =
      signatureLocalPath.startsWith("wxfile://") ||
      signatureLocalPath.startsWith("/") ||
      signatureLocalPath.indexOf("tmp") >= 0 ||
      signatureLocalPath.indexOf(wx.env.USER_DATA_PATH) === 0;

    if (!looksLocal) {
      throw new Error("Signature file is not a local file path; please re-sign.");
    }

    signatureFileId = await uploadSafetySignature(role, eventId, openid, signatureLocalPath);
    signatureLocalPath = "";

    // 回寫 draft：之後若再次提交，就不必重傳
    wx.setStorageSync(keySafetyDraft(role, eventId), JSON.stringify({
      ...d,
      signatureFileId,
      signaturePath: ""
    }));
  }

  const lang = String(wx.getStorageSync("lang") || "eng").trim() || "eng";

  // ✅ 沒有安全文件時：只提交簽名，不要求 bundle/docs
  const payload = {
    role,
    signatureFileId,
    signatureLocalPath
  };

  if (hasDocs) {
    if (!bundleHash) throw new Error("Safety rule not published yet");

    const docsSnapshot = docs.map((x) => ({
      docId: String(x.docId || "").trim(),
      versionId: String(x.versionId || "").trim(),
      fileHash: String(x.fileHash || "").trim(),
      lang
    })).filter((x) => x.docId && x.versionId);

    if (!docsSnapshot.length) throw new Error("Safety rule not published yet");

    payload.bundleHash = bundleHash;
    payload.lang = lang;
    payload.docs = docsSnapshot;
  } else {
    payload.bundleHash = "";
    payload.lang = lang;
    payload.docs = [];
  }

  const res = await callFunction({
    name: "safetySubmit",
    data: payload
  });

  const id = res && res.id ? String(res.id) : "";
  if (!id) throw new Error("safetySubmit failed: missing id");
  return id;
}

/* =========================
 * Page
 * ========================= */
Page({
  data: {
    topbarHeightPx: 98,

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
    const { submitText, submitBtnFontSize, cancelEntryBtnFontSize } =
      computeBtnState(isExistingEvent, i18n);

    if (isExistingEvent) {
      this.setData({
        role, i18n, common,
        isExistingEvent: true,
        eventId,
        submitText, submitBtnFontSize, cancelEntryBtnFontSize,
        canShowSubmit: true
      });
      return;
    }

    if (isNew) clearDraftByRole(role);

    this.setData({
      role, i18n, common,
      isExistingEvent: false,
      eventId: "",
      eventStatus: "",
      submitText, submitBtnFontSize, cancelEntryBtnFontSize,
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
      i18n, common,
      _navigatingToChild: false,
      submitText, submitBtnFontSize, cancelEntryBtnFontSize
    });

    if (this.data.isExistingEvent) await this.refreshExistingEvent();
    else this.refreshState();
  },

  onHide() {
    if (this.data.isExistingEvent) return;
    if (!this.data._navigatingToChild && !this.data._submitted) clearDraftByRole(this.data.role);
  },

  onUnload() {
    if (this.data.isExistingEvent) return;
    if (!this.data._navigatingToChild && !this.data._submitted) clearDraftByRole(this.data.role);
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    const i18n = buildI18n("onboarding");
    const common = buildI18n("common");
    const { submitText, submitBtnFontSize, cancelEntryBtnFontSize } =
      computeBtnState(this.data.isExistingEvent, i18n);

    this.setData({ i18n, common, submitText, submitBtnFontSize, cancelEntryBtnFontSize });

    if (this.data.isExistingEvent) this.refreshExistingEvent();
    else this.refreshState();
  },

  onLogout() {},

  refreshState() {
    const role = this.data.role;
    const basicDone = !!wx.getStorageSync(keyBasicDone(role, ""));
    const safetyDone = !!wx.getStorageSync(keySafetyDone(role, ""));
    this.setData({
      basicDone, safetyDone,
      canSubmit: basicDone && safetyDone,
      canShowSubmit: true,
      canCancelEntry: false
    });
  },

  async refreshExistingEvent() {
    try {
      const role = this.data.role;
      const eventId = this.data.eventId;

      const res = await callFunction({ name: "eventGet", data: { role, eventId } });
      const ev = res && res.event;
      const st = String((ev && ev.status) || "");

      const canResubmit = (st === "entry_rejected");
      const canCancel = (st === "entry_pending" || st === "entry_rejected" || st === "submitted");

      this.setData({
        eventStatus: st,
        canCancelEntry: canCancel,
        canShowSubmit: canResubmit
      });

      // 不是 pending/rejected/submitted 就鎖住（只讀）
      if (!(st === "entry_pending" || st === "entry_rejected" || st === "submitted")) {
        this.setData({ basicDone: true, safetyDone: true, canSubmit: false });
        return;
      }

      const evBasicId = String((ev && ev.basicFormId) || "").trim();
      const evSafetyId = String((ev && ev.safetyAgreementId) || "").trim();

      // ✅ 只有在「沒有本地提交過的修改」時，才用 DB 覆寫本地 draft
      const basicDirty = !!wx.getStorageSync(keyBasicDirty(eventId));
      const safetyDirty = !!wx.getStorageSync(keySafetyDirty(eventId));

      let basicOk = false;
      let safetyOk = false;

      if (evBasicId) {
        if (!basicDirty) {
          try {
            const r = await callFunction({ name: "basicGet", data: { role, id: evBasicId } });
            const basic = (r && (r.basicForm || r.record)) || null;
            if (basic) {
              wx.setStorageSync(keyBasicRecordId(role, eventId), evBasicId);
              setBasicDraft(role, eventId, basic);
              wx.setStorageSync(keyBasicDone(role, eventId), true);
              basicOk = true;
            }
          } catch (_) {}
        } else {
          basicOk = !!getLocalBasicDraft(role, eventId);
          if (basicOk) wx.setStorageSync(keyBasicDone(role, eventId), true);
        }
      }

      if (evSafetyId) {
        if (!safetyDirty) {
          try {
            const r = await callFunction({ name: "safetyGet", data: { role, id: evSafetyId } });
            const safety = (r && (r.safetyAgreement || r.record)) || null;
            if (safety) {
              wx.setStorageSync(keySafetyRecordId(role, eventId), evSafetyId);
              setSafetyDraft(role, eventId, safety);
              wx.setStorageSync(keySafetyDone(role, eventId), true);
              safetyOk = true;
            }
          } catch (_) {}
        } else {
          safetyOk = !!getLocalSafetyDraft(role, eventId);
          if (safetyOk) wx.setStorageSync(keySafetyDone(role, eventId), true);
        }
      }

      const doneBasic = basicOk || !!wx.getStorageSync(keyBasicDone(role, eventId));
      const doneSafety = safetyOk || !!wx.getStorageSync(keySafetyDone(role, eventId));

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
    const role = this.data.role;

    if (this.data.isExistingEvent) {
      wx.navigateTo({
        url: `/pages/basic_form/basic_form?role=${role}&eventId=${this.data.eventId}&eventStatus=${this.data.eventStatus}`
      });
    } else {
      wx.navigateTo({ url: `/pages/basic_form/basic_form?role=${role}` });
    }
  },

  goSafety() {
    this.setData({ _navigatingToChild: true });

    const role = this.data.role;
    const eventId = String(this.data.eventId || "").trim();
    const st = String(this.data.eventStatus || "").trim();

    // ✅ existing event：entry_rejected 才允許修改；其他（pending/submitted）鎖定
    const readonly = !!eventId && (st !== "entry_rejected");
    const lock = readonly ? "1" : "0";

    const url =
      `/pages/safety_agreement/safety_agreement?role=${role}` +
      (eventId ? `&eventId=${eventId}` : "") +
      (st ? `&eventStatus=${encodeURIComponent(st)}` : "") +
      `&lock=${lock}`;

    wx.navigateTo({ url });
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

  async finalSubmit() {
    if (!this.data.canSubmit) return;
    if (this.data._submittingFinal) return;

    const role = this.data.role;
    const i18n = this.data.i18n || {};
    const eventId = this.data.isExistingEvent ? this.data.eventId : "";

    const basicDraft = getLocalBasicDraft(role, eventId);
    const safetyDraft = getLocalSafetyDraft(role, eventId);

    if (!basicDraft) {
      wx.showToast({ title: i18n.submitHint || "Incomplete", icon: "none" });
      return;
    }

    // ✅ signatureFileId 或 signaturePath 任一存在即可
    const hasSignature = !!(safetyDraft && (safetyDraft.signatureFileId || safetyDraft.signaturePath));
    if (!safetyDraft || !safetyDraft.hasRead || !safetyDraft.agreeChecked || !hasSignature) {
      wx.showToast({ title: i18n.submitHint || "Incomplete", icon: "none" });
      return;
    }

    this.setData({ _submittingFinal: true });

    try {
      const app = getApp();
      const openid =
        String(
          (app && app.globalData && (
            app.globalData.openid ||
            app.globalData.userOpenid
          )) || ""
        ).trim();

      const basicFormId = await submitBasicToDB(role, eventId, openid);
      const safetyAgreementId = await submitSafetyToDB(role, eventId, openid);

      wx.setStorageSync(keyBasicRecordId(role, eventId), basicFormId);
      wx.setStorageSync(keySafetyRecordId(role, eventId), safetyAgreementId);

      if (this.data.isExistingEvent) {
        await callFunction({
          name: "eventResubmit",
          data: { role, eventId: this.data.eventId, basicFormId, safetyAgreementId }
        });

        this.setData({ _submitted: true });
        clearOnboardingFlagsOnly(role, eventId);

        wx.showToast({ title: i18n.resubmitted || i18n.submitted || "Submitted", icon: "success" });
        backToEventsOrFallback(role);
        return;
      }

      await callFunction({ name: "eventCreate", data: { role, basicFormId, safetyAgreementId } });

      this.setData({ _submitted: true });
      clearOnboardingFlagsOnly(role, "");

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
