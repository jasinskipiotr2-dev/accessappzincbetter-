// cloudfunctions/app/handlers/entry_guide.js
const cloud = require("wx-server-sdk");
const { db, now } = require("../bootstrap");
const { requireAdmin, requireRole } = require("../validators");
const { findMe } = require("../db");
const { ROLE } = require("../constants");

try {
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
} catch (_) {}

const i18n = (() => {
  try {
    return require("../../../miniprogram/i18n/index");
  } catch (_) {
    return null;
  }
})();

const COL_ENTRY_GUIDES = "entry_guides";

function fnv1a32(str) {
  let h = 0x811c9dc5;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return ("00000000" + h.toString(16)).slice(-8);
}

function safeStr(x) {
  return String(x || "").trim();
}

function safeArr(x) {
  return Array.isArray(x) ? x : [];
}

function isSeniorPlus(role) {
  const r = String(role || "");
  return r === ROLE.SUPER || r === ROLE.SENIOR;
}

async function assertSeniorPlus(openid) {
  const me = requireAdmin(await findMe(openid));
  if (!isSeniorPlus(me && me.role)) throw new Error("Permission denied");
  return me;
}

function ensureAllowedRole(role) {
  const r = safeStr(role);
  requireRole(r);
  return r;
}

function getContentLangOptionsSafe() {
  try {
    const opts = (i18n && i18n.getContentLangOptions && i18n.getContentLangOptions()) || [];
    const cleaned = opts
      .map((x) => ({ code: safeStr(x.code), label: safeStr(x.label) }))
      .filter((x) => x.code);
    if (cleaned.length) return cleaned;
  } catch (_) {}

  return [
    { code: "eng", label: "English" },
    { code: "chs", label: "简体中文" },
    { code: "cht", label: "繁體中文" }
  ];
}

function getContentLangCodes() {
  return getContentLangOptionsSafe().map((x) => x.code).filter(Boolean);
}

function makeEmptyLangTextMap() {
  const out = {};
  getContentLangCodes().forEach((code) => { out[code] = ""; });
  return out;
}

function normalizeLangTextMap(src) {
  const out = makeEmptyLangTextMap();
  const raw = src || {};
  Object.keys(out).forEach((k) => {
    out[k] = safeStr(raw[k]);
  });
  return out;
}

function genId(prefix) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}

function isCloudFileId(s) {
  return /^cloud:\/\//.test(safeStr(s));
}

function basenameFromPathLike(s) {
  const raw = safeStr(s);
  if (!raw) return "";
  const normalized = raw.replace(/\\/g, "/");
  const arr = normalized.split("/");
  return safeStr(arr[arr.length - 1] || "");
}

function normalizeGuideBlocksForStorage(blocks) {
  return safeArr(blocks).map((b) => ({
    _id: safeStr(b && b._id) || genId("egb"),
    titleByLang: normalizeLangTextMap(b && b.titleByLang),
    items: safeArr(b && b.items).map((it) => {
      const type = safeStr(it && it.type).toLowerCase();

      if (type === "text") {
        return {
          _id: safeStr(it && it._id) || genId("egi"),
          type: "text",
          textByLang: normalizeLangTextMap(it && it.textByLang)
        };
      }

      if (type === "image") {
        const rawUrl = safeStr(it && it.url);
        const fileId = isCloudFileId(rawUrl) ? rawUrl : safeStr(it && it.fileId);
        if (!fileId) throw new Error("Entry guide image must use cloud fileID");

        const fileName = safeStr(it && it.fileName) || basenameFromPathLike(fileId) || "image";
        const fileHash = safeStr(it && it.fileHash) || fnv1a32(`${fileId}|${fileName}`);

        return {
          _id: safeStr(it && it._id) || genId("egi"),
          type: "image",
          fileId,
          fileName,
          fileHash
        };
      }

      if (type === "file") {
        const rawUrl = safeStr(it && it.url);
        const fileId = isCloudFileId(rawUrl) ? rawUrl : safeStr(it && it.fileId);
        if (!fileId) throw new Error("Entry guide file must use cloud fileID");

        const displayName = safeStr(it && it.name) || safeStr(it && it.fileName) || basenameFromPathLike(fileId) || "file";
        const fileName = safeStr(it && it.fileName) || displayName;
        const fileHash = safeStr(it && it.fileHash) || fnv1a32(`${fileId}|${fileName}`);

        return {
          _id: safeStr(it && it._id) || genId("egi"),
          type: "file",
          fileId,
          fileName,
          fileHash,
          name: displayName
        };
      }

      throw new Error("Unsupported entry guide item type");
    })
  }));
}

