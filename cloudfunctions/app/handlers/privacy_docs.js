// cloudfunctions/app/handlers/privacy_docs.js
const cloud = require("wx-server-sdk");
const { findMe } = require("../db");
const { now, safeStr } = require("../utils");
const { getContentLangCodes, normalizeLangTextMap } = require("./_content_lang");
const {
  filePresent,
  makeEmptyFileRef,
  ensureFilesByLangAllKeys,
  pickFileSmart,
  normalizeFileRef,
  pickDefaultLangForCreate
} = require("./_filekit");

const db = cloud.database();
const _ = db.command;

const COL_VERSIONS = "privacy_doc_versions";
const COL_CURRENT = "privacy_docs_current";
const COL_CONSENTS = "user_privacy_consents";
const DOC_KEYS = ["terms", "privacy"];

function contentLangCodes() {
  return getContentLangCodes() || [];
}

function firstContentLang() {
  return safeStr(contentLangCodes()[0]) || "eng";
}

function normalizeFilesByLang(input) {
  const out = {};

  contentLangCodes().forEach((lang) => {
    out[lang] = normalizeFileRef((input && input[lang]) || makeEmptyFileRef());
  });

  return out;
}

function buildEmptyFilesByLang() {
  const out = {};

  contentLangCodes().forEach((lang) => {
    out[lang] = makeEmptyFileRef();
  });

  return out;
}

function versionHasAnyFile(ver) {
  const files = (ver && ver.filesByLang) || {};

  return Object.keys(files).some((k) => filePresent(files[k]));
}

function versionHasFileAtLang(ver, lang) {
  const filesByLang = normalizeFilesByLang((ver && ver.filesByLang) || {});

  return filePresent(filesByLang[safeStr(lang)]);
}

function pickLangValue(map, lang, fallbackLang) {
  const ordered = [];
  const seen = new Set();

  [lang, fallbackLang, ...contentLangCodes()].forEach((code) => {
    const key = safeStr(code);

    if (!key || seen.has(key)) return;

    seen.add(key);
    ordered.push(key);
  });

  for (const code of ordered) {
    const value = safeStr(map && map[code]);

    if (value) return value;
  }

  return "";
}

async function getTempUrlMapByFileIds(fileIds) {
  const ids = Array.from(
    new Set((fileIds || []).map((x) => safeStr(x)).filter(Boolean))
  );
  const out = {};

  if (!ids.length) return out;

  try {
    const r = await cloud.getTempFileURL({
      fileList: ids
    });

    const list = (r && r.fileList) || [];

    list.forEach((x) => {
      const fileId = safeStr(x && (x.fileID || x.fileId || x.fileid));
      const tempUrl = safeStr(x && (x.tempFileURL || x.tempFileUrl));
      const status = Number((x && x.status) || 0);
      const errMsg = safeStr(x && (x.errMsg || x.errmsg));

      if (!fileId) return;

      out[fileId] = {
        tempUrl,
        status,
        errMsg
      };
    });
  } catch (e) {
    console.error("[privacy_docs] getTempFileURL failed:", e);
  }

  return out;
}

function getTempUrlInfo(tempUrlMap, fileId) {
  const fid = safeStr(fileId);

  if (!fid) {
    return {
      tempUrl: "",
      tempUrlStatus: 0,
      tempUrlError: ""
    };
  }

  const item = tempUrlMap[fid] || {};

  return {
    tempUrl: safeStr(item.tempUrl),
    tempUrlStatus: Number(item.status || 0),
    tempUrlError: safeStr(item.errMsg)
  };
}

function normalizeOrderIndex(x, fallback) {
  const n = Number(x);

  return Number.isFinite(n) ? n : fallback;
}

function sortVersions(rows) {
  return rows.slice().sort((a, b) => {
    const ao = normalizeOrderIndex(a.orderIndex, Number.MAX_SAFE_INTEGER);
    const bo = normalizeOrderIndex(b.orderIndex, Number.MAX_SAFE_INTEGER);

    if (ao !== bo) return ao - bo;

    return Number(b.created_at || 0) - Number(a.created_at || 0);
  });
}

async function listAll(collectionName) {
  try {
    const r = await db.collection(collectionName).get();

    return (r && r.data) || [];
  } catch (_) {
    return [];
  }
}

async function getCurrentRecord() {
  try {
    const r = await db.collection(COL_CURRENT).where({ bundleKey: "current" }).limit(1).get();

    return (r.data && r.data[0]) || null;
  } catch (_) {
    return null;
  }
}

