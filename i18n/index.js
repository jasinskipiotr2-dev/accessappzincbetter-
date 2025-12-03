// /i18n/index.js
const en = require('./en');
const zh_CN = require('./zh_CN');
const zh_TW = require('./zh_TW');

const LANG_MAP = {
  en,
  zh_CN,
  zh_TW
};

function getLang() {
  return wx.getStorageSync('lang') || 'en';
}

function setLang(lang) {
  wx.setStorageSync('lang', lang);
}

function t(keyPath) {
  const lang = getLang();
  const obj = LANG_MAP[lang];

  const keys = keyPath.split('.');
  let result = obj;
  keys.forEach(k => {
    result = result ? result[k] : '';
  });
  return result || '';
}

module.exports = {
  t,
  setLang,
  getLang
};
