// miniprogram/pages/basic_form/basic_form.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { getSchema } = require("./schema");

function safeTrim(v) {
  return String(v == null ? "" : v).trim();
}
function safeArr(x) {
  return Array.isArray(x) ? x : [];
}

function draftKey(role) {
  return `BF_DRAFT_V1_${role}`;
}
function onboardingBasicDoneKey(role) {
  return `OB_BASIC_DONE_V1_${role}`;
}
function onboardingBasicRecordIdKey(role) {
  return `OB_BASIC_RECORD_ID_V1_${role}`;
}

// ✅ 相容兩種 draft 格式：
// 1) 平鋪：{name, phone, ...}
// 2) 包一層：{form:{name, phone, ...}}
function normalizeDraftObject(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  if (parsed.form && typeof parsed.form === "object") return parsed.form;
  return parsed;
}

function buildDefaultForm(schema) {
  const form = {};
  safeArr(schema && schema.fields).forEach((f) => {
    if (!f || !f.key) return;
    // radio default empty
    form[f.key] = "";
  });

  // ensure attachment keys exist
  safeArr(schema && schema.attachments).forEach((a) => {
    if (!a || !a.key) return;
    if (!Array.isArray(form[a.key])) form[a.key] = [];
  });

  return form;
}

// ✅ 方案B：把 schema + i18n 組成可直接 render 的 fields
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

// ✅ 方案B：schema-driven validate (front-end)
function validateBySchema(schema, form, i18n) {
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
    i18n: buildI18n("basicForm"),
    submitting: false,

    // ✅ schema-driven
    schema: null,
    schemaFields: [],
    attachmentBlocks: [],

    form: {}
  },

  _autosaveTimer: null,

  onLoad(options) {
    const role = options.role || "logistics";
    const i18n = buildI18n("basicForm");
    const schema = getSchema(role);

    const defaultForm = buildDefaultForm(schema);
    const loaded = this.loadDraft(role, defaultForm);

    this.setData({
      role,
      i18n,
      schema,
      schemaFields: buildRenderFields(schema, i18n),
      attachmentBlocks: buildAttachmentBlocks(schema, i18n),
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

  loadDraft(role, defaultForm) {
    try {
      const raw = wx.getStorageSync(draftKey(role));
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
      wx.setStorageSync(draftKey(this.data.role), JSON.stringify(this.data.form || {}));
    } catch (e) {}
  },

  clearDraft() {
    try {
      wx.removeStorageSync(draftKey(this.data.role));
    } catch (e) {}
  },

  onInput(e) {
    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;
    this.setData({ [`form.${k}`]: v });
    this.queueAutosave();
  },

  onRadioChange(e) {
    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;
    this.setData({ [`form.${k}`]: v });
    this.queueAutosave();
  },

  async pickAttachmentImage(e) {
    const k = e.currentTarget.dataset.k; // attachment key (e.g. "waybill")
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
      this.queueAutosave();
    } catch (e2) {}
  },

  async pickAttachmentFile(e) {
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
      this.queueAutosave();
    } catch (e2) {}
  },

  removeAttachment(e) {
    const k = e.currentTarget.dataset.k;
    const idx = Number(e.currentTarget.dataset.idx);

    const arr = safeArr(this.data.form && this.data.form[k]).slice();
    if (idx >= 0 && idx < arr.length) arr.splice(idx, 1);

    this.setData({ [`form.${k}`]: arr });
    this.queueAutosave();
  },

  validate() {
    const err = validateBySchema(this.data.schema, this.data.form, this.data.i18n);
    return err || "";
  },

  async submit() {
    if (this.data.submitting) return;

    const err = this.validate();
    if (err) {
      wx.showToast({ title: err, icon: "none" });
      return;
    }

    this.setData({ submitting: true });

    try {
      const payload = {
        role: this.data.role,
        form: this.data.form,
        ts: Date.now()
      };

      const res = await callFunction({ name: "basicSubmit", data: payload });

      wx.setStorageSync(onboardingBasicDoneKey(this.data.role), true);
      if (res && res.id) wx.setStorageSync(onboardingBasicRecordIdKey(this.data.role), res.id);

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