async function setCurrentRecord(next) {
  const existing = await getCurrentRecord();

  const payload = {
    bundleKey: "current",
    termsVersionId: safeStr(next.termsVersionId),
    privacyVersionId: safeStr(next.privacyVersionId),
    updated_at: now(),
    published_by: safeStr(next.published_by)
  };

  if (existing && existing._id) {
    await db.collection(COL_CURRENT).doc(existing._id).update({
      data: payload
    });

    return {
      ...existing,
      ...payload
    };
  }

  await db.collection(COL_CURRENT).add({
    data: payload
  });

  return payload;
}

async function getAllVersions() {
  const rows = await listAll(COL_VERSIONS);

  return sortVersions(rows.filter((x) => x && DOC_KEYS.includes(safeStr(x.docKey))));
}

async function getVersionById(versionId) {
  try {
    const r = await db.collection(COL_VERSIONS).doc(versionId).get();

    return r && r.data ? r.data : null;
  } catch (_) {
    return null;
  }
}

function isCurrentPublishedByCurrent(current, versionId) {
  const vid = safeStr(versionId);

  return (
    safeStr(current && current.termsVersionId) === vid ||
    safeStr(current && current.privacyVersionId) === vid
  );
}

function normalizeVersionForUi(row, current) {
  const docKey = safeStr(row.docKey);
  const ver = {
    ...row,
    titleByLang: normalizeLangTextMap(row.titleByLang || {}),
    filesByLang: normalizeFilesByLang(row.filesByLang || {})
  };

  ensureFilesByLangAllKeys(ver, contentLangCodes());

  return {
    _id: ver._id,
    docKey,
    versionName: safeStr(ver.versionName),
    defaultLang: safeStr(ver.defaultLang) || firstContentLang(),
    titleByLang: ver.titleByLang || {},
    contentByLang: normalizeLangTextMap(ver.contentByLang || {}),
    filesByLang: ver.filesByLang || {},
    isArchived: !!ver.isArchived,
    hasEverPublished: !!ver.hasEverPublished,
    isCurrentPublished: isCurrentPublishedByCurrent(current, ver._id),
    firstPublishedAt: Number(ver.firstPublishedAt || 0),
    lastPublishedAt: Number(ver.lastPublishedAt || 0),
    orderIndex: normalizeOrderIndex(ver.orderIndex, Number.MAX_SAFE_INTEGER),
    created_at: Number(ver.created_at || 0),
    updated_at: Number(ver.updated_at || 0)
  };
}

function buildVersionsByDoc(rows, current) {
  const out = {
    terms: [],
    privacy: []
  };

  sortVersions(rows).forEach((x) => {
    const docKey = safeStr(x.docKey);

    if (!DOC_KEYS.includes(docKey)) return;

    out[docKey].push(normalizeVersionForUi(x, current));
  });

  return out;
}

function buildVersionName(rows, docKey) {
  const d = new Date();
  const base = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const exists = rows.filter(
    (x) => safeStr(x.docKey) === docKey && safeStr(x.versionName).startsWith(base)
  );

  if (!exists.length) return base;

  return `${base}-${exists.length + 1}`;
}

function getNextOrderIndex(rows, docKey) {
  const scoped = rows.filter((x) => safeStr(x.docKey) === safeStr(docKey));

  if (!scoped.length) return 1;

  let max = 0;

  scoped.forEach((x) => {
    const n = normalizeOrderIndex(x.orderIndex, 0);

    if (n > max) max = n;
  });

  return max + 1;
}

async function assertAdmin(openid) {
  const me = await findMe(db, openid);

  if (!me) throw new Error("Permission denied");

  return me;
}

async function findConsentByOpenid(openid) {
  try {
    const r = await db.collection(COL_CONSENTS).where({ openid: safeStr(openid) }).limit(1).get();

    return (r.data && r.data[0]) || null;
  } catch (_) {
    return null;
  }
}

async function assertVersionExists(versionId) {
  const row = await getVersionById(versionId);

  if (!row) throw new Error("Version not found");

  return row;
}

async function assertVersionEditable(versionId) {
  const row = await assertVersionExists(versionId);

  if (!!row.hasEverPublished) {
    throw new Error("Published version is read-only");
  }

  return row;
}

function validateDocKey(docKey) {
  if (!DOC_KEYS.includes(docKey)) {
    throw new Error("Invalid docKey");
  }
}

