// miniprogram/cloud/fake/handlers/privacy_docs.js
const { findMe, genId } = require("../db");
const { now, safeStr } = require("../utils");
const { getContentLangCodes, normalizeLangTextMap } = require("./_content_lang");
const {
  filePresent,
  makeEmptyFileRef,
  ensureFilesByLangAllKeys,
  pickFileSmart,
  normalizeFileRef,
  pickDefaultLangForCreate,
  hasWx,
  ensureDir,
  buildUserDataPath
} = require("./_filekit");

const COL_VERSIONS = "privacy_doc_versions";
const COL_CURRENT = "privacy_docs_current";
const COL_CONSENTS = "user_privacy_consents";
const DOC_KEYS = ["terms", "privacy"];

function normalizeFilesByLang(input) {
  const out = {};
  (getContentLangCodes() || []).forEach((lang) => {
    out[lang] = normalizeFileRef((input && input[lang]) || makeEmptyFileRef());
  });
  return out;
}

function buildEmptyFilesByLang() {
  const out = {};
  (getContentLangCodes() || []).forEach((lang) => {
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

async function listAll(collectionName, store) {
  const db = ensureFakePrivacyDbShape(store);

  if (collectionName === COL_VERSIONS) return Array.isArray(db.privacy_doc_versions) ? db.privacy_doc_versions : [];
  if (collectionName === COL_CONSENTS) return Array.isArray(db.user_privacy_consents) ? db.user_privacy_consents : [];
  if (collectionName === COL_CURRENT) return db.privacy_docs_current ? [db.privacy_docs_current] : [];
  return [];
}

async function getCurrentRecord(store) {
  const rows = await listAll(COL_CURRENT, store);
  return rows[0] || null;
}

async function setCurrentRecord(store, next) {
  const db = ensureFakePrivacyDbShape(store);

  db.privacy_docs_current = {
    bundleKey: "current",
    termsVersionId: safeStr(next.termsVersionId),
    privacyVersionId: safeStr(next.privacyVersionId),
    updated_at: now(),
    published_by: safeStr(next.published_by)
  };

  return db.privacy_docs_current;
}

async function getAllVersions(store) {
  const rows = await listAll(COL_VERSIONS, store);
  return sortVersions(
    rows.filter((x) => x && DOC_KEYS.includes(safeStr(x.docKey)))
  );
}

async function getVersionById(store, versionId) {
  const rows = await getAllVersions(store);
  return rows.find((x) => safeStr(x._id) === safeStr(versionId)) || null;
}

function isCurrentPublishedByCurrent(current, versionId) {
  const vid = safeStr(versionId);
  return (
    safeStr(current && current.termsVersionId) === vid ||
    safeStr(current && current.privacyVersionId) === vid
  );
}

function buildVersionsByDoc(rows, current) {
  const out = { terms: [], privacy: [] };

  sortVersions(rows).forEach((x) => {
    const docKey = safeStr(x.docKey);
    if (!DOC_KEYS.includes(docKey)) return;

    const ver = {
      ...x,
      titleByLang: normalizeLangTextMap(x.titleByLang || {}),
      filesByLang: normalizeFilesByLang(x.filesByLang || {})
    };
    ensureFilesByLangAllKeys(ver, getContentLangCodes());

    out[docKey].push({
      _id: ver._id,
      docKey,
      versionName: safeStr(ver.versionName),
      defaultLang: safeStr(ver.defaultLang) || safeStr((getContentLangCodes() || [])[0]),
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

async function assertAdmin(openid, store) {
  const me = await findMe(store, openid);
  if (!me) throw new Error("Permission denied");
  return me;
}

async function findConsentByOpenid(store, openid) {
  const rows = await listAll(COL_CONSENTS, store);
  return rows.find((x) => safeStr(x.openid) === safeStr(openid)) || null;
}

async function assertVersionExists(store, versionId) {
  const row = await getVersionById(store, versionId);
  if (!row) throw new Error("Version not found");
  return row;
}

async function isPublishedVersion(store, versionId) {
  const current = await getCurrentRecord(store);
  return isCurrentPublishedByCurrent(current, versionId);
}

async function assertVersionEditable(store, versionId) {
  const row = await assertVersionExists(store, versionId);
  if (!!row.hasEverPublished) {
    throw new Error("Published version is read-only");
  }
  return row;
}

/* =========================
 * USER
 * ========================= */

async function privacyConsentStatusGet(ctx) {
  const { db, requesterOpenid, setDb } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  const current = await getCurrentRecord(store);
  const consent = requesterOpenid ? await findConsentByOpenid(store, requesterOpenid) : null;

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
  const { db, data, setDb } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  const lang = safeStr(data && data.lang);
  const current = await getCurrentRecord(store);
  const versions = await getAllVersions(store);

  const terms = versions.find((x) => x && x._id === safeStr(current && current.termsVersionId)) || null;
  const privacy = versions.find((x) => x && x._id === safeStr(current && current.privacyVersionId)) || null;

  const docs = [terms, privacy]
    .filter(Boolean)
    .map((raw) => {
      const ver = {
        ...raw,
        titleByLang: normalizeLangTextMap(raw.titleByLang || {}),
        filesByLang: normalizeFilesByLang(raw.filesByLang || {})
      };
      ensureFilesByLangAllKeys(ver, getContentLangCodes());

      const defaultLang = safeStr(ver.defaultLang) || safeStr((getContentLangCodes() || [])[0]);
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
        localPath: safeStr(file.localPath),
        localKey: safeStr(file.localKey),
        tempUrl: "",
        tempUrlStatus: 0,
        tempUrlError: ""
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
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  const current = await getCurrentRecord(store);
  const termsVersionId = safeStr(current && current.termsVersionId);
  const privacyVersionId = safeStr(current && current.privacyVersionId);

  if (!termsVersionId || !privacyVersionId) throw new Error("No published privacy docs");
  if (!data || !data.agree) throw new Error("Agreement required");

  if (
    safeStr(data.termsVersionId) !== termsVersionId ||
    safeStr(data.privacyVersionId) !== privacyVersionId
  ) {
    throw new Error("Version changed, please reload");
  }

  const t = now();
  const existing = await findConsentByOpenid(store, requesterOpenid);

  const payload = {
    openid: safeStr(requesterOpenid),
    termsVersionId,
    privacyVersionId,
    acceptedAt: t,
    lang: safeStr(data.lang),
    updated_at: t
  };

  if (existing) {
    Object.assign(existing, payload);
  } else {
    store.user_privacy_consents.unshift({
      ...payload,
      created_at: t
    });
  }

  setDb(store);
  return { ok: true, acceptedAt: t };
}

/* =========================
 * ADMIN
 * ========================= */

async function adminPrivacyDocsGet(ctx) {
  const { db, requesterOpenid, setDb } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  await assertAdmin(requesterOpenid, store);

  const versions = await getAllVersions(store);
  const current = await getCurrentRecord(store);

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
  const { db, requesterOpenid, setDb, data } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  await assertAdmin(requesterOpenid, store);

  const docKey = safeStr(data && data.docKey);
  if (!DOC_KEYS.includes(docKey)) throw new Error("Invalid docKey");

  const versions = await getAllVersions(store);
  const latest = versions.find((x) => safeStr(x.docKey) === docKey) || null;

  const latestFiles = latest ? normalizeFilesByLang(latest.filesByLang || {}) : buildEmptyFilesByLang();
  const defaultLang = pickDefaultLangForCreate(latestFiles, latest && latest.defaultLang) ||
    safeStr((getContentLangCodes() || [])[0]);

  const t = now();
  const row = {
    _id: genId("privacy_ver"),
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
    created_by: safeStr(requesterOpenid)
  };

  store.privacy_doc_versions.unshift(row);
  setDb(store);
  return { ok: true, versionId: row._id };
}

async function adminPrivacyDocVersionUpdateContent(ctx) {
  const { db, requesterOpenid, setDb, data } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  await assertAdmin(requesterOpenid, store);

  const versionId = safeStr(data && data.versionId);
  const row = await assertVersionEditable(store, versionId);
  const nextDefaultLang = safeStr(data.defaultLang) || safeStr((getContentLangCodes() || [])[0]);

  if (versionHasAnyFile(row) && !versionHasFileAtLang(row, nextDefaultLang)) {
    throw new Error("Default language must have a file");
  }

  row.defaultLang = nextDefaultLang;
  row.updated_at = now();

  setDb(store);
  return { ok: true };
}

async function adminPrivacyDocVersionUpsertLangFile(ctx) {
  const { db, requesterOpenid, setDb, data } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  await assertAdmin(requesterOpenid, store);

  const versionId = safeStr(data && data.versionId);
  const lang = safeStr(data && data.lang);
  if (!(getContentLangCodes() || []).includes(lang)) throw new Error("Invalid lang");

  const row = await assertVersionEditable(store, versionId);

  row.filesByLang = normalizeFilesByLang(row.filesByLang || {});
  row.filesByLang[lang] = normalizeFileRef({
    fileId: safeStr(data.fileId),
    cloudPath: safeStr(data.cloudPath),
    fileName: safeStr(data.fileName),
    fileHash: safeStr(data.fileHash),
    localPath: safeStr(data.localPath)
  });
  row.updated_at = now();

  setDb(store);
  return { ok: true };
}

async function adminPrivacyDocVersionSetDefaultLang(ctx) {
  const { db, requesterOpenid, setDb, data } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  await assertAdmin(requesterOpenid, store);

  const versionId = safeStr(data && data.versionId);
  const lang = safeStr(data && data.lang);
  if (!versionId) throw new Error("Missing versionId");
  if (!(getContentLangCodes() || []).includes(lang)) throw new Error("Invalid lang");

  const row = await assertVersionEditable(store, versionId);
  if (!versionHasFileAtLang(row, lang)) {
    throw new Error("Default language must have a file");
  }

  row.defaultLang = lang;
  row.updated_at = now();

  setDb(store);
  return { ok: true };
}

async function adminPrivacyDocVersionDeleteLangFile(ctx) {
  const { db, requesterOpenid, setDb, data } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  await assertAdmin(requesterOpenid, store);

  const versionId = safeStr(data && data.versionId);
  const lang = safeStr(data && data.lang);
  if (!versionId) throw new Error("Missing versionId");
  if (!(getContentLangCodes() || []).includes(lang)) throw new Error("Invalid lang");

  const row = await assertVersionEditable(store, versionId);
  if (safeStr(row.defaultLang) === lang) {
    throw new Error("Default language file cannot be deleted");
  }

  row.filesByLang = normalizeFilesByLang(row.filesByLang || {});
  row.filesByLang[lang] = makeEmptyFileRef();
  row.updated_at = now();

  setDb(store);
  return { ok: true };
}

async function adminPrivacyDocVersionSetArchived(ctx) {
  const { db, requesterOpenid, setDb, data } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  await assertAdmin(requesterOpenid, store);

  const versionId = safeStr(data && data.versionId);
  if (!versionId) throw new Error("Missing versionId");

  const row = await assertVersionExists(store, versionId);
  if (isCurrentPublishedByCurrent(await getCurrentRecord(store), row._id)) {
    throw new Error("Current published version cannot be archived");
  }

  row.isArchived = !!data.isArchived;
  row.updated_at = now();

  setDb(store);
  return { ok: true };
}

async function adminPrivacyDocVersionDelete(ctx) {
  const { db, requesterOpenid, setDb, data } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  await assertAdmin(requesterOpenid, store);

  const versionId = safeStr(data && data.versionId);
  if (!versionId) throw new Error("Missing versionId");

  const row = await assertVersionExists(store, versionId);

  if (isCurrentPublishedByCurrent(await getCurrentRecord(store), row._id)) {
    throw new Error("Current published version cannot be deleted");
  }
  if (!!row.hasEverPublished) {
    throw new Error("Published history version cannot be deleted");
  }

  store.privacy_doc_versions = (store.privacy_doc_versions || []).filter(
    (x) => safeStr(x._id) !== versionId
  );

  setDb(store);
  return { ok: true };
}

async function adminPrivacyDocPublishSet(ctx) {
  const { db, requesterOpenid, setDb, data } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  await assertAdmin(requesterOpenid, store);

  const docKey = safeStr(data && data.docKey);
  const versionId = safeStr(data && data.versionId);
  if (!DOC_KEYS.includes(docKey)) throw new Error("Invalid docKey");
  if (!versionId) throw new Error("Missing versionId");

  const ver = await assertVersionExists(store, versionId);
  if (!!ver.isArchived) throw new Error("Archived version cannot be published");
  if (!versionHasAnyFile(ver)) throw new Error("Cannot publish empty version");

  const current = await getCurrentRecord(store);
  const prevCurrentId = docKey === "terms"
    ? safeStr(current && current.termsVersionId)
    : safeStr(current && current.privacyVersionId);

  const t = now();
  ver.hasEverPublished = true;
  ver.firstPublishedAt = Number(ver.firstPublishedAt || 0) || t;
  ver.lastPublishedAt = t;
  ver.updated_at = t;

  const allVersions = await getAllVersions(store);
  const scoped = allVersions.filter((x) => safeStr(x.docKey) === docKey);

  const orderedIds = [
    versionId,
    ...(prevCurrentId && prevCurrentId !== versionId ? [prevCurrentId] : []),
    ...scoped
      .map((x) => safeStr(x._id))
      .filter((id) => id && id !== versionId && id !== prevCurrentId)
  ];

  orderedIds.forEach((id, idx) => {
    const hit = (store.privacy_doc_versions || []).find((x) => safeStr(x._id) === id);
    if (hit) {
      hit.orderIndex = idx + 1;
      hit.updated_at = now();
    }
  });

  const next = {
    termsVersionId: safeStr(current && current.termsVersionId),
    privacyVersionId: safeStr(current && current.privacyVersionId),
    published_by: safeStr(requesterOpenid)
  };

  if (docKey === "terms") next.termsVersionId = versionId;
  if (docKey === "privacy") next.privacyVersionId = versionId;

  await setCurrentRecord(store, next);
  setDb(store);
  return { ok: true };
}

async function adminPrivacyDocVersionsReorder(ctx) {
  const { db, requesterOpenid, setDb, data } = ctx;
  const store = ensureFakePrivacyDbShape(db);
  const changed = await seedIfEmpty(store);
  if (changed && setDb) setDb(store);

  await assertAdmin(requesterOpenid, store);

  const docKey = safeStr(data && data.docKey);
  const orderedVersionIds = Array.isArray(data.orderedVersionIds) ? data.orderedVersionIds.map((x) => safeStr(x)).filter(Boolean) : [];

  if (!DOC_KEYS.includes(docKey)) throw new Error("Invalid docKey");
  if (!orderedVersionIds.length) throw new Error("orderedVersionIds required");

  const versions = await getAllVersions(store);
  const scoped = versions.filter((x) => safeStr(x.docKey) === docKey);
  const scopedIds = scoped.map((x) => safeStr(x._id)).sort();
  const inputIds = orderedVersionIds.slice().sort();

  if (scopedIds.length !== inputIds.length) throw new Error("Version list mismatch");
  for (let i = 0; i < scopedIds.length; i += 1) {
    if (scopedIds[i] !== inputIds[i]) throw new Error("Version list mismatch");
  }

  orderedVersionIds.forEach((id, idx) => {
    const hit = (store.privacy_doc_versions || []).find((x) => safeStr(x._id) === id);
    if (hit) {
      hit.orderIndex = idx + 1;
      hit.updated_at = now();
    }
  });

  setDb(store);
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

/* =========================
 * DEMO-only helpers
 * ========================= */

function ensureFakePrivacyDbShape(store) {
  store.privacy_doc_versions = Array.isArray(store.privacy_doc_versions) ? store.privacy_doc_versions : [];
  store.privacy_docs_current = store.privacy_docs_current || {
    bundleKey: "current",
    termsVersionId: "",
    privacyVersionId: "",
    updated_at: 0,
    published_by: ""
  };
  store.user_privacy_consents = Array.isArray(store.user_privacy_consents) ? store.user_privacy_consents : [];
  return store;
}

async function seedIfEmpty(store) {
  ensureFakePrivacyDbShape(store);

  if ((store.privacy_doc_versions || []).length > 0) {
    return await ensurePrivacyDemoPdfLinked(store);
  }

  const t = now();
  const codes = getContentLangCodes() || [];
  const firstCode = safeStr(codes[0]);

  const termsId = genId("privacy_ver");
  const privacyId = genId("privacy_ver");

  const termsPdfPath = await ensureDemoPdf("demo_terms_sample.pdf", getTermsDemoPdfBase64());
  const privacyPdfPath = await ensureDemoPdf("demo_privacy_sample.pdf", getPrivacyDemoPdfBase64());

  const termsTitleValues = ["Terms of Service", "用户服务协议", "用戶服務協議"];
  const privacyTitleValues = ["Privacy Policy", "隐私政策", "隱私政策"];

  const termsTitleByLang = {};
  const privacyTitleByLang = {};
  const sharedTermsFiles = {};
  const sharedPrivacyFiles = {};

  codes.forEach((code, idx) => {
    termsTitleByLang[code] = termsTitleValues[idx] || termsTitleValues[0];
    privacyTitleByLang[code] = privacyTitleValues[idx] || privacyTitleValues[0];

    sharedTermsFiles[code] = normalizeFileRef({
      fileId: "",
      cloudPath: "",
      fileName: "demo_terms_sample.pdf",
      fileHash: "demo_terms_sample_pdf",
      localPath: termsPdfPath
    });

    sharedPrivacyFiles[code] = normalizeFileRef({
      fileId: "",
      cloudPath: "",
      fileName: "demo_privacy_sample.pdf",
      fileHash: "demo_privacy_sample_pdf",
      localPath: privacyPdfPath
    });
  });

  store.privacy_doc_versions.push({
    _id: termsId,
    docKey: "terms",
    versionName: buildVersionName(store.privacy_doc_versions || [], "terms"),
    defaultLang: firstCode,
    titleByLang: normalizeLangTextMap(termsTitleByLang),
    contentByLang: normalizeLangTextMap({}),
    filesByLang: sharedTermsFiles,
    isArchived: false,
    isDemoSeed: true,
    hasEverPublished: true,
    firstPublishedAt: t,
    lastPublishedAt: t,
    orderIndex: 1,
    created_at: t,
    updated_at: t,
    created_by: "seed"
  });

  store.privacy_doc_versions.push({
    _id: privacyId,
    docKey: "privacy",
    versionName: buildVersionName(store.privacy_doc_versions || [], "privacy"),
    defaultLang: firstCode,
    titleByLang: normalizeLangTextMap(privacyTitleByLang),
    contentByLang: normalizeLangTextMap({}),
    filesByLang: sharedPrivacyFiles,
    isArchived: false,
    isDemoSeed: true,
    hasEverPublished: true,
    firstPublishedAt: t,
    lastPublishedAt: t,
    orderIndex: 1,
    created_at: t,
    updated_at: t,
    created_by: "seed"
  });

  store.privacy_docs_current = {
    bundleKey: "current",
    termsVersionId: termsId,
    privacyVersionId: privacyId,
    updated_at: t,
    published_by: "seed"
  };

  return true;
}

async function ensurePrivacyDemoPdfLinked(store) {
  const rows = store.privacy_doc_versions || [];
  if (!rows.length) return false;

  const termsPdfPath = await ensureDemoPdf("demo_terms_sample.pdf", getTermsDemoPdfBase64());
  const privacyPdfPath = await ensureDemoPdf("demo_privacy_sample.pdf", getPrivacyDemoPdfBase64());

  let changed = false;
  const codes = getContentLangCodes() || [];

  rows.forEach((row) => {
    if (!row || !row.isDemoSeed || !DOC_KEYS.includes(safeStr(row.docKey))) return;

    row.filesByLang = normalizeFilesByLang(row.filesByLang || {});
    ensureFilesByLangAllKeys(row, getContentLangCodes());

    const targetPath = safeStr(row.docKey) === "terms" ? termsPdfPath : privacyPdfPath;
    const targetName = safeStr(row.docKey) === "terms" ? "demo_terms_sample.pdf" : "demo_privacy_sample.pdf";
    const targetHash = safeStr(row.docKey) === "terms" ? "demo_terms_sample_pdf" : "demo_privacy_sample_pdf";

    codes.forEach((code) => {
      const current = row.filesByLang[code];
      if (current && safeStr(current.localPath)) return;

      row.filesByLang[code] = normalizeFileRef({
        fileId: safeStr(current && current.fileId),
        cloudPath: safeStr(current && current.cloudPath),
        fileName: safeStr(current && current.fileName) || targetName,
        fileHash: safeStr(current && current.fileHash) || targetHash,
        localPath: targetPath
      });
      changed = true;
    });
  });

  return changed;
}

function getTermsDemoPdfBase64() {
  return "JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAzMDAgMTQ0XSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNSAwIFIgPj4gPj4gPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCA0NCA+PgpzdHJlYW0KQlQgL0YxIDE4IFRmIDM2IDkwIFRkIChUZXJtcyBTYW1wbGUgUERGKSBUaiBFVAplbmRzdHJlYW0KZW5kb2JqCjUgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbi AKMDAwMDAwMDA1OCAwMDAwMCBuIAowMDAwMDAwMTE1IDAwMDAwIG4gCjAwMDAwMDAyNDEgMDAwMDAgbi AKMDAwMDAwMDMzNSAwMDAwMCBuIAp0cmFpbGVyCjw8IC9TaXplIDYgL1Jvb3QgMSAwIFIgPj4Kc3RhcnR4cmVmCjQwNQolJUVPRgo=";
}

function getPrivacyDemoPdfBase64() {
  return "JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAzMDAgMTQ0XSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNSAwIFIgPj4gPj4gPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCA0NCA+PgpzdHJlYW0KQlQgL0YxIDE4IFRmIDM2IDkwIFRkIChQcml2YWN5IFNhbXBsZSBQREYpIFRqIEVUCmVuZHN0cmVhbQplbmRvYmoKNSAwIG9iago8PCAvVHlwZSAvRm9udCAvU3VidHlwZSAvVHlwZTEgL0Jhc2VGb250IC9IZWx2ZXRpY2EgPj4KZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU4IDAwMDAwIG4gCjAwMDAwMDAxMTUgMDAwMDAgbi AKMDAwMDAwMDI0MSAwMDAwMCBuIAowMDAwMDAwMzM1IDAwMDAwIG4gCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKNDA1CiUlRU9GCg==";
}

function getDemoPdfDir() {
  return buildUserDataPath("privacy_docs_samples");
}

function getDemoPdfPath(fileName) {
  return buildUserDataPath(`privacy_docs_samples/${fileName}`);
}

function accessDemoFile(filePath) {
  if (!hasWx()) return Promise.resolve(false);

  const fs = wx.getFileSystemManager();
  return new Promise((resolve) => {
    fs.access({
      path: filePath,
      success: () => resolve(true),
      fail: () => resolve(false)
    });
  });
}

function writeDemoBase64Pdf(filePath, base64) {
  if (!hasWx()) return Promise.reject(new Error("wx unavailable"));

  const fs = wx.getFileSystemManager();
  return new Promise((resolve, reject) => {
    fs.writeFile({
      filePath,
      data: base64,
      encoding: "base64",
      success: () => resolve(filePath),
      fail: reject
    });
  });
}

async function ensureDemoPdf(fileName, base64) {
  const dir = getDemoPdfDir();
  const filePath = getDemoPdfPath(fileName);

  if (hasWx()) await ensureDir(dir);

  const exists = await accessDemoFile(filePath);
  if (exists) return filePath;

  await writeDemoBase64Pdf(filePath, base64);
  return filePath;
}