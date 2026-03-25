// miniprogram/cloud/fake/handlers/_content_lang.js

const CONTENT_LANG_OPTIONS = [
  { code: "eng", label: "English" },
  { code: "chs", label: "中文" },
  { code: "cht", label: "中文(繁體)" }
];

export function safeStr(x) {
  return String(x || "").trim();
}

export function safeArr(x) {
  return Array.isArray(x) ? x : [];
}

export function getContentLangOptions() {
  return CONTENT_LANG_OPTIONS
    .map((x) => ({
      code: safeStr(x && x.code),
      label: safeStr(x && x.label)
    }))
    .filter((x) => x.code);
}

export function getContentLangOptionsSafe() {
  const opts = getContentLangOptions();
  return opts.length ? opts : [{ code: "eng", label: "English" }];
}

export function getContentLangCodes() {
  const codes = getContentLangOptionsSafe()
    .map((x) => safeStr(x.code))
    .filter(Boolean);

  return codes.length ? codes : ["eng"];
}

export function makeEmptyLangTextMap() {
  const out = {};
  getContentLangCodes().forEach((code) => {
    out[code] = "";
  });
  return out;
}

export function normalizeLangTextMap(src) {
  const out = makeEmptyLangTextMap();
  const raw = src || {};
  Object.keys(out).forEach((k) => {
    out[k] = safeStr(raw[k]);
  });
  return out;
}

export function pickFirstLangByLexicon(langs) {
  const arr = safeArr(langs).map((x) => safeStr(x)).filter(Boolean);
  arr.sort((a, b) => (a > b ? 1 : a < b ? -1 : 0));
  return arr[0] || "";
}

export { CONTENT_LANG_OPTIONS };