function validateLang(lang) {
  if (!contentLangCodes().includes(lang)) {
    throw new Error("Invalid lang");
  }
}

async function privacyConsentStatusGet(ctx) {
  const openid = safeStr(ctx && ctx.requesterOpenid);
  const current = await getCurrentRecord();
  const consent = openid ? await findConsentByOpenid(openid) : null;

  const termsVersionId = safeStr(current && current.termsVersionId);
  const privacyVersionId = safeStr(current && current.privacyVersionId);
  const acceptedTermsVersionId = safeStr(consent && consent.termsVersionId);
  const acceptedPrivacyVersionId = safeStr(consent && consent.privacyVersionId);

  const hasCurrent = !!(termsVersionId || privacyVersionId);
  const consentRequired = hasCurrent && (
    termsVersionId !== acceptedTermsVersionId ||
    privacyVersionId !== acceptedPrivacyVersionId
  );

  return {
    ok: true,
    consentRequired,
    termsVersionId,
    privacyVersionId,
    acceptedTermsVersionId,
    acceptedPrivacyVersionId,
    acceptedAt: Number((consent && consent.acceptedAt) || 0)
  };
}

async function privacyConsentGetCurrent(ctx) {
  const lang = safeStr(ctx && ctx.data && ctx.data.lang);
  const current = await getCurrentRecord();
  const versions = await getAllVersions();

  const terms = versions.find((x) => x && x._id === safeStr(current && current.termsVersionId)) || null;
  const privacy = versions.find((x) => x && x._id === safeStr(current && current.privacyVersionId)) || null;

  const pickedDocs = [terms, privacy]
    .filter(Boolean)
    .map((raw) => {
      const ver = {
        ...raw,
        titleByLang: normalizeLangTextMap(raw.titleByLang || {}),
        filesByLang: normalizeFilesByLang(raw.filesByLang || {})
      };

      ensureFilesByLangAllKeys(ver, contentLangCodes());

      const defaultLang = safeStr(ver.defaultLang) || firstContentLang();
      const title = pickLangValue(ver.titleByLang || {}, lang, defaultLang);
      const picked = pickFileSmart(ver, lang);
      const file = picked.file || makeEmptyFileRef();

      return {
        docKey: safeStr(ver.docKey),
        versionId: safeStr(ver._id),
        title,
        content: "",
        fileId: safeStr(file.fileId),
        cloudPath: safeStr(file.cloudPath),
        fileName: safeStr(file.fileName),
        fileHash: safeStr(file.fileHash),
        localPath: "",
        localKey: ""
      };
    });

  const tempUrlMap = await getTempUrlMapByFileIds(pickedDocs.map((x) => x.fileId));

  const docs = pickedDocs.map((doc) => ({
    ...doc,
    ...getTempUrlInfo(tempUrlMap, doc.fileId)
  }));

  return {
    ok: true,
    termsVersionId: safeStr(current && current.termsVersionId),
    privacyVersionId: safeStr(current && current.privacyVersionId),
    docs
  };
}

async function privacyConsentSubmit(ctx) {
  const openid = safeStr(ctx && ctx.requesterOpenid);
  const data = (ctx && ctx.data) || {};

  if (!openid) throw new Error("Missing openid");
  if (!data.agree) throw new Error("Agreement required");

  const current = await getCurrentRecord();
  const termsVersionId = safeStr(current && current.termsVersionId);
  const privacyVersionId = safeStr(current && current.privacyVersionId);

  if (!termsVersionId || !privacyVersionId) throw new Error("No published privacy docs");

  if (
    safeStr(data.termsVersionId) !== termsVersionId ||
    safeStr(data.privacyVersionId) !== privacyVersionId
  ) {
    throw new Error("Version changed, please reload");
  }

  const t = now();
  const existing = await findConsentByOpenid(openid);

  const payload = {
    openid,
    termsVersionId,
    privacyVersionId,
    acceptedAt: t,
    lang: safeStr(data.lang),
    updated_at: t
  };

  if (existing && existing._id) {
    await db.collection(COL_CONSENTS).doc(existing._id).update({
      data: payload
    });
  } else {
    await db.collection(COL_CONSENTS).add({
      data: {
        ...payload,
        created_at: t
      }
    });
  }

  return {
    ok: true,
    acceptedAt: t
  };
}

