// miniprogram/pages/offboarding/offboarding.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const { getExitSchema } = require("../exit_form/schema");

function exitDraftKey(role, eventId) { return `EX_DRAFT_V1_${role}_${eventId}`; }
function exitDoneKey(role, eventId) { return `EX_DONE_V1_${role}_${eventId}`; }
function exitRecordIdKey(role, eventId) { return `EX_RECORD_ID_V1_${role}_${eventId}`; }
function exitDirtyKey(eventId) { return `EX_DIRTY_EVT_V1_${eventId}`; }

// ✅ FIX: return to the existing events page in the stack (pop entry_info/offboarding)
// - If found "pages/events/events" in stack: navigateBack to it
// - Else: redirectTo events
function backToEventsOrFallback(role) {
  const pages = getCurrentPages() || [];
  if (pages.length >= 2) {
    // find the nearest events page in stack (from top-1 downward)
    for (let i = pages.length - 2; i >= 0; i--) {
      const p = pages[i];
      if (p && p.route === "pages/events/events") {
        const delta = (pages.length - 1) - i; // pop until that events page
        wx.navigateBack({ delta });
        return;
      }
    }
  }
  wx.redirectTo({ url: `/pages/events/events?role=${role}` });
}

function pickFontSizeByLen(text, rules, fallback) {
  const s = String(text || "");
  const n = s.length;
  for (const r of rules) {
    if (n <= r.max) return r.size;
  }
  return fallback;
}

function computeBtnState(i18n, status) {
  const submitText = (status === "exit_rejected")
    ? ((i18n && i18n.resubmit) || "Modify and resubmit")
    : ((i18n && i18n.submit) || "Submit for review");

  const cancelText = ((i18n && i18n.cancelExit) || "Cancel exit");

  const submitBtnFontSize = pickFontSizeByLen(
    submitText,
    [{ max: 6, size: 46 }, { max: 10, size: 40 }, { max: 14, size: 34 }, { max: 99, size: 30 }],
    30
  );

  const cancelExitBtnFontSize = pickFontSizeByLen(
    cancelText,
    [{ max: 6, size: 40 }, { max: 10, size: 36 }, { max: 14, size: 32 }, { max: 99, size: 30 }],
    30
  );

  return { submitText, submitBtnFontSize, cancelExitBtnFontSize };
}

function safeTrim(v) { return String(v == null ? "" : v).trim(); }
function safeArr(x) { return Array.isArray(x) ? x : []; }

function readJsonStorage(key) {
  const raw = wx.getStorageSync(key);
  if (!raw) return null;
  try { return (typeof raw === "string") ? JSON.parse(raw) : raw; } catch (_) { return null; }
}

function is11Digits(s) {
  const v = String(s || "").trim();
  return /^\d{11}$/.test(v);
}

function getLocalExitDraft(role, eventId) {
  const d = readJsonStorage(exitDraftKey(role, eventId));
  if (!d || typeof d !== "object") return null;
  return d;
}

function validateByExitSchema(schema, form, i18n) {
  const t = i18n || {};
  const f = form || {};

  for (const field of safeArr(schema && schema.fields)) {
    if (!field || !field.key) continue;
    if (!field.required) continue;

    if (!safeTrim(f[field.key])) {
      const errKey = field.errKey;
      return (errKey && t[errKey]) || `Missing field: ${field.key}`;
    }

    if (field.type === "phone") {
      if (!is11Digits(f[field.key])) return t.phoneInvalid || "Phone number must be 11 digits";
    }
  }

  const attArr = safeArr(f.attachments);
  if (attArr.length < 1) return t.errAttachments || "Please upload at least 1 attachment";
  if (attArr.length > 5) return t.errAttachmentsMax || "You can upload up to 5 attachments";

  return "";
}

function ensureCloudReadyError(e) {
  const msg = String((e && (e.message || e.errMsg)) || "");
  return msg || "Cloud unavailable";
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

async function uploadExitAttachments(role, eventId, openid, form) {
  const f = { ...(form || {}) };
  const list = Array.isArray(f.attachments) ? f.attachments.slice() : [];
  if (list.length === 0) return f;

  const r = String(role || "unknown").trim();
  const eid = String(eventId || "NO_EVENT").trim();
  const oid = String(openid || "NO_OPENID").trim();

  const patched = [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i] || {};
    const url = String(it.url || "").trim();
    const name = String(it.name || `exit_file_${Date.now()}_${i}`);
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
    const cloudPath = `user/exit_attachments/${r}/${eid}/${oid}_${ts}_${safeName}`;

    const fileId = await uploadLocalFileToCloud(url, cloudPath);
    patched.push({
      name,
      type,
      fileId,
      url: ""
    });
  }

  f.attachments = patched;
  return f;
}

