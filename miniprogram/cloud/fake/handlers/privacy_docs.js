// miniprogram/cloud/fake/handlers/privacy_docs.js
const { findMe, genId } = require("../db");
const { now, safeStr } = require("../utils");
const { getContentLangCodes, normalizeLangTextMap } = require("./_content_lang");
const { hasWx, ensureDir, buildUserDataPath } = require("./_filekit");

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
  return rows
    .filter((x) => x && DOC_KEYS.includes(safeStr(x.docKey)))
    .sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));
}

async function getVersionById(store, versionId) {
  const rows = await getAllVersions(store);
  return rows.find((x) => safeStr(x._id) === safeStr(versionId)) || null;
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
    versionsByDoc: buildVersionsByDoc(versions)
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

  const t = now();
  const row = {
    _id: genId("privacy_ver"),
    docKey,
    versionName: buildVersionName(versions, docKey),
    defaultLang: safeStr(latest && latest.defaultLang) || safeStr((getContentLangCodes() || [])[0]),
    titleByLang: normalizeLangTextMap(latest && latest.titleByLang),
    contentByLang: normalizeLangTextMap(latest && latest.contentByLang),
    filesByLang: buildEmptyFilesByLang(),
    isArchived: false,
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
  const row = await assertVersionExists(store, versionId);

  row.defaultLang = safeStr(data.defaultLang) || safeStr((getContentLangCodes() || [])[0]);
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

  const row = await assertVersionExists(store, versionId);

  row.filesByLang = normalizeFilesByLang(row.filesByLang || {});
  row.filesByLang[lang] = {
    fileId: safeStr(data.fileId),
    cloudPath: safeStr(data.cloudPath),
    fileName: safeStr(data.fileName),
    fileHash: safeStr(data.fileHash),
    localPath: safeStr(data.localPath)
  };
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

  const row = await assertVersionExists(store, versionId);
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

  const row = await assertVersionExists(store, versionId);
  if (safeStr(row.defaultLang) === lang) {
    throw new Error("Default language file cannot be deleted");
  }

  row.filesByLang = normalizeFilesByLang(row.filesByLang || {});
  row.filesByLang[lang] = null;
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
  if (await isPublishedVersion(store, row._id)) {
    throw new Error("Published version cannot be archived");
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

  await assertVersionExists(store, versionId);

  if (await isPublishedVersion(store, versionId)) {
    throw new Error("Published version cannot be deleted");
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

  const current = await getCurrentRecord(store);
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

    sharedTermsFiles[code] = {
      fileId: "",
      cloudPath: "",
      fileName: "demo_terms_sample.pdf",
      fileHash: "demo_terms_sample_pdf",
      localPath: termsPdfPath
    };

    sharedPrivacyFiles[code] = {
      fileId: "",
      cloudPath: "",
      fileName: "demo_privacy_sample.pdf",
      fileHash: "demo_privacy_sample_pdf",
      localPath: privacyPdfPath
    };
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

    const targetPath = safeStr(row.docKey) === "terms" ? termsPdfPath : privacyPdfPath;
    const targetName = safeStr(row.docKey) === "terms" ? "demo_terms_sample.pdf" : "demo_privacy_sample.pdf";
    const targetHash = safeStr(row.docKey) === "terms" ? "demo_terms_sample_pdf" : "demo_privacy_sample_pdf";

    codes.forEach((code) => {
      const current = row.filesByLang[code];
      if (current && safeStr(current.localPath)) return;

      row.filesByLang[code] = {
        fileId: safeStr(current && current.fileId),
        cloudPath: safeStr(current && current.cloudPath),
        fileName: safeStr(current && current.fileName) || targetName,
        fileHash: safeStr(current && current.fileHash) || targetHash,
        localPath: targetPath
      };
      changed = true;
    });
  });

  return changed;
}

function getTermsDemoPdfBase64() {
  return "JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAzMDAgMTQ0XSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNSAwIFIgPj4gPj4gPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCA0NCA+PgpzdHJlYW0KQlQgL0YxIDE4IFRmIDM2IDkwIFRkIChUZXJtcyBTYW1wbGUgUERGKSBUaiBFVAplbmRzdHJlYW0KZW5kb2JqCjUgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1OCAwMDAwMCBuIAowMDAwMDAwMTE1IDAwMDAwIG4gCjAwMDAwMDAyNDEgMDAwMDAgbi AKMDAwMDAwMDMzNSAwMDAwMCBuIAp0cmFpbGVyCjw8IC9TaXplIDYgL1Jvb3QgMSAwIFIgPj4Kc3RhcnR4cmVmCjQwNQolJUVPRgo=";
}

function getPrivacyDemoPdfBase64() {
  return "JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAzMDAgMTQ0XSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNSAwIFIgPj4gPj4gPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCA0NCA+PgpzdHJlYW0KQlQgL0YxIDE4IFRmIDM2IDkwIFRkIChQcml2YWN5IFNhbXBsZSBQREYpIFRqIEVUCmVuZHN0cmVhbQplbmRvYmoKNSAwIG9iago8PCAvVHlwZSAvRm9udCAvU3VidHlwZSAvVHlwZTEgL0Jhc2VGb250IC9IZWx2ZXRpY2EgPj4KZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU4IDAwMDAwIG4gCjAwMDAwMDAxMTUgMDAwMDAgbi AKMDAwMDAwMDI0MSAwMDAwMCBu IAowMDAwMDAwMzM1IDAwMDAwIG4gCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKNDA1CiUlRU9GCg==";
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