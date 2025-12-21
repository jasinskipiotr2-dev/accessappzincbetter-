// miniprogram/pages/basic_form/basic_form.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getLang, setLang } = require("../../i18n/index");

function langToLabel(lang) {
  if (lang === "zh_CN") return "中文";
  if (lang === "zh_TW") return "中文(繁體)";
  return "English";
}

function roleTitle(role, i18n) {
  if (role === "logistics") return i18n.titleLogistics || "Logistics Basic Info";
  if (role === "supplier") return i18n.titleSupplier || "Supplier Basic Info";
  if (role === "visitor") return i18n.titleVisitor || "Visitor Basic Info";
  return i18n.titleGeneric || "Basic Info";
}

Page({
  data: {
    role: "logistics",
    pageTitle: "",
    i18n: {},
    submitting: false,

    // settings
    lang: "en",
    langLabel: "English",
    settingsOpen: false,
    langMenuOpen: false,
    langOptions: [
      { code: "en", label: "English" },
      { code: "zh_CN", label: "中文" },
      { code: "zh_TW", label: "中文(繁體)" }
    ],

    form: {
      // common
      name: "",
      phone: "",

      // logistics
      logCompany: "",
      cargoInfo: "",
      driverName: "",
      plateProvince: "",
      plateNumber: "",
      loadType: "", // "load" | "unload"
      vehicleWeight: "",
      cargoWeight: "",
      waybill: [], // [{name,type,url}]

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
    const lang = getLang() || "en";
    const i18n = buildI18n("basicForm");

    this.setData({
      role,
      lang,
      langLabel: langToLabel(lang),
      i18n,
      pageTitle: roleTitle(role, i18n),
      settingsOpen: false,
      langMenuOpen: false
    });
  },

  onShow() {
    // 語言同步：如果在別頁切換語言，回來要刷新 UI
    const lang = getLang() || "en";
    const i18n = buildI18n("basicForm");

    this.setData({
      lang,
      langLabel: langToLabel(lang),
      i18n,
      pageTitle: roleTitle(this.data.role, i18n)
    });
  },

  // ----- Settings -----
  toggleSettingsMenu() {
    this.setData({
      settingsOpen: !this.data.settingsOpen,
      langMenuOpen: false
    });
  },

  toggleLangMenu() {
    this.setData({ langMenuOpen: !this.data.langMenuOpen });
  },

  selectLang(e) {
    const lang = e.currentTarget.dataset.lang;
    setLang(lang);

    const i18n = buildI18n("basicForm");
    this.setData({
      lang,
      langLabel: langToLabel(lang),
      i18n,
      pageTitle: roleTitle(this.data.role, i18n),
      langMenuOpen: false,
      settingsOpen: false
    });
  },

  closeMenus() {
    this.setData({ settingsOpen: false, langMenuOpen: false });
  },

  // ----- Form handlers -----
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
    } catch (e) {
      // cancel => ignore
    }
  },

  async pickWaybillFile() {
    try {
      const res = await wx.chooseMessageFile({
        count: 9,
        type: "file"
      });

      const files = (res.tempFiles || []).map((f) => ({
        name: f.name || `waybill-file-${Date.now()}`,
        type: "file",
        url: f.path
      }));

      this.setData({
        "form.waybill": (this.data.form.waybill || []).concat(files)
      });
    } catch (e) {
      // cancel => ignore
    }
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
      if (!String(form.logCompany || "").trim()) return i18n.errLogCompany || "Logistics company is required";
      if (!String(form.cargoInfo || "").trim()) return i18n.errCargoInfo || "Cargo info is required";
      if (!String(form.driverName || "").trim()) return i18n.errDriverName || "Driver name is required";
      if (!String(form.plateProvince || "").trim()) return i18n.errPlateProvince || "Plate province is required";
      if (!String(form.plateNumber || "").trim()) return i18n.errPlateNumber || "Plate number is required";
      if (!form.loadType) return i18n.errLoadType || "Load type is required";
      if (!form.waybill || !form.waybill.length) return i18n.errWaybill || "Waybill is required";
    }

    if (role === "supplier") {
      if (!String(form.companyName || "").trim()) return i18n.errCompanyName || "Company name is required";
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
        lang: getLang() || "en",
        ts: Date.now()
      };

      await callFunction({ name: "basicSubmit", data: payload });

      wx.showToast({ title: this.data.i18n.savedOk || "Saved", icon: "success" });
    } catch (e) {
      wx.showToast({ title: e.message || "Submit failed", icon: "none" });
    } finally {
      this.setData({ submitting: false });
    }
  },

  // ----- Logout -----
  logout() {
    const i18n = this.data.i18n || {};
    wx.showModal({
      title: i18n.logoutTitle || "Logout",
      content: i18n.logoutConfirm || "Are you sure you want to log out?",
      confirmText: i18n.logoutOk || "Logout",
      cancelText: i18n.logoutCancel || "Cancel",
      success: (res) => {
        if (!res.confirm) return;

        wx.removeStorageSync("auth");
        wx.redirectTo({ url: "/pages/login/login" });
      }
    });
  }
});
