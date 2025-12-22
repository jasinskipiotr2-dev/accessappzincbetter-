// miniprogram/pages/basic_form/basic_form.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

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
    this.setData({
      i18n: buildI18n("basicForm")
    });
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({
      i18n: buildI18n("basicForm")
    });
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

    if (!String(form.name || "").trim()) return i18n.errName || "Name is required";
    if (!String(form.phone || "").trim()) return i18n.errPhone || "Phone is required";

    if (role === "logistics") {
      if (!String(form.logCompany || "").trim()) return i18n.errLogCompany || "Company is required";
      if (!String(form.cargoInfo || "").trim()) return i18n.errCargoInfo || "Cargo info is required";
      if (!String(form.driverName || "").trim()) return i18n.errDriverName || "Driver is required";
      if (!String(form.plateProvince || "").trim()) return i18n.errPlateProvince || "Plate province is required";
      if (!String(form.plateNumber || "").trim()) return i18n.errPlateNumber || "Plate number is required";
      if (!form.loadType) return i18n.errLoadType || "Load type is required";
      if (!form.waybill || !form.waybill.length) return i18n.errWaybill || "Waybill is required";
    }

    if (role === "supplier") {
      if (!String(form.companyName || "").trim()) return i18n.errCompanyName || "Company is required";
      if (!String(form.visitPurpose || "").trim()) return i18n.errVisitPurpose || "Purpose is required";
    }

    if (role === "visitor") {
      if (!String(form.invitee || "").trim()) return i18n.errInvitee || "Host is required";
      if (!String(form.visitPurpose || "").trim()) return i18n.errVisitPurpose || "Purpose is required";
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

      await callFunction({ name: "basicSubmit", data: payload });
      wx.showToast({ title: this.data.i18n.savedOk || "Saved", icon: "success" });
    } catch (e) {
      wx.showToast({ title: e.message || "Submit failed", icon: "none" });
    } finally {
      this.setData({ submitting: false });
    }
  }
});
