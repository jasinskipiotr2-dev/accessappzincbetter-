// cloudfunctions/app/handlers/entry_guide.js
const { cloud } = require("../bootstrap");
const { ROLE } = require("../constants");
const { db: cloudDb, findMe } = require("../db");
const { now, ensureAllowedRole } = require("../utils");
const { requireAdmin } = require("../validators");
const {
  safeStr,
  safeArr,
  getContentLangCodes,
  normalizeLangTextMap
} = require("./_content_lang");
const {
  isCloudFileId,
  basenameFromPathLike,
  fnv1a32
} = require("./_filekit");

const COL_ENTRY_GUIDES = "entry_guides";

function getStore(db) {
  return db || cloudDb;
}

function randomId(prefix) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}

function isSeniorPlus(role) {
  const r = String(role || "");

  return r === ROLE.SUPER || r === ROLE.SENIOR;
}

async function assertSeniorPlus(db, openid) {
  const me = requireAdmin(await findMe(db, openid));

  if (!isSeniorPlus(me && me.role)) {
    throw new Error("Permission denied");
  }

  return me;
}

function normalizeTextItem(it) {
  return {
    _id: safeStr(it && it._id) || randomId("egi"),
    type: "text",
    textByLang: normalizeLangTextMap(it && it.textByLang)
  };
}

function normalizeImageItem(it) {
  const rawUrl = safeStr(it && it.url);
  const fileId = isCloudFileId(rawUrl) ? rawUrl : safeStr(it && it.fileId);

  if (!fileId) throw new Error("Entry guide image must use cloud fileID");

  const fileName = safeStr(it && it.fileName) || basenameFromPathLike(fileId) || "image";
  const fileHash = safeStr(it && it.fileHash) || fnv1a32(`${fileId}|${fileName}`);

  return {
    _id: safeStr(it && it._id) || randomId("egi"),
    type: "image",
    fileId,
    fileName,
    fileHash
  };
}

function normalizeFileItem(it) {
  const rawUrl = safeStr(it && it.url);
  const fileId = isCloudFileId(rawUrl) ? rawUrl : safeStr(it && it.fileId);

  if (!fileId) throw new Error("Entry guide file must use cloud fileID");

  const name =
    safeStr(it && it.name) ||
    safeStr(it && it.fileName) ||
    basenameFromPathLike(fileId) ||
    "file";
  const fileName = safeStr(it && it.fileName) || name;
  const fileHash = safeStr(it && it.fileHash) || fnv1a32(`${fileId}|${fileName}`);

  return {
    _id: safeStr(it && it._id) || randomId("egi"),
    type: "file",
    fileId,
    fileName,
    fileHash,
    name
  };
}

function normalizeGuideBlocksForStorage(blocks) {
  return safeArr(blocks).map((b) => ({
    _id: safeStr(b && b._id) || randomId("egb"),
    titleByLang: normalizeLangTextMap(b && b.titleByLang),
    items: safeArr(b && b.items).map((it) => {
      const type = safeStr(it && it.type).toLowerCase();

      if (type === "text") return normalizeTextItem(it);
      if (type === "image") return normalizeImageItem(it);
      if (type === "file") return normalizeFileItem(it);

      throw new Error("Unsupported entry guide item type");
    })
  }));
}

async function getGuideByRole(db, role) {
  const store = getStore(db);
  const rid = ensureAllowedRole(role);

  try {
    const res = await store.collection(COL_ENTRY_GUIDES).doc(rid).get();

    if (!res || !res.data) return null;

    return {
      _id: rid,
      ...res.data
    };
  } catch (_) {
    return null;
  }
}

async function createGuideIfMissing(db, role, createdBy) {
  const store = getStore(db);
  const rid = ensureAllowedRole(role);
  const guide = await getGuideByRole(store, rid);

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

  await store.collection(COL_ENTRY_GUIDES).doc(rid).set({
    data: guideData
  });

  return {
    _id: rid,
    ...guideData
  };
}

async function getTempUrlMap(fileIds) {
  const ids = Array.from(
    new Set(
      safeArr(fileIds)
        .map((x) => safeStr(x))
        .filter(Boolean)
    )
  );

  if (!ids.length) return {};

  const res = await cloud.getTempFileURL({
    fileList: ids
  });

  const arr = (res && res.fileList) || [];
  const out = {};

  arr.forEach((x) => {
    const fid = safeStr(x.fileID);
    const temp = safeStr(x.tempFileURL);

    if (fid) {
      out[fid] = temp || "";
    }
  });

  return out;
}

function collectGuideFileIds(blocks) {
  const fileIds = [];

  safeArr(blocks).forEach((b) => {
    safeArr(b && b.items).forEach((it) => {
      const type = safeStr(it && it.type).toLowerCase();

      if (type === "image" || type === "file") {
        const fid = safeStr(it && (it.fileId || it.url));

        if (fid) fileIds.push(fid);
      }
    });
  });

  return fileIds;
}

function materializeGuideItem(it, tempMap) {
  const type = safeStr(it && it.type).toLowerCase();

  if (type === "text") {
    return {
      _id: safeStr(it && it._id),
      type: "text",
      textByLang: normalizeLangTextMap(it && it.textByLang)
    };
  }

  const fileId = safeStr(it && (it.fileId || it.url));

  if (type === "image") {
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
    url: tempMap[fileId] || "",
    fileId,
    fileName: safeStr(it && it.fileName),
    fileHash: safeStr(it && it.fileHash),
    name: safeStr(it && it.name)
  };
}

async function materializeGuideForResponse(db, guide) {
  const src = guide || {};
  const rawBlocks = safeArr(src.blocks);
  const tempMap = await getTempUrlMap(collectGuideFileIds(rawBlocks));

  const blocks = rawBlocks.map((b) => ({
    _id: safeStr(b && b._id),
    titleByLang: normalizeLangTextMap(b && b.titleByLang),
    items: safeArr(b && b.items).map((it) => materializeGuideItem(it, tempMap))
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
  const { db, data } = ctx;
  const store = getStore(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const guide = await createGuideIfMissing(store, role, "system");

  return {
    ok: true,
    guide: await materializeGuideForResponse(store, guide)
  };
}

async function adminEntryGuideGet(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(store, requesterOpenid);

  const role = ensureAllowedRole((data && data.role) || "");
  const guide = await createGuideIfMissing(store, role, requesterOpenid);

  return {
    ok: true,
    guide: await materializeGuideForResponse(store, guide)
  };
}

async function adminEntryGuideSave(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(store, requesterOpenid);

  const role = ensureAllowedRole((data && data.role) || "");
  const defaultLang = safeStr((data && data.defaultLang) || getContentLangCodes()[0] || "eng");
  const blocks = normalizeGuideBlocksForStorage((data && data.blocks) || []);

  await createGuideIfMissing(store, role, requesterOpenid);

  await store.collection(COL_ENTRY_GUIDES).doc(role).update({
    data: {
      defaultLang,
      blocks,
      updated_at: now()
    }
  });

  const saved = await getGuideByRole(store, role);

  return {
    ok: true,
    guide: await materializeGuideForResponse(store, saved)
  };
}

module.exports = {
  entryGuideGet,
  adminEntryGuideGet,
  adminEntryGuideSave
};