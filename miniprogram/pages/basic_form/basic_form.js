// miniprogram/pages/basic_form/basic_form.js
// ✅ Local-only version: do NOT write to DB on submit
// ✅ Works for both fake and real without cloud API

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
    form[f.key] = "";
  });

  safeArr(schema && schema.attachments).forEach((a) => {
    if (!a || !a.key) return;
    if (!Array.isArray(form[a.key])) form[a.key] = [];
  });

  return form;
}

// ✅ schema + i18n -> render fields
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

// ✅ schema-driven validate (front-end)
function validateBySchema(schema, form, i18n) {
  const t = i18n || {};
  const f = form || {};

  for (const field of safeArr(schema && schema.fields)) {
    if (!field || !field.key) continue;
    if (!field.required) continue;
    if (!safeTrim(f[field.key])) {
      const errKey = field.errKey;
      return (errKey && t[errKey]) || `Missing field: ${field.key}`;
    }
  }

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

    // ✅ NEW: 每次回到頁面，都從 storage 重新載入 draft（修 radio / loadType 不回填）
    try {
      const schema = getSchema(this.data.role);
      const defaultForm = buildDefaultForm(schema);
      const loaded = this.loadDraft(this.data.role, defaultForm);
      this.setData({ form: { ...defaultForm, ...loaded } });
      console.log("[basic_form] loaded form.loadType =", (loaded && loaded.loadType), "raw loaded=", loaded);
      console.log("[basic_form] raw draft =", wx.getStorageSync(draftKey(this.data.role)));
    } catch (_) {
      console.log("[basic_form] something is wrong ...")
    }
    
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

  // ✅ local save only, no DB write
  async submit() {
    if (this.data.submitting) return;

    const err = this.validate();
    if (err) {
      wx.showToast({ title: err, icon: "none" });
      return;
    }

    this.setData({ submitting: true });

    try {
      this.saveDraftNow();

      wx.setStorageSync(onboardingBasicDoneKey(this.data.role), true);
      wx.removeStorageSync(onboardingBasicRecordIdKey(this.data.role));

      wx.showToast({ title: this.data.i18n.savedOk || "Saved", icon: "success" });
      setTimeout(() => wx.navigateBack({ delta: 1 }), 300);
    } catch (e) {
      wx.showToast({ title: e.message || "Save failed", icon: "none" });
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

        wx.removeStorageSync(onboardingBasicDoneKey(this.data.role));
        wx.removeStorageSync(onboardingBasicRecordIdKey(this.data.role));

        wx.showToast({ title: i18n.resetDone || "Reset", icon: "success" });
      }
    });
  }
});
