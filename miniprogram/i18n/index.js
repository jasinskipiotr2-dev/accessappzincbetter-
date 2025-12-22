// miniprogram/i18n/index.js
const en = require("./en");
const zh_CN = require("./zh_CN");
const zh_TW = require("./zh_TW");

const LANG_MAP = { en, zh_CN, zh_TW };

const LANG_OPTIONS = [
  { code: "en", label: "English" },
  { code: "zh_CN", label: "中文" },
  { code: "zh_TW", label: "中文(繁體)" }
];

function getLang() {
  return wx.getStorageSync("lang") || "";
}

function setLang(lang) {
  wx.setStorageSync("lang", lang);
}

function getLangOptions() {
  return LANG_OPTIONS.slice();
}

function langToLabel(lang) {
  const hit = LANG_OPTIONS.find((x) => x.code === lang);
  return hit ? hit.label : "English";
}

function t(keyPath) {
  const lang = getLang();
  const obj = LANG_MAP[lang] || LANG_MAP.en;

  const keys = keyPath.split(".");
  let result = obj;
  for (const k of keys) result = result ? result[k] : "";
  return result || "";
}

function buildI18n(namespace) {
  const ns = namespace === "basic_form" ? "basicForm" : namespace;

  switch (ns) {
    case "common":
      return {
        settingsLanguage: t("common.settingsLanguage"),
        settingsLogout: t("common.settingsLogout"),
        logoutTitle: t("common.logoutTitle"),
        logoutConfirm: t("common.logoutConfirm"),
        logoutOk: t("common.logoutOk"),
        logoutCancel: t("common.logoutCancel")
      };

    case "login":
      return {
        loginButton: t("login.button"),
        loggingIn: t("login.loggingIn") || "Logging in..."
      };

    case "role":
      return {
        // ✅ top-bar title for role page
        topBarTitle: t("role.topBarTitle"),

        logistics: t("role.logistics"),
        supplier: t("role.supplier"),
        visitor: t("role.visitor")
      };

    case "basicForm":
      return {
        // ✅ top-bar title for basic form page
        topBarTitle: t("basicForm.topBarTitle"),

        // Common
        name: t("basicForm.name"),
        namePh: t("basicFormPH.name"),
        phone: t("basicForm.phone"),
        phonePh: t("basicFormPH.phone"),

        // Logistics
        logCompany: t("basicForm.logisticsCompany"),
        logCompanyPh: t("basicFormPH.logisticsCompany"),
        cargoInfo: t("basicForm.cargoInfo"),
        cargoInfoPh: t("basicFormPH.cargoInfo"),
        driverName: t("basicForm.driverName"),
        driverNamePh: t("basicFormPH.driverName"),
        plateProvince: t("basicForm.plateProvince"),
        plateProvincePh: t("basicFormPH.plateProvince"),
        plateNumber: t("basicForm.plateNumber"),
        plateNumberPh: t("basicFormPH.plateNumber"),
        loadType: t("basicForm.loadType"),
        load: t("basicForm.load"),
        unload: t("basicForm.unload"),
        vehicleWeight: t("basicForm.vehicleWeight"),
        vehicleWeightPh: t("basicFormPH.vehicleWeight"),
        cargoWeight: t("basicForm.cargoWeight"),
        cargoWeightPh: t("basicFormPH.cargoWeight"),
        waybill: t("basicForm.waybill"),
        uploadPhoto: t("basicForm.uploadImage"),
        uploadFile: t("basicForm.uploadFile"),

        // Supplier / Visitor
        companyName: t("basicForm.company"),
        companyNamePh: t("basicFormPH.company"),
        visitPurpose: t("basicForm.purpose"),
        visitPurposePh: t("basicFormPH.purpose"),
        plate: t("basicForm.plateNumberFull"),
        platePh: t("basicFormPH.plateNumberFull"),
        invitee: t("basicForm.host"),
        inviteePh: t("basicFormPH.host"),

        // Button + toast
        submit: t("basicForm.submit"),
        savedOk: t("basicForm.saved"),

        // Errors
        errName: t("basicForm.errName"),
        errPhone: t("basicForm.errPhone"),
        errLogCompany: t("basicForm.errLogCompany"),
        errCargoInfo: t("basicForm.errCargoInfo"),
        errDriverName: t("basicForm.errDriverName"),
        errPlateProvince: t("basicForm.errPlateProvince"),
        errPlateNumber: t("basicForm.errPlateNumber"),
        errLoadType: t("basicForm.errLoadType"),
        errWaybill: t("basicForm.waybillRequired"),
        errCompanyName: t("basicForm.errCompanyName"),
        errVisitPurpose: t("basicForm.errVisitPurpose"),
        errInvitee: t("basicForm.errInvitee")
      };

    default:
      return {};
  }
}

module.exports = {
  t,
  setLang,
  getLang,
  getLangOptions,
  langToLabel,
  buildI18n
};
