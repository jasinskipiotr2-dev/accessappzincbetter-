// miniprogram/cloud/fake/handlers/_filekit.js
// Shared file-reference helpers for cloud/local PDF assets and multilingual file maps.

const { safeStr, safeArr } = require("../utils");

function fnv1a32(str) {
  let h = 0x811c9dc5;
  const s = String(str || "");

  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }

  return (`00000000${h.toString(16)}`).slice(-8);
}

function isCloudFileId(s) {
  return /^cloud:\/\//.test(safeStr(s));
}

function pickCloudRef() {
  for (let i = 0; i < arguments.length; i++) {
    const v = safeStr(arguments[i]);

    if (!v) continue;
    if (isCloudFileId(v)) return v;
  }

  return "";
}

function basenameFromPathLike(s) {
  const raw = safeStr(s);

  if (!raw) return "";

  const normalized = raw.replace(/\\/g, "/");
  const arr = normalized.split("/");

  return safeStr(arr[arr.length - 1] || "");
}

function extFromPathLike(s) {
  const base = basenameFromPathLike(s);

  if (!base) return "";

  const idx = base.lastIndexOf(".");

  if (idx <= 0 || idx === base.length - 1) return "";

  return safeStr(base.slice(idx).toLowerCase());
}

function hasWx() {
  try {
    return typeof wx !== "undefined" && !!wx.getFileSystemManager;
  } catch (_) {
    return false;
  }
}

function buildUserDataPath() {
  const base = hasWx() && wx.env && wx.env.USER_DATA_PATH
    ? String(wx.env.USER_DATA_PATH)
    : "";

  const parts = Array.prototype.slice.call(arguments)
    .map((x) => safeStr(x))
    .filter(Boolean);

  const joined = parts.join("/");

  return base ? `${base}/${joined}` : joined;
}

function ensureDir(dir) {
  if (!hasWx()) return false;

  const fsm = wx.getFileSystemManager();

  try {
    fsm.mkdirSync(dir, true);
    return true;
  } catch (_) {
    return false;
  }
}

function fileExists(p) {
  if (!hasWx()) return false;

  const fsm = wx.getFileSystemManager();

  try {
    fsm.accessSync(p);
    return true;
  } catch (_) {
    return false;
  }
}

function writeBinaryFile(filePath, data) {
  if (!hasWx()) throw new Error("wx fs unavailable");

  const fsm = wx.getFileSystemManager();

  return new Promise((resolve, reject) => {
    fsm.writeFile({
      filePath,
      data,
      encoding: "binary",
      success: resolve,
      fail: reject
    });
  });
}

function makeEmptyFileRef() {
  return {
    fileId: "",
    localKey: "",
    localPath: "",
    fileName: "",
    fileHash: ""
  };
}

function filePresent(f) {
  const ff = f || {};
  const hasDirect =
    !!safeStr(ff.fileId) ||
    !!safeStr(ff.localKey) ||
    !!safeStr(ff.localPath);
  const hasHash = !!safeStr(ff.fileHash) && !!safeStr(ff.fileName);

  return hasDirect || hasHash;
}

function normalizeFileRef(file, hashFn = fnv1a32) {
  const f = file || {};
  const out = {
    fileId: safeStr(f.fileId),
    localKey: safeStr(f.localKey),
    localPath: safeStr(f.localPath),
    fileName:
      safeStr(f.fileName) ||
      basenameFromPathLike(f.localPath) ||
      basenameFromPathLike(f.fileId),
    fileHash: safeStr(f.fileHash)
  };

  if (!out.fileHash && typeof hashFn === "function") {
    const base = `${out.fileId}|${out.localKey}|${out.localPath}|${out.fileName}`;

    if (out.fileId || out.localKey || out.localPath || out.fileName) {
      out.fileHash = hashFn(base);
    }
  }

  return out;
}

function ensureFilesByLangAllKeys(ver, langs) {
  const v = ver || {};
  const codes = safeArr(langs)
    .map((x) => safeStr(x))
    .filter(Boolean);

  v.filesByLang = v.filesByLang || {};

  codes.forEach((c) => {
    if (!v.filesByLang[c]) {
      v.filesByLang[c] = makeEmptyFileRef();
      return;
    }

    v.filesByLang[c] = {
      ...makeEmptyFileRef(),
      ...normalizeFileRef(v.filesByLang[c])
    };
  });

  return v;
}

function normalizeFilesByLangInput(filesByLang, langs, hashFn = fnv1a32) {
  const input = filesByLang || {};
  const out = {};
  const allowed = new Set(
    safeArr(langs)
      .map((x) => safeStr(x))
      .filter(Boolean)
  );

  Object.keys(input).forEach((k) => {
    const lang = safeStr(k);

    if (!lang || (allowed.size && !allowed.has(lang))) return;

    out[lang] = normalizeFileRef(input[lang], hashFn);
  });

  return out;
}

function getExistingLangs(ver) {
  const files = (ver && ver.filesByLang) || {};

  return Object.keys(files).filter((k) => filePresent(files[k]));
}

function pickFirstLangByLexicon(langs) {
  const arr = safeArr(langs)
    .map((x) => safeStr(x))
    .filter(Boolean);

  arr.sort((a, b) => (a > b ? 1 : a < b ? -1 : 0));

  return arr[0] || "";
}

function pickFileSmart(ver, lang) {
  const files = (ver && ver.filesByLang) || {};
  const want = safeStr(lang);
  const def = safeStr(ver && ver.defaultLang);

  if (want && filePresent(files[want])) return { file: files[want], langUsed: want };
  if (def && filePresent(files[def])) return { file: files[def], langUsed: def };
  if (filePresent(files.eng)) return { file: files.eng, langUsed: "eng" };

  const exist = getExistingLangs(ver);
  const first = pickFirstLangByLexicon(exist);

  if (first && filePresent(files[first])) return { file: files[first], langUsed: first };

  return { file: makeEmptyFileRef(), langUsed: want || def || "eng" };
}

function pickDefaultLangForCreate(filesByLang, requestedDefault) {
  const files = filesByLang || {};
  const want = safeStr(requestedDefault);

  if (want && filePresent(files[want])) return want;

  const exist = Object.keys(files).filter((k) => filePresent(files[k]));
  const first = pickFirstLangByLexicon(exist);

  if (first) return first;
  if (filePresent(files.eng)) return "eng";

  return "";
}

module.exports = {
  fnv1a32,
  isCloudFileId,
  pickCloudRef,
  basenameFromPathLike,
  extFromPathLike,
  hasWx,
  buildUserDataPath,
  ensureDir,
  fileExists,
  writeBinaryFile,
  makeEmptyFileRef,
  filePresent,
  normalizeFileRef,
  ensureFilesByLangAllKeys,
  normalizeFilesByLangInput,
  getExistingLangs,
  pickFirstLangByLexicon,
  pickFileSmart,
  pickDefaultLangForCreate
};