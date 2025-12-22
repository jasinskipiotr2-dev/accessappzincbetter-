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

Page({
  data: {
    role: "logistics",
    i18n: buildI18n("basicForm"),
    submitting: false,

    form: {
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
    }
  },

  onLoad(options) {
    const role = options.role || "logistics";
    this.setData({
      role,
      i18n: buildI18n("basicForm")
    });
  },

  onShow() {
    this.setData({ i18n: buildI18n("basicForm") });
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("basicForm") });
  },

  onInput(e) {
    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;
    this.setData({ [`form.${k}`]: v });
  },

  onLoadTypeChange(e) {
    this.setData({ "form.loadType": e.detail.value });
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
    } catch (e) {}
  },

  removeWaybill(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const arr = (this.data.form.waybill || []).slice();
    if (idx >= 0 && idx < arr.length) arr.splice(idx, 1);
    this.setData({ "form.waybill": arr });
  },

  validate() {
    const { role, form, i18n } = this.data;

    // 先用 schema 做一致驗證
    const r = schemaValidate(role, form);
    if (!r.ok) {
      // 用你現有 i18n error key 對應（缺少則 fallback）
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
      return map[r.missingKey] || "Missing required fields";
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

      // ✅ fake：寫入 local DB；real：呼叫雲端 basicSubmit（需你在 cloud 建立）
      await callFunction({ name: "basicSubmit", data: payload });

      wx.showToast({ title: this.data.i18n.savedOk || "Saved", icon: "success" });
    } catch (e) {
      wx.showToast({ title: e.message || "Submit failed", icon: "none" });
    } finally {
      this.setData({ submitting: false });
    }
  }
});