async function submitExitFormToDB(role, eventId, openid, i18n) {
  const form0 = getLocalExitDraft(role, eventId);
  if (!form0) throw new Error("Missing exit form draft");

  const schema = getExitSchema(role);
  const err = validateByExitSchema(schema, form0, i18n);
  if (err) throw new Error(err);

  let form = form0;

  if (canUseWxCloudUpload()) {
    form = await uploadExitAttachments(role, eventId, openid, form0);
    wx.setStorageSync(exitDraftKey(role, eventId), JSON.stringify(form));
  }

  const res = await callFunction({
    name: "exitFormSubmit",
    data: { role, eventId, form, ts: Date.now() }
  });

  const id = res && res.id ? String(res.id) : "";
  if (!id) throw new Error("exitFormSubmit failed: missing id");
  return id;
}

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    eventId: "",

    i18n: buildI18n("offboarding"),
    common: buildI18n("common"),

    loading: false,
    event: null,
    eventStatus: "",

    // step
    exitDone: false,
    stepTitle: "",
    stepDesc: "",

    // actions
    canShowSubmit: false,
    canSubmit: false,
    submitText: "",
    submitHint: "",
    showPendingHint: false,
    canCancelExit: false,

    submitBtnFontSize: 46,
    cancelExitBtnFontSize: 40,
    finalSubmitting: false
  },

  onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();
    const i18n = buildI18n("offboarding");
    const common = buildI18n("common");
    const btnState = computeBtnState(i18n, "");
    this.setData({
      role,
      eventId,
      i18n,
      common,
      submitText: btnState.submitText,
      submitBtnFontSize: btnState.submitBtnFontSize,
      cancelExitBtnFontSize: btnState.cancelExitBtnFontSize
    });
    this.computeStepTexts();
  },

  onShow() {
    const i18n = buildI18n("offboarding");
    const common = buildI18n("common");
    const btnState = computeBtnState(i18n, this.data.eventStatus || "");
    this.setData({
      i18n,
      common,
      submitText: btnState.submitText,
      submitBtnFontSize: btnState.submitBtnFontSize,
      cancelExitBtnFontSize: btnState.cancelExitBtnFontSize
    });
    this.computeStepTexts();
    this.refresh();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    const i18n = buildI18n("offboarding");
    const common = buildI18n("common");
    const btnState = computeBtnState(i18n, this.data.eventStatus || "");
    this.setData({
      i18n,
      common,
      submitText: btnState.submitText,
      submitBtnFontSize: btnState.submitBtnFontSize,
      cancelExitBtnFontSize: btnState.cancelExitBtnFontSize
    });
    this.computeStepTexts();
    this.refresh();
  },

  onLogout() {},

  computeStepTexts() {
    const { role, i18n } = this.data;

    if (role === "logistics") {
      this.setData({
        stepTitle: i18n.stepExitFormTitle || "Waybill / Exit Form",
        stepDesc: i18n.stepExitFormDesc || "Fill out shipping / waybill information for exit."
      });
    } else {
      this.setData({
        stepTitle: i18n.stepNoNeedTitle || "No additional form",
        stepDesc: i18n.stepNoNeedDesc || "No exit form is required for your role."
      });
    }
  },

  readExitDoneLocal() {
    const { role, eventId } = this.data;
    if (!eventId) return false;

    if (role !== "logistics") return true; // supplier/visitor: always ok
    return !!wx.getStorageSync(exitDoneKey(role, eventId));
  },

  async refresh() {
    const { role, eventId } = this.data;
    if (!eventId) {
      this.setData({ event: null });
      return;
    }

    this.setData({ loading: true });
    try {
      const res = await callFunction({ name: "eventGet", data: { role, eventId } });
      const ev = res && res.event;
      if (!ev) {
        this.setData({ event: null });
        return;
      }

      const st = String(ev.status || "");
      const exitDone = this.readExitDoneLocal();

      // ✅ permission rules
      const canEdit = (st === "entry_approved" || st === "exit_rejected");
      const isPending = (st === "exit_pending");

      const canShowSubmit = canEdit;
      const canSubmit = canEdit && exitDone;

      const btnState = computeBtnState(this.data.i18n, st);

      const submitHint = (this.data.role === "logistics")
        ? (this.data.i18n.submitHintNeedExitForm || "Please complete the waybill form first.")
        : (this.data.i18n.submitHintGeneric || "Incomplete.");

      // ✅ cancel exit allowed in pending / rejected
      const canCancelExit = (st === "exit_pending" || st === "exit_rejected");

      this.setData({
        event: ev,
        eventStatus: st,
        exitDone,

        canShowSubmit,
        canSubmit,
        submitText: btnState.submitText,
        submitBtnFontSize: btnState.submitBtnFontSize,
        cancelExitBtnFontSize: btnState.cancelExitBtnFontSize,
        submitHint,

        showPendingHint: isPending,
        canCancelExit
      });

    } catch (e) {
      wx.showToast({ title: e.message || "Load failed", icon: "none" });
      this.setData({ event: null });
    } finally {
      this.setData({ loading: false });
    }
  },

  goExitForm() {
    const { role, eventId, eventStatus } = this.data;

    // supplier/visitor: no need
    if (role !== "logistics") {
      wx.showToast({ title: this.data.i18n.noNeedToast || "No form required", icon: "none" });
      return;
    }

    // pending: disable editing
    if (eventStatus === "exit_pending") {
      wx.showToast({ title: this.data.i18n.pendingNoEditToast || "Pending review. Editing is disabled.", icon: "none" });
      return;
    }

    wx.navigateTo({
      url: `/pages/exit_form/exit_form?role=${role}&eventId=${eventId}`
    });
  },

  async finalSubmit() {
    if (!this.data.canSubmit) return;
    if (this.data.finalSubmitting) return;

    const { role, eventId, eventStatus } = this.data;
    if (!(eventStatus === "entry_approved" || eventStatus === "exit_rejected")) return;

    this.setData({ finalSubmitting: true });

    try {
      const app = getApp();
      const openid =
        String(
          (app && app.globalData && (
            app.globalData.openid ||
            app.globalData.userOpenid
          )) || ""
        ).trim();

      const exitFormId = await submitExitFormToDB(role, eventId, openid, this.data.i18n);
      wx.setStorageSync(exitRecordIdKey(role, eventId), exitFormId);

      if (eventStatus === "exit_rejected") {
        await callFunction({
          name: "eventExitResubmit",
          data: { role, eventId, exitFormId }
        });
      } else {
        await callFunction({
          name: "eventExitSubmit",
          data: { role, eventId, exitFormId }
        });
      }

      wx.removeStorageSync(exitDirtyKey(eventId));
      wx.showToast({ title: this.data.i18n.submitted || "Submitted", icon: "success" });

      // ✅ keep exit draft, only clear dirty flag
      backToEventsOrFallback(role);

    } catch (e) {
      wx.showToast({
        title: ensureCloudReadyError(e) || (this.data.i18n.submitFailed || "Submit failed"),
        icon: "none"
      });
    } finally {
      this.setData({ finalSubmitting: false });
    }
  },

  cancelExit() {
    const i18n = this.data.i18n;
    wx.showModal({
      title: i18n.cancelConfirmTitle || "Confirm",
      content: i18n.cancelConfirmBody || "Cancel exit request and go back to entry approved?",
      confirmText: i18n.confirm || "Confirm",
      cancelText: i18n.cancel || "Back",
      confirmColor: "#b42318",
      success: async (r) => {
        if (!r.confirm) return;

        try {
          await callFunction({
            name: "eventExitCancel",
            data: { role: this.data.role, eventId: this.data.eventId }
          });

          wx.showToast({ title: i18n.cancelledToast || "Cancelled", icon: "success" });

          // ✅ 回到 entry_info（你規格）
          wx.redirectTo({
            url: `/pages/entry_info/entry_info?role=${this.data.role}&eventId=${this.data.eventId}`
          });

        } catch (e) {
          wx.showToast({ title: e.message || "Cancel failed", icon: "none" });
        }
      }
    });
  }
});
