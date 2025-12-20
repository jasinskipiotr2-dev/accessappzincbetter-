// miniprogram/i18n/index.js
const en = require("./en");
const zh_CN = require("./zh_CN");
const zh_TW = require("./zh_TW");

const LANG_MAP = { en, zh_CN, zh_TW };

// ✅ 單一來源：所有支援語言都在這裡管理
const SUPPORTED_LANGS = [
  { code: "en", label: "English" },
  { code: "zh_CN", label: "中文" },
  { code: "zh_TW", label: "中文(繁體)" }
];

function getSupportedLangs() {
  return SUPPORTED_LANGS.slice();
}

function getLang() {
  return wx.getStorageSync("lang") || "";
}

function setLang(lang) {
  wx.setStorageSync("lang", lang);
}

function langToLabel(lang) {
  const item = SUPPORTED_LANGS.find(x => x.code === lang);
  return item ? item.label : "English";
}

function t(keyPath) {
  const lang = getLang();
  const obj = LANG_MAP[lang] || LANG_MAP.en;

  const keys = keyPath.split(".");
  let result = obj;
  for (const k of keys) {
    result = result ? result[k] : "";
  }
  return result || "";
}

// 建議：用 page namespace 產生 page 專用 i18n 物件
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

    default:
      return {};
  }
}

module.exports = {
  t,
  setLang,
  getLang,
  buildI18n,
  getSupportedLangs,
  langToLabel
};