async function adminPrivacyDocsGet(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const versions = await getAllVersions();
  const current = await getCurrentRecord();

  return {
    ok: true,
    current: {
      termsVersionId: safeStr(current && current.termsVersionId),
      privacyVersionId: safeStr(current && current.privacyVersionId),
      updated_at: Number((current && current.updated_at) || 0)
    },
    versionsByDoc: buildVersionsByDoc(versions, current)
  };
}

async function adminPrivacyDocVersionCreate(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const docKey = safeStr(ctx && ctx.data && ctx.data.docKey);

  validateDocKey(docKey);

  const versions = await getAllVersions();
  const latest = versions.find((x) => safeStr(x.docKey) === docKey) || null;

  const latestFiles = latest
    ? normalizeFilesByLang(latest.filesByLang || {})
    : buildEmptyFilesByLang();
  const defaultLang =
    pickDefaultLangForCreate(latestFiles, latest && latest.defaultLang) ||
    firstContentLang();

  const t = now();
  const row = {
    docKey,
    versionName: buildVersionName(versions, docKey),
    defaultLang,
    titleByLang: normalizeLangTextMap(latest && latest.titleByLang),
    contentByLang: normalizeLangTextMap(latest && latest.contentByLang),
    filesByLang: buildEmptyFilesByLang(),
    isArchived: false,
    hasEverPublished: false,
    firstPublishedAt: 0,
    lastPublishedAt: 0,
    orderIndex: getNextOrderIndex(versions, docKey),
    created_at: t,
    updated_at: t,
    created_by: safeStr(ctx.requesterOpenid)
  };

  const r = await db.collection(COL_VERSIONS).add({
    data: row
  });

  return {
    ok: true,
    versionId: r._id
  };
}

async function adminPrivacyDocVersionUpdateContent(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const data = (ctx && ctx.data) || {};
  const versionId = safeStr(data.versionId);

  if (!versionId) throw new Error("Missing versionId");

  const row = await assertVersionEditable(versionId);
  const nextDefaultLang = safeStr(data.defaultLang) || firstContentLang();

  if (versionHasAnyFile(row) && !versionHasFileAtLang(row, nextDefaultLang)) {
    throw new Error("Default language must have a file");
  }

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      defaultLang: nextDefaultLang,
      updated_at: now()
    }
  });

  return { ok: true };
}

async function adminPrivacyDocVersionUpsertLangFile(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const data = (ctx && ctx.data) || {};
  const versionId = safeStr(data.versionId);
  const lang = safeStr(data.lang);

  validateLang(lang);

  const row = await assertVersionEditable(versionId);
  const filesByLang = normalizeFilesByLang(row.filesByLang || {});

  filesByLang[lang] = normalizeFileRef({
    fileId: safeStr(data.fileId),
    cloudPath: safeStr(data.cloudPath),
    fileName: safeStr(data.fileName),
    fileHash: safeStr(data.fileHash),
    localPath: ""
  });

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      filesByLang: _.set(filesByLang),
      updated_at: now()
    }
  });

  return { ok: true };
}

async function adminPrivacyDocVersionSetDefaultLang(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const data = (ctx && ctx.data) || {};
  const versionId = safeStr(data.versionId);
  const lang = safeStr(data.lang);

  if (!versionId) throw new Error("Missing versionId");

  validateLang(lang);

  const row = await assertVersionEditable(versionId);

  if (!versionHasFileAtLang(row, lang)) {
    throw new Error("Default language must have a file");
  }

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      defaultLang: lang,
      updated_at: now()
    }
  });

  return { ok: true };
}

async function adminPrivacyDocVersionDeleteLangFile(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const data = (ctx && ctx.data) || {};
  const versionId = safeStr(data.versionId);
  const lang = safeStr(data.lang);

  if (!versionId) throw new Error("Missing versionId");

  validateLang(lang);

  const row = await assertVersionEditable(versionId);

  if (safeStr(row.defaultLang) === lang) {
    throw new Error("Default language file cannot be deleted");
  }

  const filesByLang = normalizeFilesByLang(row.filesByLang || {});

  filesByLang[lang] = makeEmptyFileRef();

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      filesByLang: _.set(filesByLang),
      updated_at: now()
    }
  });

  return { ok: true };
}

async function adminPrivacyDocVersionSetArchived(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const data = (ctx && ctx.data) || {};
  const versionId = safeStr(data.versionId);

  if (!versionId) throw new Error("Missing versionId");

  const row = await assertVersionExists(versionId);

  if (isCurrentPublishedByCurrent(await getCurrentRecord(), row._id)) {
    throw new Error("Current published version cannot be archived");
  }

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      isArchived: !!data.isArchived,
      updated_at: now()
    }
  });

  return { ok: true };
}

