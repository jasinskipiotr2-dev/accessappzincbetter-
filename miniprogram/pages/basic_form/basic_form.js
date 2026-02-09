// miniprogram/pages/basic_form/basic_form.js
const { buildI18n } = require("../../i18n/index");
const { getSchema } = require("./schema");

function safeTrim(v) { return String(v == null ? "" : v).trim(); }
function safeArr(x) { return Array.isArray(x) ? x : []; }

function draftKey(role, eventId) { return eventId ? `BF_DRAFT_EVT_V1_${eventId}` : `BF_DRAFT_V1_${role}`; }
function doneKey(role, eventId) { return eventId ? `OB_BASIC_DONE_EVT_V1_${eventId}` : `OB_BASIC_DONE_V1_${role}`; }
function recordIdKey(role, eventId) { return eventId ? `OB_BASIC_RECORD_ID_EVT_V1_${eventId}` : `OB_BASIC_RECORD_ID_V1_${role}`; }
function dirtyKey(eventId) { return `BF_DIRTY_EVT_V1_${eventId}`; }

function normalizeDraftObject(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  if (parsed.form && typeof parsed.form === "object") return parsed.form;
  return parsed;
}

function buildDefaultForm(schema) {
  const form = {};
  safeArr(schema && schema.fields).forEach((f) => { if (f && f.key) form[f.key] = ""; });
  safeArr(schema && schema.attachments).forEach((a) => {
    if (a && a.key && !Array.isArray(form[a.key])) form[a.key] = [];
  });
  return form;
}

function buildRenderFields(schema, i18n) {
  const t = i18n || {};
  return safeArr(schema && schema.fields).map((f) => ({
    key: f.key,
    type: f.type || "text",
    required: !!f.required,
    maxLen: f.maxLen,
    label: (f.labelKey && t[f.labelKey]) || f.key,
    placeholder: (f.placeholderKey && t[f.placeholderKey]) || "",
    options: safeArr(f.options).map((op) => ({
      value: op.value,
      label: (op.labelKey && t[op.labelKey]) || op.value
    }))
  }));
}

function buildAttachmentBlocks(schema, i18n) {
  const t = i18n || {};
  return safeArr(schema && schema.attachments).map((a) => ({
    key: a.key,
    required: !!a.required,
    label: (a.labelKey && t[a.labelKey]) || a.key,
    errKey: a.errKey || ""
  }));
}

