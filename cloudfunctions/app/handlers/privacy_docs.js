// cloudfunctions/app/handlers/privacy_docs.js
const cloud = require("wx-server-sdk");
const { findMe } = require("../db");
const { now, safeStr } = require("../utils");
const { getContentLangCodes, normalizeLangTextMap } = require("./_content_lang");

const db = cloud.database();

const COL_VERSIONS = "privacy_doc_versions";
const COL_CURRENT = "privacy_docs_current";
const COL_CONSENTS = "user_privacy_consents";
const DOC_KEYS = ["terms", "privacy"];

function normalizeFilesByLang(input) {
  const out = {};
  (getContentLangCodes() || []).forEach((lang) => {
    const f = input && input[lang];
    out[lang] = f
      ? {
          fileId: safeStr(f.fileId),
          cloudPath: safeStr(f.cloudPath),
          fileName: safeStr(f.fileName),
          fileHash: safeStr(f.fileHash),
          localPath: safeStr(f.localPath)
        }
      : null;
  });
  return out;
}

function buildEmptyFilesByLang() {
  const out = {};
  (getContentLangCodes() || []).forEach((lang) => {
    out[lang] = null;
  });
  return out;
}

function fileExists(file) {
  return !!(
    file &&
    (
      safeStr(file.fileId) ||
      safeStr(file.cloudPath) ||
      safeStr(file.localPath) ||
      safeStr(file.fileName)
    )
  );
}

function versionHasFileAtLang(ver, lang) {
  const filesByLang = normalizeFilesByLang((ver && ver.filesByLang) || {});
  return fileExists(filesByLang[safeStr(lang)]);
}

function pickLangValue(map, lang, fallbackLang) {
  const ordered = [];
  const seen = new Set();

  [lang, fallbackLang, ...(getContentLangCodes() || [])].forEach((code) => {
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

function pickFile(filesByLang, lang, fallbackLang) {
  const ordered = [];
  const seen = new Set();

  [lang, fallbackLang, ...(getContentLangCodes() || [])].forEach((code) => {
    const key = safeStr(code);
    if (!key || seen.has(key)) return;
    seen.add(key);
    ordered.push(key);
  });

  for (const code of ordered) {
    const file = filesByLang && filesByLang[code];
    if (file && (file.fileId || file.localPath)) return file;
  }
  return null;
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
    await db.collection(COL_CURRENT).doc(existing._id).update({ data: payload });
    return { ...existing, ...payload };
  }

  await db.collection(COL_CURRENT).add({ data: payload });
  return payload;
}

async function getAllVersions() {
  const rows = await listAll(COL_VERSIONS);
  return rows
    .filter((x) => x && DOC_KEYS.includes(safeStr(x.docKey)))
    .sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));
}

async function getVersionById(versionId) {
  try {
    const r = await db.collection(COL_VERSIONS).doc(versionId).get();
    return r && r.data ? r.data : null;
  } catch (_) {
    return null;
  }
}

function buildVersionsByDoc(rows) {
  const out = { terms: [], privacy: [] };

  rows.forEach((x) => {
    const docKey = safeStr(x.docKey);
    if (!DOC_KEYS.includes(docKey)) return;

    out[docKey].push({
      _id: x._id,
      docKey,
      versionName: safeStr(x.versionName),
      defaultLang: safeStr(x.defaultLang) || safeStr((getContentLangCodes() || [])[0]),
      titleByLang: normalizeLangTextMap(x.titleByLang || {}),
      contentByLang: normalizeLangTextMap(x.contentByLang || {}),
      filesByLang: normalizeFilesByLang(x.filesByLang || {}),
      isArchived: !!x.isArchived,
      created_at: Number(x.created_at || 0),
      updated_at: Number(x.updated_at || 0)
    });
  });

  return out;
}

