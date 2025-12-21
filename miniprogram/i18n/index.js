// miniprogram/i18n/index.js
const en = require("./en");
const zh_CN = require("./zh_CN");
const zh_TW = require("./zh_TW");

const LANG_MAP = { en, zh_CN, zh_TW };

function getLang() {
  return wx.getStorageSync("lang") || "";
}

function setLang(lang) {
  wx.setStorageSync("lang", lang);
}

function t(keyPath) {
  const lang = getLang();
  const obj = LANG_MAP[lang] || LANG_MAP.en;

  const keys = keyPath.split(".");
  let result = obj;
  for (const k of keys) result = result ? result[k] : "";
  return result || "";
}

// ✅ 取某個 namespace 內的 raw object（例如 placeholders）
function i18nByKey(namespace, key) {
  const lang = getLang();
  const obj = LANG_MAP[lang] || LANG_MAP.en;
  const ns = obj && obj[namespace] ? obj[namespace] : {};
  return key ? (ns[key] || {}) : ns;
}

function buildI18n(namespace) {
  switch (namespace) {
    case "login":
      return {
        loginButton: t("login.button"),
        loggingIn: t("login.loggingIn") || "Logging in..."
      };

    case "role":
      return {
        title: t("role.title"),
        logistics: t("role.logistics"),
        supplier: t("role.supplier"),
        visitor: t("role.visitor"),
        settingsLanguage: t("role.settingsLanguage"),
        settingsLogout: t("role.settingsLogout"),
        logoutTitle: t("role.logoutTitle"),
        logoutConfirm: t("role.logoutConfirm"),
        logoutOk: t("role.logoutOk"),
        logoutCancel: t("role.logoutCancel")
      };

    // ✅ 你現有 namespace：basicForm（不要改名）
    case "basicForm": {
      const ph = i18nByKey("basicFormPH"); // placeholders object
      return {
        // titles
        titleLogistics: t("basicForm.titleLogistics"),
        titleSupplier: t("basicForm.titleSupplier"),
        titleVisitor: t("basicForm.titleVisitor"),

        // common
        required: t("basicForm.required"),
        invalidPhone: t("basicForm.invalidPhone"),
        saving: t("basicForm.saving"),
        saved: t("basicForm.saved"),
        submit: t("basicForm.submit"),

        // labels - logistics
        logisticsCompany: t("basicForm.logisticsCompany"),
        cargoInfo: t("basicForm.cargoInfo"),
        driverName: t("basicForm.driverName"),
        phone: t("basicForm.phone"),
        plateProvince: t("basicForm.plateProvince"),
        plateNumber: t("basicForm.plateNumber"),
        plateNumberFull: t("basicForm.plateNumberFull"),
        loadType: t("basicForm.loadType"),
        load: t("basicForm.load"),
        unload: t("basicForm.unload"),
        vehicleWeight: t("basicForm.vehicleWeight"),
        cargoWeight: t("basicForm.cargoWeight"),

        waybill: t("basicForm.waybill"),
        uploadImage: t("basicForm.uploadImage"),
        uploadFile: t("basicForm.uploadFile"),
        waybillRequired: t("basicForm.waybillRequired"),

        // labels - supplier / visitor
        name: t("basicForm.name"),
        company: t("basicForm.company"),
        purpose: t("basicForm.purpose"),
        host: t("basicForm.host"),

        // ✅ 新增：你前面需求有「車牌號」在 supplier 也會用到
        plate: t("basicForm.plate") || t("basicForm.plateNumberFull"),

        // ✅ placeholders 統一放在 i18n.ph
        ph
      };
    }

    default:
      return {};
  }
}

module.exports = {
  t,
  setLang,
  getLang,
  buildI18n,
  i18nByKey
};
