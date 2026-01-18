// miniprogram/pages/exit_form/exit_form.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { getExitSchema } = require("./schema");

function exitDraftKey(role, eventId) { return `EX_DRAFT_V1_${role}_${eventId}`; }
function exitDoneKey(role, eventId) { return `EX_DONE_V1_${role}_${eventId}`; }
function exitRecordIdKey(role, eventId) { return `EX_RECORD_ID_V1_${role}_${eventId}`; }

function safeTrim(v) { return String(v == null ? "" : v).trim(); }
function safeArr(x) { return Array.isArray(x) ? x : []; }

function normalizeDraftObject(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  if (parsed.form && typeof parsed.form === "object") return parsed.form;
  return parsed;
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

// ✅ 這是關鍵：把 schema field + i18n 組成可直接 render 的 fields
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

// ✅ schema-driven validate (front-end)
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
  }

  // required attachments
  for (const a of safeArr(schema && schema.attachments)) {
    if (!a || !a.key) continue;
    if (!a.required) continue;
    const arr = f[a.key];
    if (!Array.isArray(arr) || arr.length === 0) {
      const errKey = a.errKey;
      return (errKey && t[errKey]) || `Missing attachment: ${a.key}`;
    }
  }

  return "";
}

Page({
  data: {
    role: "logistics",
    eventId: "",
    i18n: buildI18n("exitForm"),

    // ✅ schema & render fields
    schema: null,
    schemaFields: [],
    attachmentsLabel: "",

    submitting: false,
    form: { attachments: [] }
  },

  _autosaveTimer: null,

  onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();

    const schema = getExitSchema(role);
    const i18n = buildI18n("exitForm");
    const defaultForm = buildDefaultForm(schema);
    const loaded = this.loadDraft(role, eventId, defaultForm);

    this.setData({
      role,
      eventId,
      i18n,
      schema,
      schemaFields: buildRenderFields(schema, i18n),
      attachmentsLabel: (i18n[(schema && schema.attachments && schema.attachments[0] && schema.attachments[0].labelKey) || "attachments"]) || (i18n.attachments || "Attachments"),
      form: { ...defaultForm, ...loaded }
    });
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
      attachmentsLabel: (i18n[(schema && schema.attachments && schema.attachments[0] && schema.attachments[0].labelKey) || "attachments"]) || (i18n.attachments || "Attachments")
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

  onInput(e) {
    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;
    this.setData({ [`form.${k}`]: v });
    this.queueAutosave();
  },

  async pickImage() {
    try {
      const res = await wx.chooseMedia({ count: 9, mediaType: ["image"], sourceType: ["camera", "album"] });
      const files = (res.tempFiles || []).map((f, idx) => ({
        name: `exit-image-${Date.now()}-${idx + 1}`,
        type: "image",
        url: f.tempFilePath
      }));
      this.setData({ "form.attachments": (this.data.form.attachments || []).concat(files) });
      this.queueAutosave();
    } catch (e) {}
  },

  async pickFile() {
    try {
      const res = await wx.chooseMessageFile({ count: 9, type: "file" });
      const files = (res.tempFiles || []).map((f) => ({
        name: f.name || `exit-file-${Date.now()}`,
        type: "file",
        url: f.path
      }));
      this.setData({ "form.attachments": (this.data.form.attachments || []).concat(files) });
      this.queueAutosave();
    } catch (e) {}
  },

  removeFile(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const arr = (this.data.form.attachments || []).slice();
    if (idx >= 0 && idx < arr.length) arr.splice(idx, 1);
    this.setData({ "form.attachments": arr });
    this.queueAutosave();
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
      const payload = {
        role: this.data.role,
        eventId: this.data.eventId,
        form: this.data.form,
        ts: Date.now()
      };

      const res = await callFunction({ name: "exitFormSubmit", data: payload });

      wx.setStorageSync(exitDoneKey(this.data.role, this.data.eventId), true);
      if (res && res.id) wx.setStorageSync(exitRecordIdKey(this.data.role, this.data.eventId), res.id);

      this.saveDraftNow();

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
        this.setData({ form: { ...defaultForm } });
        this.clearDraft();
        wx.showToast({ title: i18n.resetDone || "Reset", icon: "success" });
      }
    });
  }
});
