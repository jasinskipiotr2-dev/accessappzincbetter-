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
        visitor: t("role.visitor")
      };

    default:
      return {};
  }
}

module.exports = {
  t,
  setLang,
  getLang,
  buildI18n
};
