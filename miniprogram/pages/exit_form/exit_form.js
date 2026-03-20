// miniprogram/pages/exit_form/exit_form.js
import { EXIT_SENDER_DEFAULTS_ZH } from "../../data/exit_defaults";
const { buildI18n } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const { getExitSchema } = require("./schema");

function exitDraftKey(role, eventId) { return `EX_DRAFT_V1_${role}_${eventId}`; }
function exitDoneKey(role, eventId) { return `EX_DONE_V1_${role}_${eventId}`; }
function exitRecordIdKey(role, eventId) { return `EX_RECORD_ID_V1_${role}_${eventId}`; }
function exitDirtyKey(eventId) { return `EX_DIRTY_EVT_V1_${eventId}`; }

function safeTrim(v) { return String(v == null ? "" : v).trim(); }
function safeArr(x) { return Array.isArray(x) ? x : []; }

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

  // ensure attachment keys exist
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

  // required fields
  for (const field of safeArr(schema && schema.fields)) {
    if (!field || !field.key) continue;
    if (!field.required) continue;
    if (!safeTrim(f[field.key])) {
      const errKey = field.errKey;
      return (errKey && t[errKey]) || `Missing field: ${field.key}`;
    }

    // phone strict check
    if (field.type === "phone") {
      if (!is11Digits(f[field.key])) return t.phoneInvalid || "Phone number must be 11 digits";
    }
  }

  // attachments: required + min/max
  const attArr = safeArr(f.attachments);
  if (attArr.length < 1) return t.errAttachments || "Please upload at least 1 attachment";
  if (attArr.length > 5) return t.errAttachmentsMax || "You can upload up to 5 attachments";

  return "";
}

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    eventId: "",
    i18n: buildI18n("exitForm"),

    schema: null,
    schemaFields: [],
    attachmentsLabel: "",

    submitting: false,
    form: { attachments: [] },

    // ✅ for red border validation
    fieldInvalid: {}
  },

  _autosaveTimer: null,

  onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();

    const schema = getExitSchema(role);
    const i18n = buildI18n("exitForm");
    const defaultForm = buildDefaultForm(schema);
    const loaded = this.loadDraft(role, eventId, defaultForm);

    // ✅ apply sender defaults only when empty (avoid overriding user edits)
    const merged = { ...defaultForm, ...loaded };
    Object.keys(EXIT_SENDER_DEFAULTS_ZH).forEach((k) => {
      if (!safeTrim(merged[k])) merged[k] = EXIT_SENDER_DEFAULTS_ZH[k];
    });

    this.setData({
      role,
      eventId,
      i18n,
      schema,
      schemaFields: buildRenderFields(schema, i18n),
      attachmentsLabel:
        (i18n[(schema && schema.attachments && schema.attachments[0] && schema.attachments[0].labelKey) || "attachments"]) ||
        (i18n.attachments || "Attachments"),
      form: merged,
      fieldInvalid: {}
    });

    // initial phone invalid state
    this.recomputeInvalidFlags(merged);
  },

  onShow() {
    this.refreshI18nAndSchema();
  },

  onHide() { this.saveDraftNow(); },
  onUnload() { this.saveDraftNow(); },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.refreshI18nAndSchema();
  },

  refreshI18nAndSchema() {
    const i18n = buildI18n("exitForm");
    const schema = getExitSchema(this.data.role);

    this.setData({
      i18n,
      schema,
      schemaFields: buildRenderFields(schema, i18n),
      attachmentsLabel:
        (i18n[(schema && schema.attachments && schema.attachments[0] && schema.attachments[0].labelKey) || "attachments"]) ||
        (i18n.attachments || "Attachments")
    });
  },

  onLogout() {},

  loadDraft(role, eventId, defaultForm) {
    try {
      const raw = wx.getStorageSync(exitDraftKey(role, eventId));
      if (!raw) return { ...defaultForm };

      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      const obj = normalizeDraftObject(parsed);

      return { ...defaultForm, ...(obj || {}) };
    } catch (e) {
      return { ...defaultForm };
    }
  },

  queueAutosave() {
    if (this._autosaveTimer) clearTimeout(this._autosaveTimer);
    this._autosaveTimer = setTimeout(() => {
      this.saveDraftNow();
      this._autosaveTimer = null;
    }, 600);
  },

  saveDraftNow() {
    try {
      const { role, eventId } = this.data;
      wx.setStorageSync(exitDraftKey(role, eventId), JSON.stringify(this.data.form || {}));
    } catch (e) {}
  },

  clearDraft() {
    try {
      wx.removeStorageSync(exitDraftKey(this.data.role, this.data.eventId));
    } catch (e) {}
  },

  recomputeInvalidFlags(form) {
    const invalid = { ...(this.data.fieldInvalid || {}) };

    // only validate phone fields
    ["senderPhone", "receiverPhone"].forEach((k) => {
      if (!(k in (form || {}))) return;
      const v = safeTrim(form[k]);
      invalid[k] = !!v && !is11Digits(v);
    });

    this.setData({ fieldInvalid: invalid });
  },

  onInput(e) {
    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;

    const nextForm = { ...(this.data.form || {}), [k]: v };
    this.setData({ [`form.${k}`]: v });

    // realtime phone invalid
    this.recomputeInvalidFlags(nextForm);
    this.queueAutosave();
  },

  getRemainingSlots() {
    const cur = safeArr(this.data.form && this.data.form.attachments);
    return Math.max(0, 5 - cur.length);
  },

  async pickImage() {
    const remain = this.getRemainingSlots();
    if (remain <= 0) {
      wx.showToast({ title: this.data.i18n.errAttachmentsMax || "Up to 5 files", icon: "none" });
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

      this.setData({ "form.attachments": safeArr(this.data.form.attachments).concat(files) });
      this.queueAutosave();
    } catch (e) {}
  },

  async pickFile() {
    const remain = this.getRemainingSlots();
    if (remain <= 0) {
      wx.showToast({ title: this.data.i18n.errAttachmentsMax || "Up to 5 files", icon: "none" });
      return;
    }

    try {
      const res = await wx.chooseMessageFile({ count: remain, type: "file" });

      const files = (res.tempFiles || []).slice(0, remain).map((f) => ({
        name: f.name || `exit-file-${Date.now()}`,
        type: "file",
        url: f.path
      }));

      this.setData({ "form.attachments": safeArr(this.data.form.attachments).concat(files) });
      this.queueAutosave();
    } catch (e) {}
  },

  removeFile(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const arr = safeArr(this.data.form.attachments).slice();
    if (idx >= 0 && idx < arr.length) arr.splice(idx, 1);
    this.setData({ "form.attachments": arr });
    this.queueAutosave();
  },

  previewFile(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const files = safeArr(this.data.form.attachments);
    const f = files[idx];
    if (!f || !f.url) return;

    const url = String(f.url || "");
    const isLocal = url.startsWith("wxfile://") || url.startsWith("/") || url.startsWith("file://") || url.indexOf(":\\") > 0;

    if (f.type === "image") {
      const imgs = files.filter(x => x && x.type === "image" && x.url).map(x => x.url);
      wx.previewImage({
        current: f.url,
        urls: imgs.length ? imgs : [f.url]
      });
      return;
    }

    if (!isLocal) {
      wx.showToast({ title: this.data.i18n.previewNotSupported || "Preview not supported", icon: "none" });
      return;
    }

    wx.openDocument({
      filePath: f.url,
      showMenu: true,
      fail: () => wx.showToast({ title: this.data.i18n.previewNotSupported || "Preview not supported", icon: "none" })
    });
  },

  async submit() {
    if (this.data.submitting) return;
    if (this.data.role !== "logistics") return;

    const err = validateByExitSchema(this.data.schema, this.data.form, this.data.i18n);
    if (err) {
      wx.showToast({ title: err, icon: "none" });
      return;
    }

    this.setData({ submitting: true });
    try {
      // ✅ align with basic_form:
      // only save local draft + mark as done
      this.saveDraftNow();

      wx.setStorageSync(exitDoneKey(this.data.role, this.data.eventId), true);
      wx.removeStorageSync(exitRecordIdKey(this.data.role, this.data.eventId));

      if (this.data.eventId) {
        wx.setStorageSync(exitDirtyKey(this.data.eventId), true);
      }

      wx.showToast({ title: this.data.i18n.savedOk || "Saved", icon: "success" });
      setTimeout(() => wx.navigateBack({ delta: 1 }), 300);
    } catch (e) {
      wx.showToast({ title: e.message || "Submit failed", icon: "none" });
    } finally {
      this.setData({ submitting: false });
    }
  },

  resetPage() {
    const i18n = this.data.i18n || {};
    wx.showModal({
      title: i18n.resetTitle || "Reset",
      content: i18n.resetConfirm || "Reset all fields on this page?",
      confirmText: i18n.resetOk || "Reset",
      cancelText: i18n.resetCancel || "Cancel",
      success: (res) => {
        if (!res.confirm) return;

        const defaultForm = buildDefaultForm(this.data.schema);

        // keep sender defaults on reset
        const merged = { ...defaultForm };
        Object.keys(EXIT_SENDER_DEFAULTS_ZH).forEach((k) => {
          merged[k] = EXIT_SENDER_DEFAULTS_ZH[k];
        });

        this.setData({ form: merged, fieldInvalid: {} });
        this.clearDraft();
        this.recomputeInvalidFlags(merged);

        wx.removeStorageSync(exitDoneKey(this.data.role, this.data.eventId));
        wx.removeStorageSync(exitRecordIdKey(this.data.role, this.data.eventId));
        if (this.data.eventId) wx.removeStorageSync(exitDirtyKey(this.data.eventId));

        wx.showToast({ title: i18n.resetDone || "Reset", icon: "success" });
      }
    });
  }
});
