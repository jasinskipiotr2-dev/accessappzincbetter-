// cloudfunctions/app/handlers/entry_guide.js
import { cloud, db } from "../bootstrap";
import { findMe } from "../db";
import { ROLE } from "../constants";
import { now } from "../utils";
import { requireAdmin, requireRole } from "../validators";
import { safeStr, safeArr, getContentLangCodes, normalizeLangTextMap } from "./_content_lang";
import { isCloudFileId, basenameFromPathLike, fnv1a32 } from "./_filekit";

const COL_ENTRY_GUIDES = "entry_guides";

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

function genId(prefix) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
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

      // REAL storage:
      // require cloud fileId, and persist normalized file metadata without temp URL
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

        const name =
          safeStr(it && it.name) ||
          safeStr(it && it.fileName) ||
          basenameFromPathLike(fileId) ||
          "file";
        const fileName = safeStr(it && it.fileName) || name;
        const fileHash = safeStr(it && it.fileHash) || fnv1a32(`${fileId}|${fileName}`);

        return {
          _id: safeStr(it && it._id) || genId("egi"),
          type: "file",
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
      const type = safeStr(it && it.type).toLowerCase();
      if (type === "image" || type === "file") {
        const fid = safeStr(it && (it.fileId || it.url));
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

      const fileId = safeStr(it && (it.fileId || it.url));
      return {
        _id: safeStr(it && it._id),
        type: "file",
        url: tempMap[fileId] || "",
        fileId,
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

export async function entryGuideGet({ data }) {
  const role = ensureAllowedRole((data && data.role) || "");
  const guide = await createGuideIfMissing(role, "system");
  return { ok: true, guide: await materializeGuideForResponse(guide) };
}

export async function adminEntryGuideGet({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "");
  const guide = await createGuideIfMissing(role, openid);
  return { ok: true, guide: await materializeGuideForResponse(guide) };
}

export async function adminEntryGuideSave({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "");
  const defaultLang = safeStr((data && data.defaultLang) || getContentLangCodes()[0] || "eng");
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
  return { ok: true, guide: await materializeGuideForResponse(saved) };
}