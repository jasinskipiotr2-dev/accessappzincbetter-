// miniprogram/pages/exit_form/exit_form.js
import { callFunction } from "../../cloud/index";
import { EXIT_SENDER_DEFAULTS_ZH } from "../../data/exit_defaults";
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const { getExitSchema } = require("./schema");
const {
  readJsonStorage,
  writeJsonStorage,
  removeStorage,
  getTempUrlByFileId,
  downloadToTempFile,
  openDocumentFile,
  openImageUrl,
  inferFileExt,
  isImageExt
} = require("../../utils/draft-upload");

function exitDraftKey(role, eventId) {
  return `EX_DRAFT_V1_${role}_${eventId}`;
}

function exitDoneKey(role, eventId) {
  return `EX_DONE_V1_${role}_${eventId}`;
}

function exitRecordIdKey(role, eventId) {
  return `EX_RECORD_ID_V1_${role}_${eventId}`;
}

function exitDirtyKey(eventId) {
  return `EX_DIRTY_EVT_V1_${eventId}`;
}

function safeTrim(v) {
  return String(v == null ? "" : v).trim();
}

function safeArr(x) {
  return Array.isArray(x) ? x : [];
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

function normalizeDraftObject(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  if (parsed.form && typeof parsed.form === "object") return parsed.form;

  return parsed;
}

function is11Digits(s) {
  const v = String(s || "").trim();

  return /^\d{11}$/.test(v);
}

function buildDefaultForm(schema) {
  const form = { attachments: [] };
  const fields = safeArr(schema && schema.fields);

  fields.forEach((f) => {
    if (!f || !f.key) return;

    form[f.key] = "";
  });

  safeArr(schema && schema.attachments).forEach((a) => {
    if (!a || !a.key) return;
    if (!Array.isArray(form[a.key])) form[a.key] = [];
  });

  return form;
}

function buildRenderFields(schema, i18n) {
  const t = i18n || {};
  const fields = safeArr(schema && schema.fields);

  return fields.map((f) => ({
    key: f.key,
    type: f.type || "text",
    required: !!f.required,
    maxLen: f.maxLen,
    label: t[f.labelKey] || f.key,
    placeholder: t[f.placeholderKey] || ""
  }));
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

    if (field.type === "phone" && !is11Digits(f[field.key])) {
      return t.phoneInvalid || "Phone number must be 11 digits";
    }
  }

  const attArr = safeArr(f.attachments);

  if (attArr.length < 1) return t.errAttachments || "Please upload at least 1 attachment";
  if (attArr.length > 5) return t.errAttachmentsMax || "You can upload up to 5 attachments";

  return "";
}

function isCloudFileId(s) {
  return /^cloud:\/\//.test(String(s || "").trim());
}

function pickAttachmentPath(item) {
  const it = item || {};

  return String(
    it.url ||
    it.path ||
    it.tempFilePath ||
    it.localPath ||
    ""
  ).trim();
}

function pickAttachmentFileId(item) {
  const it = item || {};
  const direct = String(it.fileId || it.fileID || "").trim();

  if (direct) return direct;

  const url = String(it.url || "").trim();

  if (isCloudFileId(url)) return url;

  return "";
}

function pickAttachmentName(item, fallbackKey) {
  const it = item || {};

  return String(it.name || it.fileName || `${fallbackKey || "file"}-${Date.now()}`).trim();
}

function exitFormResSafe(res) {
  return (res && (res.exitForm || res.record)) || null;
}

function applySenderDefaults(form) {
  const merged = { ...(form || {}) };

  Object.keys(EXIT_SENDER_DEFAULTS_ZH).forEach((k) => {
    if (!safeTrim(merged[k])) {
      merged[k] = EXIT_SENDER_DEFAULTS_ZH[k];
    }
  });

  return merged;
}

