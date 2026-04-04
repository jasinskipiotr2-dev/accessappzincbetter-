// miniprogram/cloud/fake/handlers/entry_guide.js
const { ROLE } = require("../constants");
const { genId, findMe } = require("../db");
const { now, ensureAllowedRole } = require("../utils");
const { requireAdmin } = require("../validators");
const { safeStr, safeArr, getContentLangCodes, normalizeLangTextMap } = require("./_content_lang");
const { basenameFromPathLike, fnv1a32 } = require("./_filekit");

function getStore(db) {
  return db;
}

const COL_ENTRY_GUIDES = "entry_guides";

function isSeniorPlus(role) {
  const r = String(role || "");
  return r === ROLE.SUPER || r === ROLE.SENIOR;
}

async function assertSeniorPlus(db, openid) {
  const me = requireAdmin(await findMe(db, openid));
  if (!isSeniorPlus(me && me.role)) throw new Error("Permission denied");
  return me;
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
        const url = safeStr(it && it.url);
        const fileId = safeStr(it && it.fileId);
        const fileName = safeStr(it && it.fileName) || basenameFromPathLike(url) || "image";
        const fileHash = safeStr(it && it.fileHash) || fnv1a32(`${url || fileId}|${fileName}`);

        return {
          _id: safeStr(it && it._id) || genId("egi"),
          type: "image",
          url,
          fileId,
          fileName,
          fileHash
        };
      }

      if (type === "file") {
        const url = safeStr(it && it.url);
        const fileId = safeStr(it && it.fileId);
        const name =
          safeStr(it && it.name) ||
          safeStr(it && it.fileName) ||
          basenameFromPathLike(url) ||
          "file";
        const fileName = safeStr(it && it.fileName) || name;
        const fileHash = safeStr(it && it.fileHash) || fnv1a32(`${url || fileId}|${fileName}`);

        return {
          _id: safeStr(it && it._id) || genId("egi"),
          type: "file",
          url,
          fileId,
          fileName,
          fileHash,
          name
        };
      }

      throw new Error("Unsupported entry guide item type");
    })
  }));
}

async function getGuideByRole(db, role) {
  const store = getStore(db);
  ensureFakeEntryGuideDbShape(store);

  const rid = ensureAllowedRole(role);
  return safeArr(store[COL_ENTRY_GUIDES]).find((g) => safeStr(g && g.role) === rid) || null;
}

async function createGuideIfMissing(db, role, createdBy) {
  const store = getStore(db);
  ensureFakeEntryGuideDbShape(store);

  const rid = ensureAllowedRole(role);
  let guide = await getGuideByRole(store, rid);
  if (guide) return guide;

  const langs = getContentLangCodes();
  const t = now();

  const guideData = {
    _id: genId("eg"),
    role: rid,
    created_at: t,
    updated_at: t,
    created_by: safeStr(createdBy) || "system",
    defaultLang: String(langs[0] || "eng"),
    blocks: []
  };

  store[COL_ENTRY_GUIDES].push(guideData);
  return guideData;
}

async function materializeGuideForResponse(db, guide) {
  const src = guide || {};
  const rawBlocks = safeArr(src.blocks);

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
        return {
          _id: safeStr(it && it._id),
          type: "image",
          url: safeStr(it && it.url),
          fileId: safeStr(it && it.fileId),
          fileName: safeStr(it && it.fileName),
          fileHash: safeStr(it && it.fileHash)
        };
      }

      return {
        _id: safeStr(it && it._id),
        type: "file",
        url: safeStr(it && it.url),
        fileId: safeStr(it && it.fileId),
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

async function entryGuideGet(ctx) {
  const { db, data, setDb } = ctx;
  const store = getStore(db);
  ensureFakeEntryGuideDbShape(store);

  const role = ensureAllowedRole((data && data.role) || "");
  let guide = await getGuideByRole(store, role);

  if (!guide) {
    guide = await createGuideIfMissing(store, role, "system");
    guide.updated_at = now();
  }

  setDb(store);
  return { ok: true, guide: await materializeGuideForResponse(store, guide) };
}

async function adminEntryGuideGet(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);
  ensureFakeEntryGuideDbShape(store);

  await assertSeniorPlus(store, requesterOpenid);

  const role = ensureAllowedRole((data && data.role) || "");
  let guide = await getGuideByRole(store, role);

  if (!guide) {
    guide = await createGuideIfMissing(store, role, requesterOpenid);
    guide.updated_at = now();
  }

  setDb(store);
  return { ok: true, guide: await materializeGuideForResponse(store, guide) };
}

async function adminEntryGuideSave(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);
  ensureFakeEntryGuideDbShape(store);

  await assertSeniorPlus(store, requesterOpenid);

  const role = ensureAllowedRole((data && data.role) || "");
  const defaultLang = safeStr((data && data.defaultLang) || getContentLangCodes()[0] || "eng");
  const blocks = normalizeGuideBlocksForStorage((data && data.blocks) || []);

  const guide = await createGuideIfMissing(store, role, requesterOpenid);

  guide.defaultLang = defaultLang;
  guide.blocks = blocks;
  guide.updated_at = now();

  setDb(store);
  return { ok: true, guide: await materializeGuideForResponse(store, guide) };
}

/* =========================
 * FAKE-only helpers
 * - local array storage shape
 * - demo guide content is seeded in seed.js
 * ========================= */

function ensureFakeEntryGuideDbShape(db) {
  db[COL_ENTRY_GUIDES] = db[COL_ENTRY_GUIDES] || [];
  return db;
}

module.exports = {
  entryGuideGet,
  adminEntryGuideGet,
  adminEntryGuideSave
};