function buildVersionName(rows, docKey) {
  const d = new Date();
  const base = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const exists = rows.filter((x) => safeStr(x.docKey) === docKey && safeStr(x.versionName).startsWith(base));
  if (!exists.length) return base;
  return `${base}-${exists.length + 1}`;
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

async function isPublishedVersion(versionId) {
  const current = await getCurrentRecord();
  const vid = safeStr(versionId);
  return (
    safeStr(current && current.termsVersionId) === vid ||
    safeStr(current && current.privacyVersionId) === vid
  );
}

/* =========================
 * USER
 * ========================= */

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

  const docs = [terms, privacy]
    .filter(Boolean)
    .map((x) => {
      const defaultLang = safeStr(x.defaultLang) || safeStr((getContentLangCodes() || [])[0]);
      const title = pickLangValue(x.titleByLang || {}, lang, defaultLang);
      const file = pickFile(normalizeFilesByLang(x.filesByLang || {}), lang, defaultLang) || null;

      return {
        docKey: safeStr(x.docKey),
        versionId: safeStr(x._id),
        title,
        content: "",
        fileId: safeStr(file && file.fileId),
        cloudPath: safeStr(file && file.cloudPath),
        fileName: safeStr(file && file.fileName),
        localPath: safeStr(file && file.localPath)
      };
    });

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
    await db.collection(COL_CONSENTS).doc(existing._id).update({ data: payload });
  } else {
    await db.collection(COL_CONSENTS).add({
      data: {
        ...payload,
        created_at: t
      }
    });
  }

  return { ok: true, acceptedAt: t };
}

/* =========================
 * ADMIN
 * ========================= */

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
    versionsByDoc: buildVersionsByDoc(versions)
  };
}

async function adminPrivacyDocVersionCreate(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const docKey = safeStr(ctx && ctx.data && ctx.data.docKey);
  if (!DOC_KEYS.includes(docKey)) throw new Error("Invalid docKey");

  const versions = await getAllVersions();
  const latest = versions.find((x) => safeStr(x.docKey) === docKey) || null;

  const t = now();
  const row = {
    docKey,
    versionName: buildVersionName(versions, docKey),
    defaultLang: safeStr(latest && latest.defaultLang) || safeStr((getContentLangCodes() || [])[0]),
    titleByLang: normalizeLangTextMap(latest && latest.titleByLang),
    contentByLang: normalizeLangTextMap(latest && latest.contentByLang),
    filesByLang: buildEmptyFilesByLang(),
    isArchived: false,
    created_at: t,
    updated_at: t,
    created_by: safeStr(ctx.requesterOpenid)
  };

  const r = await db.collection(COL_VERSIONS).add({ data: row });
  return { ok: true, versionId: r._id };
}

async function adminPrivacyDocVersionUpdateContent(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const data = (ctx && ctx.data) || {};
  const versionId = safeStr(data.versionId);
  if (!versionId) throw new Error("Missing versionId");

  await assertVersionExists(versionId);

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      defaultLang: safeStr(data.defaultLang) || safeStr((getContentLangCodes() || [])[0]),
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
  if (!(getContentLangCodes() || []).includes(lang)) throw new Error("Invalid lang");

  const row = await assertVersionExists(versionId);

  const filesByLang = normalizeFilesByLang(row.filesByLang || {});
  filesByLang[lang] = {
    fileId: safeStr(data.fileId),
    cloudPath: safeStr(data.cloudPath),
    fileName: safeStr(data.fileName),
    fileHash: safeStr(data.fileHash),
    localPath: safeStr(data.localPath)
  };

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      filesByLang,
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
  if (!(getContentLangCodes() || []).includes(lang)) throw new Error("Invalid lang");

  const row = await assertVersionExists(versionId);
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
  if (!(getContentLangCodes() || []).includes(lang)) throw new Error("Invalid lang");

  const row = await assertVersionExists(versionId);
  if (safeStr(row.defaultLang) === lang) {
    throw new Error("Default language file cannot be deleted");
  }

  const filesByLang = normalizeFilesByLang(row.filesByLang || {});
  filesByLang[lang] = null;

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      filesByLang,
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

  await assertVersionExists(versionId);
  if (await isPublishedVersion(versionId)) {
    throw new Error("Published version cannot be archived");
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

  await assertVersionExists(versionId);

  if (await isPublishedVersion(versionId)) {
    throw new Error("Published version cannot be deleted");
  }

  await db.collection(COL_VERSIONS).doc(versionId).remove();
  return { ok: true };
}

async function adminPrivacyDocPublishSet(ctx) {
  await assertAdmin(ctx.requesterOpenid);

  const data = (ctx && ctx.data) || {};
  const docKey = safeStr(data.docKey);
  const versionId = safeStr(data.versionId);

  if (!DOC_KEYS.includes(docKey)) throw new Error("Invalid docKey");
  if (!versionId) throw new Error("Missing versionId");

  const ver = await assertVersionExists(versionId);
  if (!!ver.isArchived) throw new Error("Archived version cannot be published");

  const current = await getCurrentRecord();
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
  adminPrivacyDocPublishSet
};