function validateBySchema(schema, form, i18n) {
  const t = i18n || {};
  const f = form || {};

  for (const field of safeArr(schema && schema.fields)) {
    if (!field || !field.key || !field.required) continue;
    if (!safeTrim(f[field.key])) {
      const errKey = field.errKey;
      return (errKey && t[errKey]) || `Missing field: ${field.key}`;
    }
  }

  for (const a of safeArr(schema && schema.attachments)) {
    if (!a || !a.key || !a.required) continue;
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
    eventStatus: "",
    isExistingEvent: false,

    // UI states
    readOnly: false,     // existing event + not rejected => true
    showActions: true,   // only when editable

    i18n: buildI18n("basicForm"),
    submitting: false,

    schema: null,
    schemaFields: [],
    attachmentBlocks: [],
    form: {}
  },

  onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();
    const eventStatus = String(options.eventStatus || "").trim();

    const isExistingEvent = !!eventId;

    // ✅ existing event only editable when rejected
    const isRejectedEditable = (eventStatus === "entry_rejected");
    const readOnly = isExistingEvent ? !isRejectedEditable : false;
    const showActions = !readOnly;

    const i18n = buildI18n("basicForm");
    const schema = getSchema(role);

    const defaultForm = buildDefaultForm(schema);
    const loaded = this.loadDraft(role, eventId, defaultForm);

    this.setData({
      role,
      eventId,
      eventStatus,
      isExistingEvent,
      readOnly,
      showActions,

      i18n,
      schema,
      schemaFields: buildRenderFields(schema, i18n),
      attachmentBlocks: buildAttachmentBlocks(schema, i18n),
      form: { ...defaultForm, ...loaded }
    });
  },

  onShow() {
    this.refreshI18nAndSchema();

    // ✅ 每次進入都從 storage 讀一次（radio / loadType 回填）
    try {
      const schema = getSchema(this.data.role);
      const defaultForm = buildDefaultForm(schema);
      const loaded = this.loadDraft(this.data.role, this.data.eventId, defaultForm);
      this.setData({ form: { ...defaultForm, ...loaded } });
    } catch (_) {}
  },

  onHide() {
    // ✅ existing event 不 autosave，避免未提交就覆寫
    if (!this.data.isExistingEvent) this.saveDraftNow();
  },
  onUnload() {
    if (!this.data.isExistingEvent) this.saveDraftNow();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.refreshI18nAndSchema();
  },

  refreshI18nAndSchema() {
    const i18n = buildI18n("basicForm");
    const schema = getSchema(this.data.role);
    this.setData({
      i18n,
      schema,
      schemaFields: buildRenderFields(schema, i18n),
      attachmentBlocks: buildAttachmentBlocks(schema, i18n)
    });
  },

  onLogout() {},

  loadDraft(role, eventId, defaultForm) {
    try {
      const raw = wx.getStorageSync(draftKey(role, eventId));
      if (!raw) return { ...defaultForm };
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      const obj = normalizeDraftObject(parsed);
      return { ...defaultForm, ...(obj || {}) };
    } catch (_) {
      return { ...defaultForm };
    }
  },

  saveDraftNow() {
    try {
      wx.setStorageSync(draftKey(this.data.role, this.data.eventId), JSON.stringify(this.data.form || {}));
    } catch (_) {}
  },

  clearDraft() {
    try {
      wx.removeStorageSync(draftKey(this.data.role, this.data.eventId));
    } catch (_) {}
  },

  onInput(e) {
    if (this.data.readOnly) return;
    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;
    this.setData({ [`form.${k}`]: v });
  },

  onRadioChange(e) {
    if (this.data.readOnly) return;
    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;
    this.setData({ [`form.${k}`]: v });
  },

  async pickAttachmentImage(e) {
    if (this.data.readOnly) return;
    const k = e.currentTarget.dataset.k;
    if (!k) return;

    try {
      const res = await wx.chooseMedia({
        count: 9,
        mediaType: ["image"],
        sourceType: ["camera", "album"]
      });

      const files = (res.tempFiles || []).map((f, idx) => ({
        name: `${k}-image-${Date.now()}-${idx + 1}`,
        type: "image",
        url: f.tempFilePath
      }));

      const cur = safeArr(this.data.form && this.data.form[k]);
      this.setData({ [`form.${k}`]: cur.concat(files) });
    } catch (_) {}
  },

  async pickAttachmentFile(e) {
    if (this.data.readOnly) return;
    const k = e.currentTarget.dataset.k;
    if (!k) return;

    try {
      const res = await wx.chooseMessageFile({ count: 9, type: "file" });

      const files = (res.tempFiles || []).map((f) => ({
        name: f.name || `${k}-file-${Date.now()}`,
        type: "file",
        url: f.path
      }));

      const cur = safeArr(this.data.form && this.data.form[k]);
      this.setData({ [`form.${k}`]: cur.concat(files) });
    } catch (_) {}
  },

  removeAttachment(e) {
    if (this.data.readOnly) return;

    const k = e.currentTarget.dataset.k;
    const idx = Number(e.currentTarget.dataset.idx);

    const arr = safeArr(this.data.form && this.data.form[k]).slice();
    if (idx >= 0 && idx < arr.length) arr.splice(idx, 1);

    this.setData({ [`form.${k}`]: arr });
  },

  validate() {
    return validateBySchema(this.data.schema, this.data.form, this.data.i18n) || "";
  },

  async submit() {
    if (this.data.readOnly) return;
    if (this.data.submitting) return;

    const err = this.validate();
    if (err) {
      wx.showToast({ title: err, icon: "none" });
      return;
    }

    this.setData({ submitting: true });

    try {
      // ✅ 只有按 submit 才落盤（existing event 的需求）
      this.saveDraftNow();

      // ✅ mark onboarding done
      wx.setStorageSync(doneKey(this.data.role, this.data.eventId), true);
      wx.removeStorageSync(recordIdKey(this.data.role, this.data.eventId));

      // ✅ existing event: mark dirty so onboarding won't overwrite from DB
      if (this.data.isExistingEvent && this.data.eventId) {
        wx.setStorageSync(dirtyKey(this.data.eventId), true);
      }

      wx.showToast({ title: this.data.i18n.savedOk || "Saved", icon: "success" });
      setTimeout(() => wx.navigateBack({ delta: 1 }), 250);
    } catch (e) {
      wx.showToast({ title: e.message || "Save failed", icon: "none" });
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
        this.setData({ form: { ...defaultForm } });
        this.clearDraft();

        wx.removeStorageSync(doneKey(this.data.role, this.data.eventId));
        wx.removeStorageSync(recordIdKey(this.data.role, this.data.eventId));

        // ✅ reset dirty as well (so DB can rehydrate)
        if (this.data.isExistingEvent && this.data.eventId) {
          wx.removeStorageSync(dirtyKey(this.data.eventId));
        }

        wx.showToast({ title: i18n.resetDone || "Reset", icon: "success" });
      }
    });
  }
});