async function getGuideByRole(role) {
  const rid = ensureAllowedRole(role);
  try {
    const res = await db.collection(COL_ENTRY_GUIDES).doc(rid).get();
    if (!res || !res.data) return null;
    return {
      _id: rid,
      ...res.data
    };
  } catch (_) {
    return null;
  }
}

async function createGuideIfMissing(role, createdBy) {
  const rid = ensureAllowedRole(role);
  let guide = await getGuideByRole(rid);
  if (guide) return guide;

  const langs = getContentLangCodes();
  const t = now();

  const guideData = {
    role: rid,
    created_at: t,
    updated_at: t,
    created_by: safeStr(createdBy) || "system",
    defaultLang: String(langs[0] || "eng"),
    blocks: []
  };

  await db.collection(COL_ENTRY_GUIDES).doc(rid).set({
    data: guideData
  });

  return {
    _id: rid,
    ...guideData
  };
}

async function getTempUrlMap(fileIds) {
  const ids = Array.from(new Set(safeArr(fileIds).map((x) => safeStr(x)).filter(Boolean)));
  if (!ids.length) return {};

  const res = await cloud.getTempFileURL({
    fileList: ids
  });

  const arr = (res && res.fileList) || [];
  const out = {};
  arr.forEach((x) => {
    const fid = safeStr(x.fileID);
    const temp = safeStr(x.tempFileURL);
    if (fid) out[fid] = temp || "";
  });
  return out;
}

async function materializeGuideForResponse(guide) {
  const src = guide || {};
  const rawBlocks = safeArr(src.blocks);

  const fileIds = [];
  rawBlocks.forEach((b) => {
    safeArr(b && b.items).forEach((it) => {
      if (it && (it.type === "image" || it.type === "file")) {
        const fid = safeStr(it.fileId || it.url);
        if (fid) fileIds.push(fid);
      }
    });
  });

  const tempMap = await getTempUrlMap(fileIds);

  const blocks = rawBlocks.map((b) => ({
    _id: safeStr(b && b._id),
    titleByLang: normalizeLangTextMap(b && b.titleByLang),
    items: safeArr(b && b.items).map((it) => {
      const type = safeStr(it && it.type).toLowerCase();

      if (type === "text") {
        return {
          _id: safeStr(it && it._id),
          type: "text",
          textByLang: normalizeLangTextMap(it && it.textByLang)
        };
      }

      if (type === "image") {
        const fileId = safeStr(it && (it.fileId || it.url));
        return {
          _id: safeStr(it && it._id),
          type: "image",
          url: tempMap[fileId] || "",
          fileId,
          fileName: safeStr(it && it.fileName),
          fileHash: safeStr(it && it.fileHash)
        };
      }

      return {
        _id: safeStr(it && it._id),
        type: "file",
        url: tempMap[safeStr(it && (it.fileId || it.url))] || "",
        fileId: safeStr(it && (it.fileId || it.url)),
        fileName: safeStr(it && it.fileName),
        fileHash: safeStr(it && it.fileHash),
        name: safeStr(it && it.name)
      };
    })
  }));

  return {
    _id: safeStr(src._id),
    role: safeStr(src.role),
    created_at: Number(src.created_at || 0),
    updated_at: Number(src.updated_at || 0),
    created_by: safeStr(src.created_by),
    defaultLang: safeStr(src.defaultLang || "eng") || "eng",
    blocks
  };
}

async function entryGuideGet({ data }) {
  const role = ensureAllowedRole((data && data.role) || "");
  const guide = await createGuideIfMissing(role, "system");
  const materialized = await materializeGuideForResponse(guide);
  return { ok: true, guide: materialized };
}

async function adminEntryGuideGet({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "");
  const guide = await createGuideIfMissing(role, openid);
  const materialized = await materializeGuideForResponse(guide);
  return { ok: true, guide: materialized };
}

async function adminEntryGuideSave({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "");
  const defaultLang = safeStr((data && data.defaultLang) || "eng") || "eng";
  const blocks = normalizeGuideBlocksForStorage((data && data.blocks) || []);

  await createGuideIfMissing(role, openid);

  await db.collection(COL_ENTRY_GUIDES).doc(role).update({
    data: {
      defaultLang,
      blocks,
      updated_at: now()
    }
  });

  const saved = await getGuideByRole(role);
  const materialized = await materializeGuideForResponse(saved);
  return { ok: true, guide: materialized };
}

module.exports = {
  entryGuideGet,
  adminEntryGuideGet,
  adminEntryGuideSave
};