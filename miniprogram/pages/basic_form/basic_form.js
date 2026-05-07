// miniprogram/pages/basic_form/basic_form.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getLang } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const { getSchema } = require("./schema");
const { PROVINCES, REGION_LETTERS, provinceLabel } = require("../../data/plate_prefixes");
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

function safeTrim(v) {
  return String(v == null ? "" : v).trim();
}

function safeArr(x) {
  return Array.isArray(x) ? x : [];
}

function draftKey(role, eventId) {
  return eventId ? `BF_DRAFT_EVT_V1_${eventId}` : `BF_DRAFT_V1_${role}`;
}

function doneKey(role, eventId) {
  return eventId ? `OB_BASIC_DONE_EVT_V1_${eventId}` : `OB_BASIC_DONE_V1_${role}`;
}

function recordIdKey(role, eventId) {
  return eventId ? `OB_BASIC_RECORD_ID_EVT_V1_${eventId}` : `OB_BASIC_RECORD_ID_V1_${role}`;
}

function dirtyKey(eventId) {
  return `BF_DIRTY_EVT_V1_${eventId}`;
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

function basicFormResSafe(res) {
  return (res && (res.basicForm || res.record)) || null;
}

function buildDefaultForm(schema) {
  const form = {};

  safeArr(schema && schema.fields).forEach((f) => {
    if (f && f.key) {
      form[f.key] = "";
    }
  });

  safeArr(schema && schema.attachments).forEach((a) => {
    if (a && a.key && !Array.isArray(form[a.key])) {
      form[a.key] = [];
    }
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

function isPhone11(v) {
  const s = String(v || "").replace(/\s+/g, "");

  return s.length === 11;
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

  if ("phone" in f) {
    const val = safeTrim(f.phone);

    if (val && !isPhone11(val)) {
      return t.phoneInvalid || "Phone number must be 11 digits";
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

function buildProvinceOptions(lang) {
  return PROVINCES.map((p) => ({
    code: p.code,
    label: provinceLabel(p, lang)
  }));
}

function parsePlatePrefix(plate) {
  const s = String(plate || "").trim();

  if (s.length < 2) {
    return { province: "", letter: "", suffix: s };
  }

  return {
    province: s.slice(0, 1),
    letter: s.slice(1, 2),
    suffix: s.slice(2)
  };
}

function buildPlateHint(i18n, provinceCode, letter) {
  const t = i18n || {};

  if (!provinceCode || !letter) return "";

  return (t.plateHint || "Selected: {{prefix}}").replace("{{prefix}}", `${provinceCode}${letter}`);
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

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    eventId: "",
    eventStatus: "",
    isExistingEvent: false,

    readOnly: false,
    showActions: true,

    i18n: buildI18n("basicForm"),
    submitting: false,

    canSwitchAdmin: false,
    appVersion: APP_VERSION,

    schema: null,
    schemaFields: [],
    attachmentBlocks: [],
    form: {},

    invalidMap: {},

    plateProvinceOptions: [],
    plateLetterOptions: REGION_LETTERS,
    plateProvinceIndex: 0,
    plateLetterIndex: 0,
    plateSuffix: "",
    plateHint: ""
  },

  onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();
    const eventStatus = String(options.eventStatus || "").trim();
    const auth = wx.getStorageSync("auth");

    const isExistingEvent = !!eventId;
    const isRejectedEditable = eventStatus === "entry_rejected";
    const readOnly = isExistingEvent ? !isRejectedEditable : false;
    const showActions = !readOnly;

    const i18n = buildI18n("basicForm");
    const schema = getSchema(role);

    const defaultForm = buildDefaultForm(schema);
    const loaded = this.loadDraft(role, eventId, defaultForm);

    const lang = getLang ? (getLang() || "eng") : "eng";
    const plateProvinceOptions = buildProvinceOptions(lang);

    const parsed = parsePlatePrefix(loaded.plate || "");
    const provIdx = Math.max(0, plateProvinceOptions.findIndex((x) => x.code === parsed.province));
    const letterIdx = Math.max(0, REGION_LETTERS.findIndex((x) => x === parsed.letter));
    const plateHint = buildPlateHint(i18n, plateProvinceOptions[provIdx]?.code, REGION_LETTERS[letterIdx]);

    const invalidMap = {};

    if (safeTrim(loaded.phone) && !isPhone11(loaded.phone)) {
      invalidMap.phone = true;
    }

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
      attachmentBlocks: buildAttachmentBlocks(schema, i18n),

      plateProvinceOptions,
      plateLetterOptions: REGION_LETTERS,
      plateProvinceIndex: provIdx,
      plateLetterIndex: letterIdx,
      plateSuffix: parsed.suffix || "",
      plateHint,

      invalidMap,
      form: { ...defaultForm, ...loaded }
    }, () => {
      this.syncPlateToForm();
    });
  },

  async onShow() {
    const auth = wx.getStorageSync("auth");

    this.setData({
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });

    this.refreshI18nAndSchema();

    if (this.data.isExistingEvent) {
      await this.hydrateSubmittedBasicFormIfNeeded();
      return;
    }

    try {
      const schema = getSchema(this.data.role);
      const defaultForm = buildDefaultForm(schema);
      const loaded = this.loadDraft(this.data.role, this.data.eventId, defaultForm);

      this.setData({
        form: { ...defaultForm, ...loaded }
      }, () => {
        this.syncPlateUIFromForm();
      });
    } catch (_) {}
  },

  onHide() {
    if (!this.data.isExistingEvent) {
      this.saveDraftNow();
    }
  },

  onUnload() {
    if (!this.data.isExistingEvent) {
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
    const i18n = buildI18n("basicForm");
    const schema = getSchema(this.data.role);

    const lang = getLang ? (getLang() || "eng") : "eng";
    const plateProvinceOptions = buildProvinceOptions(lang);

    const curProvCode = (this.data.plateProvinceOptions?.[this.data.plateProvinceIndex] || {}).code;
    const newProvIdx = Math.max(0, plateProvinceOptions.findIndex((x) => x.code === curProvCode));
    const plateHint = buildPlateHint(
      i18n,
      plateProvinceOptions[newProvIdx]?.code,
      REGION_LETTERS[this.data.plateLetterIndex]
    );

    this.setData({
      i18n,
      schema,
      schemaFields: buildRenderFields(schema, i18n),
      attachmentBlocks: buildAttachmentBlocks(schema, i18n),

      plateProvinceOptions,
      plateProvinceIndex: newProvIdx,
      plateHint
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
      const parsed = readJsonStorage(draftKey(role, eventId));

      if (!parsed) {
        return { ...defaultForm };
      }

      const obj = normalizeDraftObject(parsed);
      return { ...defaultForm, ...(obj || {}) };
    } catch (_) {
      return { ...defaultForm };
    }
  },

  async hydrateSubmittedBasicFormIfNeeded() {
    const role = String(this.data.role || "").trim();
    const eventId = String(this.data.eventId || "").trim();

    if (!eventId) return;

    try {
      let basicId = String(wx.getStorageSync(recordIdKey(role, eventId)) || "").trim();

      const evRes = await callFunction({
        name: "eventGet",
        data: { role, eventId }
      });

      const ev = evRes && evRes.event;
      const st = String((ev && ev.status) || "").trim();

      const isRejectedEditable = st === "entry_rejected";
      const readOnly = !!st && !isRejectedEditable;
      const showActions = !readOnly;

      this.setData({
        eventStatus: st,
        isExistingEvent: true,
        readOnly,
        showActions
      });

      if (!basicId) {
        basicId = String((ev && ev.basicFormId) || "").trim();
      }

      if (!basicId) {
        const schema = getSchema(role);
        const defaultForm = buildDefaultForm(schema);
        const loaded = this.loadDraft(role, eventId, defaultForm);

        this.setData({
          form: { ...defaultForm, ...loaded }
        }, () => {
          this.syncPlateUIFromForm();
        });
        return;
      }

      const formRes = await callFunction({
        name: "basicGet",
        data: { role, id: basicId }
      });

      const basic = basicFormResSafe(formRes);
      const cloudForm =
        basic && basic.form && typeof basic.form === "object"
          ? basic.form
          : (basic || null);

      if (!cloudForm) return;

      const schema = getSchema(role);
      const defaultForm = buildDefaultForm(schema);
      const merged = { ...defaultForm, ...cloudForm };

      writeJsonStorage(draftKey(role, eventId), merged);
      wx.setStorageSync(recordIdKey(role, eventId), basicId);
      wx.setStorageSync(doneKey(role, eventId), true);

      this.setData({
        form: merged,
        invalidMap: {}
      }, () => {
        this.syncPlateUIFromForm();

        const nextInvalid = {};

        if (safeTrim(merged.phone) && !isPhone11(merged.phone)) {
          nextInvalid.phone = true;
        }

        this.setData({ invalidMap: nextInvalid });
      });
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.i18n.loadFail || "Load failed",
        icon: "none"
      });
    }
  },

  saveDraftNow() {
    try {
      writeJsonStorage(draftKey(this.data.role, this.data.eventId), this.data.form || {});
    } catch (_) {}
  },

  clearDraft() {
    try {
      removeStorage(draftKey(this.data.role, this.data.eventId));
    } catch (_) {}
  },

  syncPlateToForm() {
    const prov = (this.data.plateProvinceOptions?.[this.data.plateProvinceIndex] || {}).code || "";
    const letter = this.data.plateLetterOptions?.[this.data.plateLetterIndex] || "";
    const suffix = String(this.data.plateSuffix || "").trim();
    const full = `${prov}${letter}${suffix}`.trim();

    this.setData({
      "form.plate": full
    });
  },

  syncPlateUIFromForm() {
    const plate = (this.data.form && this.data.form.plate) || "";
    const parsed = parsePlatePrefix(plate);

    const provIdx = Math.max(0, this.data.plateProvinceOptions.findIndex((x) => x.code === parsed.province));
    const letterIdx = Math.max(0, this.data.plateLetterOptions.findIndex((x) => x === parsed.letter));
    const plateHint = buildPlateHint(
      this.data.i18n,
      this.data.plateProvinceOptions[provIdx]?.code,
      this.data.plateLetterOptions[letterIdx]
    );

    this.setData({
      plateProvinceIndex: provIdx,
      plateLetterIndex: letterIdx,
      plateSuffix: parsed.suffix || "",
      plateHint
    }, () => {
      this.syncPlateToForm();
    });
  },

  onPlateProvinceChange(e) {
    if (this.data.readOnly) return;

    const idx = Number(e.detail.value || 0);
    const provCode = (this.data.plateProvinceOptions?.[idx] || {}).code || "";
    const letter = this.data.plateLetterOptions?.[this.data.plateLetterIndex] || "";
    const plateHint = buildPlateHint(this.data.i18n, provCode, letter);

    this.setData({
      plateProvinceIndex: idx,
      plateHint
    }, () => {
      this.syncPlateToForm();
    });
  },

  onPlateLetterChange(e) {
    if (this.data.readOnly) return;

    const idx = Number(e.detail.value || 0);
    const provCode = (this.data.plateProvinceOptions?.[this.data.plateProvinceIndex] || {}).code || "";
    const letter = this.data.plateLetterOptions?.[idx] || "";
    const plateHint = buildPlateHint(this.data.i18n, provCode, letter);

    this.setData({
      plateLetterIndex: idx,
      plateHint
    }, () => {
      this.syncPlateToForm();
    });
  },

  onPlateSuffixInput(e) {
    if (this.data.readOnly) return;

    const v = (e.detail && e.detail.value) || "";

    this.setData({
      plateSuffix: v
    }, () => {
      this.syncPlateToForm();
    });
  },

  onInput(e) {
    if (this.data.readOnly) return;

    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;
    const invalidMap = { ...(this.data.invalidMap || {}) };

    if (k === "phone") {
      const vv = safeTrim(v);
      invalidMap.phone = !!vv && !isPhone11(vv);
    }

    this.setData({
      [`form.${k}`]: v,
      invalidMap
    });
  },

  onRadioChange(e) {
    if (this.data.readOnly) return;

    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;

    this.setData({
      [`form.${k}`]: v
    });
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

      this.setData({
        [`form.${k}`]: cur.concat(files)
      });
    } catch (_) {}
  },

  async pickAttachmentFile(e) {
    if (this.data.readOnly) return;

    const k = e.currentTarget.dataset.k;
    if (!k) return;

    try {
      const res = await wx.chooseMessageFile({
        count: 9,
        type: "file"
      });

      const files = (res.tempFiles || []).map((f) => ({
        name: f.name || `${k}-file-${Date.now()}`,
        type: "file",
        url: f.path
      }));

      const cur = safeArr(this.data.form && this.data.form[k]);

      this.setData({
        [`form.${k}`]: cur.concat(files)
      });
    } catch (_) {}
  },

  async previewAttachment(e) {
    const k = e.currentTarget.dataset.k;
    const idx = Number(e.currentTarget.dataset.idx);
    const arr = safeArr(this.data.form && this.data.form[k]);
    const item = arr[idx] || null;

    if (!item) return;

    try {
      const fileId = pickAttachmentFileId(item);
      const localPath = pickAttachmentPath(item);
      const name = pickAttachmentName(item, k);
      const ext = inferFileExt(name || localPath || fileId);
      const isImage = String(item.type || "").trim() === "image" || isImageExt(ext);

      if (fileId) {
        const tempUrl = await getTempUrlByFileId(fileId);

        if (!tempUrl) {
          throw new Error(this.data.i18n.openFail || "Open failed");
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
          await openImageUrl(localPath, [localPath]);
          return;
        }

        await openDocumentFile(localPath, ext || "");
        return;
      }

      wx.showToast({
        title: this.data.i18n.noAttachment || this.data.i18n.openFail || "Open failed",
        icon: "none"
      });
    } catch (err) {
      wx.showToast({
        title: (err && err.message) || this.data.i18n.openFail || "Open failed",
        icon: "none"
      });
    }
  },

  removeAttachment(e) {
    if (this.data.readOnly) return;

    const k = e.currentTarget.dataset.k;
    const idx = Number(e.currentTarget.dataset.idx);
    const arr = safeArr(this.data.form && this.data.form[k]).slice();

    if (idx >= 0 && idx < arr.length) {
      arr.splice(idx, 1);
    }

    this.setData({
      [`form.${k}`]: arr
    });
  },

  validate() {
    return validateBySchema(this.data.schema, this.data.form, this.data.i18n) || "";
  },

  async submit() {
    if (this.data.readOnly) return;
    if (this.data.submitting) return;

    this.syncPlateToForm();

    const err = this.validate();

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

      wx.setStorageSync(doneKey(this.data.role, this.data.eventId), true);
      wx.removeStorageSync(recordIdKey(this.data.role, this.data.eventId));

      if (this.data.isExistingEvent && this.data.eventId) {
        wx.setStorageSync(dirtyKey(this.data.eventId), true);
      }

      wx.showToast({
        title: this.data.i18n.savedOk || "Saved",
        icon: "success"
      });

      setTimeout(() => {
        wx.navigateBack({ delta: 1 });
      }, 250);
    } catch (e) {
      wx.showToast({
        title: e.message || "Save failed",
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

        this.setData({
          form: { ...defaultForm },
          invalidMap: {},
          plateSuffix: "",
          plateProvinceIndex: 0,
          plateLetterIndex: 0,
          plateHint: ""
        }, () => {
          this.syncPlateToForm();
        });

        this.clearDraft();

        wx.removeStorageSync(doneKey(this.data.role, this.data.eventId));
        wx.removeStorageSync(recordIdKey(this.data.role, this.data.eventId));

        if (this.data.isExistingEvent && this.data.eventId) {
          wx.removeStorageSync(dirtyKey(this.data.eventId));
        }

        wx.showToast({
          title: i18n.resetDone || "Reset",
          icon: "success"
        });
      }
    });
  }
});