function buildAttachmentsLabel(schema, i18n) {
  const attachments = schema && schema.attachments;
  const first = attachments && attachments[0];
  const labelKey = (first && first.labelKey) || "attachments";

  return i18n[labelKey] || i18n.attachments || "Attachments";
}

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    eventId: "",
    isExistingEvent: false,

    readOnly: false,
    showActions: true,

    i18n: buildI18n("exitForm"),

    canSwitchAdmin: false,
    appVersion: APP_VERSION,

    schema: null,
    schemaFields: [],
    attachmentsLabel: "",

    submitting: false,
    form: { attachments: [] },

    fieldInvalid: {}
  },

  _autosaveTimer: null,

  onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();
    const eventStatus = String(options.eventStatus || "").trim();
    const auth = wx.getStorageSync("auth");

    const isExistingEvent = !!eventId;
    const isRejectedEditable = eventStatus === "exit_rejected";
    const readOnly = isExistingEvent ? !isRejectedEditable : false;
    const showActions = !readOnly;

    const schema = getExitSchema(role);
    const i18n = buildI18n("exitForm");
    const defaultForm = buildDefaultForm(schema);
    const loaded = this.loadDraft(role, eventId, defaultForm);
    const merged = applySenderDefaults({ ...defaultForm, ...loaded });

    this.setData({
      role,
      eventId,
      eventStatus,
      isExistingEvent,
      readOnly,
      showActions,

      i18n,
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION,

      schema,
      schemaFields: buildRenderFields(schema, i18n),
      attachmentsLabel: buildAttachmentsLabel(schema, i18n),
      form: merged,
      fieldInvalid: {}
    });

    this.recomputeInvalidFlags(merged);
  },

  async onShow() {
    const auth = wx.getStorageSync("auth");

    this.setData({
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });

    this.refreshI18nAndSchema();

    if (this.data.isExistingEvent) {
      await this.hydrateSubmittedExitFormIfNeeded();
      return;
    }

    try {
      const schema = getExitSchema(this.data.role);
      const defaultForm = buildDefaultForm(schema);
      const loaded = this.loadDraft(this.data.role, this.data.eventId, defaultForm);
      const merged = applySenderDefaults({ ...defaultForm, ...loaded });

      this.setData({ form: merged }, () => {
        this.recomputeInvalidFlags(merged);
      });
    } catch (_) {}
  },

  onHide() {
    if (!this.data.readOnly) {
      this.saveDraftNow();
    }
  },

  onUnload() {
    if (!this.data.readOnly) {
      this.saveDraftNow();
    }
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

  onLangChange() {
    const auth = wx.getStorageSync("auth");

    this.setData({
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });

    this.refreshI18nAndSchema();
  },

  refreshI18nAndSchema() {
    const i18n = buildI18n("exitForm");
    const schema = getExitSchema(this.data.role);

    this.setData({
      i18n,
      schema,
      schemaFields: buildRenderFields(schema, i18n),
      attachmentsLabel: buildAttachmentsLabel(schema, i18n)
    });
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  loadDraft(role, eventId, defaultForm) {
    try {
      const parsed = readJsonStorage(exitDraftKey(role, eventId));

      if (!parsed) return { ...defaultForm };

      const obj = normalizeDraftObject(parsed);
      return { ...defaultForm, ...(obj || {}) };
    } catch (_) {
      return { ...defaultForm };
    }
  },

  async hydrateSubmittedExitFormIfNeeded() {
    const role = String(this.data.role || "").trim();
    const eventId = String(this.data.eventId || "").trim();

    if (!eventId) return;

    try {
      const evRes = await callFunction({
        name: "eventGet",
        data: { role, eventId }
      });

      const ev = evRes && evRes.event;
      const st = String((ev && ev.status) || "").trim();

      const isRejectedEditable = st === "exit_rejected";
      const readOnly = !!st && !isRejectedEditable;
      const showActions = !readOnly;

      this.setData({
        eventStatus: st,
        isExistingEvent: true,
        readOnly,
        showActions
      });

      const exitFormId = String((ev && ev.exitFormId) || "").trim();

      if (!exitFormId) {
        const schema = getExitSchema(role);
        const defaultForm = buildDefaultForm(schema);
        const loaded = this.loadDraft(role, eventId, defaultForm);
        const merged = applySenderDefaults({ ...defaultForm, ...loaded });

        this.setData({ form: merged }, () => {
          this.recomputeInvalidFlags(merged);
        });
        return;
      }

      const formRes = await callFunction({
        name: "exitFormGet",
        data: { role, id: exitFormId }
      });

      const exitForm = formRes && exitFormResSafe(formRes);
      const cloudForm =
        exitForm && exitForm.form && typeof exitForm.form === "object"
          ? exitForm.form
          : null;

      if (!cloudForm) return;

      const schema = getExitSchema(role);
      const defaultForm = buildDefaultForm(schema);
      const merged = applySenderDefaults({ ...defaultForm, ...cloudForm });

      writeJsonStorage(exitDraftKey(role, eventId), merged);

      this.setData({ form: merged }, () => {
        this.recomputeInvalidFlags(merged);
      });
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.i18n.loadFail || "Load failed",
        icon: "none"
      });
    }
  },

  queueAutosave() {
    if (this._autosaveTimer) {
      clearTimeout(this._autosaveTimer);
    }

    this._autosaveTimer = setTimeout(() => {
      this.saveDraftNow();
      this._autosaveTimer = null;
    }, 600);
  },

  saveDraftNow() {
    try {
      const { role, eventId } = this.data;

      writeJsonStorage(exitDraftKey(role, eventId), this.data.form || {});
    } catch (_) {}
  },

  clearDraft() {
    try {
      removeStorage(exitDraftKey(this.data.role, this.data.eventId));
    } catch (_) {}
  },

  recomputeInvalidFlags(form) {
    const invalid = { ...(this.data.fieldInvalid || {}) };

    ["senderPhone", "receiverPhone"].forEach((k) => {
      if (!(k in (form || {}))) return;

      const v = safeTrim(form[k]);
      invalid[k] = !!v && !is11Digits(v);
    });

    this.setData({ fieldInvalid: invalid });
  },

  onInput(e) {
    if (this.data.readOnly) return;

    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;

    const nextForm = { ...(this.data.form || {}), [k]: v };

    this.setData({
      [`form.${k}`]: v
    });

    this.recomputeInvalidFlags(nextForm);
    this.queueAutosave();
  },

  getRemainingSlots() {
    const cur = safeArr(this.data.form && this.data.form.attachments);

    return Math.max(0, 5 - cur.length);
  },

  async pickImage() {
    if (this.data.readOnly) return;

    const remain = this.getRemainingSlots();

    if (remain <= 0) {
      wx.showToast({
        title: this.data.i18n.errAttachmentsMax || "Up to 5 files",
        icon: "none"
      });
      return;
    }

    try {
      const res = await wx.chooseMedia({
        count: remain,
        mediaType: ["image"],
        sourceType: ["camera", "album"]
      });

      const files = (res.tempFiles || []).slice(0, remain).map((f, idx) => ({
        name: `exit-image-${Date.now()}-${idx + 1}`,
        type: "image",
        url: f.tempFilePath
      }));

      this.setData({
        "form.attachments": safeArr(this.data.form.attachments).concat(files)
      });

      this.queueAutosave();
    } catch (_) {}
  },

  async pickFile() {
    if (this.data.readOnly) return;

    const remain = this.getRemainingSlots();

    if (remain <= 0) {
      wx.showToast({
        title: this.data.i18n.errAttachmentsMax || "Up to 5 files",
        icon: "none"
      });
      return;
    }

    try {
      const res = await wx.chooseMessageFile({
        count: remain,
        type: "file"
      });

      const files = (res.tempFiles || []).slice(0, remain).map((f) => ({
        name: f.name || `exit-file-${Date.now()}`,
        type: "file",
        url: f.path
      }));

      this.setData({
        "form.attachments": safeArr(this.data.form.attachments).concat(files)
      });

      this.queueAutosave();
    } catch (_) {}
  },

  removeFile(e) {
    if (this.data.readOnly) return;

    const idx = Number(e.currentTarget.dataset.idx);
    const arr = safeArr(this.data.form.attachments).slice();

    if (idx >= 0 && idx < arr.length) {
      arr.splice(idx, 1);
    }

    this.setData({
      "form.attachments": arr
    });

    this.queueAutosave();
  },

  async previewFile(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const files = safeArr(this.data.form.attachments);
    const f = files[idx];

    if (!f) return;

    try {
      const fileId = pickAttachmentFileId(f);
      const localPath = pickAttachmentPath(f);
      const name = pickAttachmentName(f, "exit_file");
      const ext = inferFileExt(name || localPath || fileId);
      const isImage = String(f.type || "").trim() === "image" || isImageExt(ext);

      if (fileId) {
        const tempUrl = await getTempUrlByFileId(fileId);

        if (!tempUrl) {
          throw new Error(this.data.i18n.previewNotSupported || "Preview not supported");
        }

        if (isImage) {
          await openImageUrl(tempUrl, [tempUrl]);
          return;
        }

        const tempPath = await downloadToTempFile(tempUrl);
        await openDocumentFile(tempPath, ext || "");
        return;
      }

      if (localPath) {
        if (isImage) {
          const imgs = files
            .filter((x) => {
              const xPath = pickAttachmentPath(x);
              const xName = pickAttachmentName(x, "exit_file");
              const xExt = inferFileExt(xName || xPath);

              return x &&
                (String(x.type || "").trim() === "image" || isImageExt(xExt)) &&
                xPath;
            })
            .map((x) => pickAttachmentPath(x));

          await openImageUrl(localPath, imgs.length ? imgs : [localPath]);
          return;
        }

        await openDocumentFile(localPath, ext || "");
        return;
      }

      wx.showToast({
        title: this.data.i18n.previewNotSupported || "Preview not supported",
        icon: "none"
      });
    } catch (_) {
      wx.showToast({
        title: this.data.i18n.previewNotSupported || "Preview not supported",
        icon: "none"
      });
    }
  },

  async submit() {
    if (this.data.readOnly) return;
    if (this.data.submitting) return;
    if (this.data.role !== "logistics") return;

    const err = validateByExitSchema(this.data.schema, this.data.form, this.data.i18n);

    if (err) {
      wx.showToast({
        title: err,
        icon: "none"
      });
      return;
    }

    this.setData({ submitting: true });

    try {
      this.saveDraftNow();

      wx.setStorageSync(exitDoneKey(this.data.role, this.data.eventId), true);
      removeStorage(exitRecordIdKey(this.data.role, this.data.eventId));

      if (this.data.eventId) {
        wx.setStorageSync(exitDirtyKey(this.data.eventId), true);
      }

      wx.showToast({
        title: this.data.i18n.savedOk || "Saved",
        icon: "success"
      });

      setTimeout(() => {
        wx.navigateBack({ delta: 1 });
      }, 300);
    } catch (e) {
      wx.showToast({
        title: e.message || "Submit failed",
        icon: "none"
      });
    } finally {
      this.setData({ submitting: false });
    }
  },

  resetPage() {
    if (this.data.readOnly) return;

    const i18n = this.data.i18n || {};

    wx.showModal({
      title: i18n.resetTitle || "Reset",
      content: i18n.resetConfirm || "Reset all fields on this page?",
      confirmText: i18n.resetOk || "Reset",
      cancelText: i18n.resetCancel || "Cancel",
      success: (res) => {
        if (!res.confirm) return;

        const defaultForm = buildDefaultForm(this.data.schema);
        const merged = applySenderDefaults({ ...defaultForm });

        this.setData({
          form: merged,
          fieldInvalid: {}
        });

        this.clearDraft();
        this.recomputeInvalidFlags(merged);

        removeStorage(exitDoneKey(this.data.role, this.data.eventId));
        removeStorage(exitRecordIdKey(this.data.role, this.data.eventId));

        if (this.data.eventId) {
          removeStorage(exitDirtyKey(this.data.eventId));
        }

        wx.showToast({
          title: i18n.resetDone || "Reset",
          icon: "success"
        });
      }
    });
  }
});