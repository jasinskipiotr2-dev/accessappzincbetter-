// miniprogram/pages/basic_form/basic_form.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { getSchema } = require("./schema");

function safeTrim(v) {
  return String(v == null ? "" : v).trim();
}

function schemaValidate(role, form) {
  const schema = getSchema(role);
  if (!schema) return { ok: false, missingKey: "__role__" };

  for (const f of (schema.fields || [])) {
    if (!f.required) continue;
    if (!safeTrim(form[f.key])) return { ok: false, missingKey: f.key };
  }

  if (Array.isArray(schema.attachments) && schema.attachments.includes("waybill")) {
    if (!Array.isArray(form.waybill) || form.waybill.length === 0) {
      return { ok: false, missingKey: "waybill" };
    }
  }

  return { ok: true };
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

const DEFAULT_FORM = {
  name: "",
  phone: "",

  // logistics
  logCompany: "",
  cargoInfo: "",
  driverName: "",
  plateProvince: "",
  plateNumber: "",
  loadType: "",
  vehicleWeight: "",
  cargoWeight: "",
  waybill: [],

  // supplier
  companyName: "",
  visitPurpose: "",
  plate: "",

  // visitor
  invitee: ""
};

// ✅ 相容兩種 draft 格式：
// 1) 平鋪：{name, phone, ...}
// 2) 包一層：{form:{name, phone, ...}}
function normalizeDraftObject(parsed) {
  if (!parsed || typeof parsed !== "object") return null;

  // 如果是 { form: {...} } 就取 parsed.form
  if (parsed.form && typeof parsed.form === "object") return parsed.form;

  // 否則就當作平鋪物件
  return parsed;
}

Page({
  data: {
    role: "logistics",
    i18n: buildI18n("basicForm"),
    submitting: false,
    form: { ...DEFAULT_FORM }
  },

  _autosaveTimer: null,

  onLoad(options) {
    const role = options.role || "logistics";
    this.setData({
      role,
      i18n: buildI18n("basicForm"),
      form: this.loadDraft(role)
    });
  },

  onShow() {
    this.setData({ i18n: buildI18n("basicForm") });
  },

  onHide() {
    this.saveDraftNow();
  },

  onUnload() {
    this.saveDraftNow();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("basicForm") });
  },

  loadDraft(role) {
    try {
      const raw = wx.getStorageSync(draftKey(role));
      if (!raw) return { ...DEFAULT_FORM };

      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      const obj = normalizeDraftObject(parsed);

      return { ...DEFAULT_FORM, ...(obj || {}) };
    } catch (e) {
      return { ...DEFAULT_FORM };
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
      const role = this.data.role;
      // ✅ 仍維持「平鋪」存法（跟你原本一致）
      wx.setStorageSync(draftKey(role), JSON.stringify(this.data.form || {}));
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

  onLoadTypeChange(e) {
    this.setData({ "form.loadType": e.detail.value });
    this.queueAutosave();
  },

  async pickWaybillImage() {
    try {
      const res = await wx.chooseMedia({
        count: 9,
        mediaType: ["image"],
        sourceType: ["camera", "album"]
      });

      const files = (res.tempFiles || []).map((f, idx) => ({
        name: `waybill-image-${Date.now()}-${idx + 1}`,
        type: "image",
        url: f.tempFilePath
      }));

      this.setData({
        "form.waybill": (this.data.form.waybill || []).concat(files)
      });
      this.queueAutosave();
    } catch (e) {}
  },

  async pickWaybillFile() {
    try {
      const res = await wx.chooseMessageFile({ count: 9, type: "file" });

      const files = (res.tempFiles || []).map((f) => ({
        name: f.name || `waybill-file-${Date.now()}`,
        type: "file",
        url: f.path
      }));

      this.setData({
        "form.waybill": (this.data.form.waybill || []).concat(files)
      });
      this.queueAutosave();
    } catch (e) {}
  },

  removeWaybill(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const arr = (this.data.form.waybill || []).slice();
    if (idx >= 0 && idx < arr.length) arr.splice(idx, 1);
    this.setData({ "form.waybill": arr });
    this.queueAutosave();
  },

  validate() {
    const { role, form, i18n } = this.data;

    const r = schemaValidate(role, form);
    if (!r.ok) {
      const map = {
        name: i18n.errName,
        phone: i18n.errPhone,
        logCompany: i18n.errLogCompany,
        cargoInfo: i18n.errCargoInfo,
        driverName: i18n.errDriverName,
        plateProvince: i18n.errPlateProvince,
        plateNumber: i18n.errPlateNumber,
        loadType: i18n.errLoadType,
        waybill: i18n.errWaybill,
        companyName: i18n.errCompanyName,
        visitPurpose: i18n.errVisitPurpose,
        invitee: i18n.errInvitee
      };
      return map[r.missingKey] || i18n.errGeneric || "Missing required fields";
    }

    return "";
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

      // ✅ Mark onboarding step done + store recordId
      wx.setStorageSync(onboardingBasicDoneKey(this.data.role), true);
      if (res && res.id) wx.setStorageSync(onboardingBasicRecordIdKey(this.data.role), res.id);

      // ✅ 保存草稿（以免 admin 想比對；也可選清除草稿）
      this.saveDraftNow();

      wx.showToast({ title: this.data.i18n.savedOk || "Saved", icon: "success" });

      // ✅ 回 onboarding
      setTimeout(() => {
        wx.navigateBack({ delta: 1 });
      }, 300);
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

        this.setData({ form: { ...DEFAULT_FORM } });
        this.clearDraft();

        wx.showToast({ title: i18n.resetDone || "Reset", icon: "success" });
      }
    });
  }
});