async function adminPrivacyDocVersionDelete(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const data = (ctx && ctx.data) || {};
  const versionId = safeStr(data.versionId);

  if (!versionId) throw new Error("Missing versionId");

  const row = await assertVersionExists(versionId);

  if (isCurrentPublishedByCurrent(await getCurrentRecord(), row._id)) {
    throw new Error("Current published version cannot be deleted");
  }

  if (!!row.hasEverPublished) {
    throw new Error("Published history version cannot be deleted");
  }

  await db.collection(COL_VERSIONS).doc(versionId).remove();

  return { ok: true };
}

async function adminPrivacyDocPublishSet(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const data = (ctx && ctx.data) || {};
  const docKey = safeStr(data.docKey);
  const versionId = safeStr(data.versionId);

  validateDocKey(docKey);

  if (!versionId) throw new Error("Missing versionId");

  const ver = await assertVersionExists(versionId);

  if (!!ver.isArchived) throw new Error("Archived version cannot be published");
  if (!versionHasAnyFile(ver)) throw new Error("Cannot publish empty version");

  const current = await getCurrentRecord();
  const prevCurrentId = docKey === "terms"
    ? safeStr(current && current.termsVersionId)
    : safeStr(current && current.privacyVersionId);

  const t = now();

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      hasEverPublished: true,
      firstPublishedAt: Number(ver.firstPublishedAt || 0) || t,
      lastPublishedAt: t,
      updated_at: t
    }
  });

  const allVersions = await getAllVersions();
  const scoped = allVersions.filter((x) => safeStr(x.docKey) === docKey);

  const orderedIds = [
    versionId,
    ...(prevCurrentId && prevCurrentId !== versionId ? [prevCurrentId] : []),
    ...scoped
      .map((x) => safeStr(x._id))
      .filter((id) => id && id !== versionId && id !== prevCurrentId)
  ];

  await Promise.all(
    orderedIds.map((id, idx) =>
      db.collection(COL_VERSIONS).doc(id).update({
        data: {
          orderIndex: idx + 1,
          updated_at: now()
        }
      })
    )
  );

  const next = {
    termsVersionId: safeStr(current && current.termsVersionId),
    privacyVersionId: safeStr(current && current.privacyVersionId),
    published_by: safeStr(ctx.requesterOpenid)
  };

  if (docKey === "terms") next.termsVersionId = versionId;
  if (docKey === "privacy") next.privacyVersionId = versionId;

  await setCurrentRecord(next);

  return { ok: true };
}

async function adminPrivacyDocVersionsReorder(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const data = (ctx && ctx.data) || {};
  const docKey = safeStr(data.docKey);
  const orderedVersionIds = Array.isArray(data.orderedVersionIds)
    ? data.orderedVersionIds.map((x) => safeStr(x)).filter(Boolean)
    : [];

  validateDocKey(docKey);

  if (!orderedVersionIds.length) throw new Error("orderedVersionIds required");

  const versions = await getAllVersions();
  const scoped = versions.filter((x) => safeStr(x.docKey) === docKey);
  const scopedIds = scoped.map((x) => safeStr(x._id)).sort();
  const inputIds = orderedVersionIds.slice().sort();

  if (scopedIds.length !== inputIds.length) {
    throw new Error("Version list mismatch");
  }

  for (let i = 0; i < scopedIds.length; i += 1) {
    if (scopedIds[i] !== inputIds[i]) {
      throw new Error("Version list mismatch");
    }
  }

  await Promise.all(
    orderedVersionIds.map((id, idx) =>
      db.collection(COL_VERSIONS).doc(id).update({
        data: {
          orderIndex: idx + 1,
          updated_at: now()
        }
      })
    )
  );

  return { ok: true };
}

module.exports = {
  privacyConsentStatusGet,
  privacyConsentGetCurrent,
  privacyConsentSubmit,
  adminPrivacyDocsGet,
  adminPrivacyDocVersionCreate,
  adminPrivacyDocVersionUpdateContent,
  adminPrivacyDocVersionUpsertLangFile,
  adminPrivacyDocVersionSetDefaultLang,
  adminPrivacyDocVersionDeleteLangFile,
  adminPrivacyDocVersionSetArchived,
  adminPrivacyDocVersionDelete,
  adminPrivacyDocPublishSet,
  adminPrivacyDocVersionsReorder
};