// cloudfunctions/app/handlers/safety.js
const { db, now } = require("../bootstrap");
const { requireRole, requireAdmin } = require("../validators");
const { assert, uniq } = require("../utils");
const { safeGetOneById, findMe } = require("../db");
const { ROLE, ALLOWED_ROLES } = require("../constants");

/**
 * 對齊 fake：FNV-1a 32bit hash (non-crypto)
 */
function fnv1a32(str) {
  let h = 0x811c9dc5;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return ("00000000" + h.toString(16)).slice(-8);
}

/* =========================
 * i18n lang options (align fake behavior; tolerant)
 * ========================= */

function getContentLangOptions() {
  // 盡量對齊 fake：若 i18n module 不存在，就 fallback
  try {
    // ⚠️ 你若有 cloud 可用的 i18n 模組，可在此調整 require 路徑
    // const i18n = require("../../i18n/index");
    // const opts = (i18n && i18n.getContentLangOptions && i18n.getContentLangOptions()) || [];
    const opts = []; // default: do not assume any i18n exists in cloud
    const cleaned = (opts || [])
      .map((x) => ({ code: String(x.code || "").trim(), label: String(x.label || "").trim() }))
      .filter((x) => x.code);
    if (cleaned.length) return cleaned;
  } catch (_) {}

  // ✅ 對齊你現有系統常用的 eng/chs/cht
  return [
    { code: "eng", label: "English" },
    { code: "chs", label: "简体中文" },
    { code: "cht", label: "繁體中文" }
  ];
}

function getContentLangCodes() {
  const opts = getContentLangOptions();
  const codes = (opts || []).map((x) => String(x.code || "").trim()).filter(Boolean);
  return codes.length ? codes : ["eng"];
}

/* =========================
 * Role / admin auth
 * ========================= */

function ensureAllowedRole(role) {
  const r = String(role || "").trim();
  requireRole(r);
  return r;
}

function isSeniorPlus(adminRole) {
  // ✅ real：用 constants ROLE 對齊 fake 的 SUPER/SENIOR
  return adminRole === ROLE.SUPER || adminRole === ROLE.SENIOR;
}

async function assertSeniorPlus(openid) {
  const me = requireAdmin(await findMe(openid));
  const r = String((me && me.role) || "");
  if (!isSeniorPlus(r)) throw new Error("Permission denied");
  return me;
}

/* =========================
 * Collections (align fake model; real DB)
 * ========================= */

const COL_DOCS = "safety_docs"; // docs: { adminTitle, isArchived, ... }
const COL_VERSIONS = "safety_doc_versions"; // versions: { docId, filesByLang, titleByLang, defaultLang, ... }
const COL_PUBLISH = "safety_doc_publish_by_role"; // doc(role): { role, publish:[{docId,versionId,order}], ... }
const COL_AGREEMENTS = "safety_agreements"; // user agreements

const SYSTEM_ROLES = Array.isArray(ALLOWED_ROLES) && ALLOWED_ROLES.length
  ? ALLOWED_ROLES.slice()
  : ["logistics", "supplier", "visitor"];

/* =========================
 * Tiny helpers (align fake)
 * ========================= */

function filePresent(f) {
  const ff = f || {};
  const hasDirect = !!String(ff.fileId || "").trim();
  const hasHash = !!String(ff.fileHash || "").trim() && !!String(ff.fileName || "").trim();
  return hasDirect || hasHash;
}

function ensureFilesByLangAllKeys(ver) {
  const langs = getContentLangCodes();
  const v = ver || {};
  v.filesByLang = v.filesByLang || {};
  langs.forEach((c) => {
    if (!v.filesByLang[c]) v.filesByLang[c] = { fileId: "", fileName: "", fileHash: "" };
  });
  return v;
}

function ensureTitleByLangAllKeys(ver) {
  const langs = getContentLangCodes();
  const v = ver || {};
  v.titleByLang = v.titleByLang || {};
  langs.forEach((c) => {
    if (!Object.prototype.hasOwnProperty.call(v.titleByLang, c)) v.titleByLang[c] = "";
  });
  return v;
}

function getExistingLangs(ver) {
  const files = (ver && ver.filesByLang) || {};
  return Object.keys(files).filter((k) => filePresent(files[k]));
}

function pickFirstLangByLexicon(langs) {
  const arr = (langs || []).map((x) => String(x || "").trim()).filter(Boolean);
  arr.sort((a, b) => (a > b ? 1 : a < b ? -1 : 0));
  return arr[0] || "";
}

function pickFileSmart(ver, lang) {
  const files = (ver && ver.filesByLang) || {};
  const want = String(lang || "").trim();
  const def = String((ver && ver.defaultLang) || "").trim();

  if (want && filePresent(files[want])) return { file: files[want], langUsed: want };
  if (def && filePresent(files[def])) return { file: files[def], langUsed: def };
  if (filePresent(files.eng)) return { file: files.eng, langUsed: "eng" };

  const exist = getExistingLangs(ver);
  const first = pickFirstLangByLexicon(exist);
  if (first && filePresent(files[first])) return { file: files[first], langUsed: first };

  return { file: {}, langUsed: want || def || "eng" };
}

function pickTitleSmart(_doc, ver, requestedLang, langUsed) {
  const t = (ver && ver.titleByLang) || {};
  const want = String(requestedLang || "").trim();
  const used = String(langUsed || "").trim();

  const a = String((want && t[want]) || "").trim();
  if (a) return a;

  const b = String((used && t[used]) || "").trim();
  if (b) return b;

  const c = String(t.eng || "").trim();
  if (c) return c;

  return "";
}

function computeBundleHash(publishedPairs, lang) {
  const parts = [];
  (publishedPairs || []).forEach(({ doc, ver }) => {
    const picked = pickFileSmart(ver, lang);
    const f = picked.file || {};
    const h = String(f.fileHash || "");
    const title = pickTitleSmart(doc, ver, lang, picked.langUsed);
    parts.push(`${doc._id}:${ver._id}:${h}:${String(ver.defaultLang || "")}:${fnv1a32(title)}`);
  });
  return fnv1a32(parts.join("|"));
}

/* =========================
 * DB fetch helpers
 * ========================= */

async function findDoc(docId) {
  const id = String(docId || "").trim();
  assert(id, "Missing docId");
  const doc = await safeGetOneById(COL_DOCS, id);
  if (!doc) throw new Error("Doc not found");
  return doc;
}

async function findVersion(versionId) {
  const id = String(versionId || "").trim();
  assert(id, "Missing versionId");
  const ver = await safeGetOneById(COL_VERSIONS, id);
  if (!ver) throw new Error("Version not found");
  return ver;
}

async function getRolePublishList(role) {
  const r = String(role || "").trim();
  assert(r, "Missing role");
  const doc = await safeGetOneById(COL_PUBLISH, r);
  const list = doc && Array.isArray(doc.publish) ? doc.publish : [];
  return list.slice();
}

async function setRolePublishList(role, publishList) {
  const rid = String(role || "").trim();
  assert(rid, "Missing role");

  const t = now();
  const publish = Array.isArray(publishList) ? publishList : [];

  // doc id = role（與你先前 activeVersionId 那種寫法一致）
  await db.collection(COL_PUBLISH).doc(rid).set({
    data: {
      role: rid,
      publish,
      updated_at: t
    }
  });
}

/**
 * listPublishedDocsForRole: align fake 行為（會過濾 archived、缺檔）
 */
async function listPublishedDocsForRole(role) {
  const list = (await getRolePublishList(role))
    .slice()
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  if (!list.length) return [];

  const docIds = uniq(list.map((x) => String(x.docId || "").trim()).filter(Boolean));
  const verIds = uniq(list.map((x) => String(x.versionId || "").trim()).filter(Boolean));

  // fetch docs
  const docsMap = new Map();
  if (docIds.length) {
    const r = await db.collection(COL_DOCS).where({ _id: db.command.in(docIds) }).get();
    const arr = (r && r.data) ? r.data : [];
    arr.forEach((d) => docsMap.set(String(d._id), d));
  }

  // fetch versions
  const versMap = new Map();
  if (verIds.length) {
    const r = await db.collection(COL_VERSIONS).where({ _id: db.command.in(verIds) }).get();
    const arr = (r && r.data) ? r.data : [];
    arr.forEach((v) => versMap.set(String(v._id), v));
  }

  const out = [];
  list.forEach((p) => {
    const doc = docsMap.get(String(p.docId || ""));
    if (!doc || doc.isArchived) return;

    const ver = versMap.get(String(p.versionId || ""));
    if (!ver || ver.isArchived) return;

    if (String(ver.docId) !== String(doc._id)) return;

    ensureFilesByLangAllKeys(ver);
    if (!getExistingLangs(ver).length) return;

    out.push({ publish: p, doc, ver });
  });

  return out;
}

/* =========================
 * Input normalization (align fake)
 * ========================= */

function normalizeFilesByLangInput(filesByLang) {
  const input = filesByLang || {};
  const out = {};
  const allowed = new Set(getContentLangCodes());

  Object.keys(input).forEach((k) => {
    const lang = String(k || "").trim();
    if (!lang || !allowed.has(lang)) return;
    const f = input[lang] || {};
    out[lang] = {
      fileId: String(f.fileId || "").trim(),
      fileName: String(f.fileName || "").trim(),
      fileHash: String(f.fileHash || "").trim()
    };
  });

  return out;
}

function normalizeTitleByLangInput(titleByLang) {
  const input = titleByLang || {};
  const out = {};
  const allowed = new Set(getContentLangCodes());

  Object.keys(input).forEach((k) => {
    const lang = String(k || "").trim();
    if (!lang || !allowed.has(lang)) return;
    out[lang] = String(input[lang] || "").trim();
  });

  return out;
}

function pickDefaultLangForCreate(filesByLang, requestedDefault) {
  const files = filesByLang || {};
  const want = String(requestedDefault || "").trim();
  if (want && filePresent(files[want])) return want;

  const exist = Object.keys(files).filter((k) => filePresent(files[k]));
  const first = pickFirstLangByLexicon(exist);
  if (first) return first;

  if (filePresent(files.eng)) return "eng";
  return "";
}

function assertCloudFileIdsForLangs(filesByLang, langs) {
  const files = filesByLang || {};
  (langs || []).forEach((lang) => {
    const f = files[lang] || {};
    if (!String(f.fileId || "").trim()) {
      throw new Error(`Missing cloud fileId for ${lang}`);
    }
  });
}

/* =========================
 * USER
 * ========================= */

async function safetyGetContent({ data }) {
  const role = ensureAllowedRole((data && data.role) || "");
  const lang = String((data && data.lang) || "eng").trim() || "eng";

  const published = await listPublishedDocsForRole(role);

  const docs = published.map(({ doc, ver }) => {
    ensureFilesByLangAllKeys(ver);
    ensureTitleByLangAllKeys(ver);

    const picked = pickFileSmart(ver, lang);
    const file = picked.file || {};
    const langUsed = picked.langUsed;

    const title = pickTitleSmart(doc, ver, lang, langUsed);

    return {
      docId: String(doc._id),
      versionId: String(ver._id),
      versionName: String(ver.versionName || ""),
      defaultLang: String(ver.defaultLang || ""),
      langUsed: String(langUsed || ""),

      title,
      fileName: String(file.fileName || ""),
      fileHash: String(file.fileHash || ""),

      // real only has cloud fileId; keep fields for alignment
      fileId: String(file.fileId || ""),
      localPath: "",
      localKey: ""
    };
  });

  const bundleHash = computeBundleHash(published, lang);

  return { ok: true, role, lang, docs, bundleHash };
}

/**
 * real safetySubmit: 改成「bundle/docs」模式（但仍保留 signature 欄位對齊你原本的 real submit）
 */
async function safetySubmit({ openid, data }) {
  const payload = data || {};
  const role = ensureAllowedRole(payload.role);

  const signatureLocalPath = String(payload.signatureLocalPath || "").trim();
  const signatureFileId = String(payload.signatureFileId || "").trim();
  assert(signatureLocalPath || signatureFileId, "Missing signature");

  const signature = signatureFileId
    ? { type: "cloudFileID", value: signatureFileId }
    : { type: "localTempPath", value: signatureLocalPath };

  const bundleHash = String(payload.bundleHash || "").trim();
  const lang = String(payload.lang || "eng").trim() || "eng";
  const docs = Array.isArray(payload.docs) ? payload.docs : [];
  const hasDocs = docs.length > 0;

  // ✅ 有文件時才要求 bundleHash + docs
  if (hasDocs) {
    assert(bundleHash, "Missing bundleHash");

    docs.forEach((d) => {
      assert(String(d.docId || "").trim(), "Bad docs item");
      assert(String(d.versionId || "").trim(), "Bad docs item");
    });
  }

  const t = now();
  const record = {
    created_at: t,
    updated_at: t,
    openid,
    role,
    agree: true,
    hasDocs,

    // ✅ 沒有文件時允許空 bundle/docs
    bundleHash: hasDocs ? bundleHash : "",
    lang,
    docsSnapshot: hasDocs ? docs : [],

    signature
  };

  const r = await db.collection(COL_AGREEMENTS).add({ data: record });
  return { ok: true, id: r._id };
}

async function safetyGet({ openid, data }) {
  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  assert(id, "Missing id");

  const doc = await safeGetOneById(COL_AGREEMENTS, id);
  if (!doc || doc.openid !== openid || doc.role !== role) throw new Error("Safety agreement not found");

  return { ok: true, safetyAgreement: doc };
}

/* =========================
 * ADMIN (align fake APIs)
 * ========================= */

async function adminSafetyLangOptionsGet({ openid }) {
  await assertSeniorPlus(openid);
  return { ok: true, options: getContentLangOptions() };
}

async function adminSafetyDocsList({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "logistics");
  const includeArchived = !!(data && data.includeArchived);

  // docs
  const docsRes = await db.collection(COL_DOCS).get();
  let docs = (docsRes && docsRes.data) ? docsRes.data : [];
  docs = docs
    .filter((d) => (includeArchived ? true : !d.isArchived))
    .map((d, i) => ({
      _id: d._id,
      created_at: d.created_at || 0,
      updated_at: d.updated_at || 0,
      created_by: d.created_by || "",
      isArchived: !!d.isArchived,
      adminTitle: String(d.adminTitle || ""),
      order: Number(d.order || 0),
      _fallbackIdx: i
    }))
    .sort((a, b) => {
      const ao = Number(a.order || 0);
      const bo = Number(b.order || 0);
      const aHas = ao > 0;
      const bHas = bo > 0;

      if (aHas && bHas) return (ao - bo) || (a._id > b._id ? 1 : -1);
      if (aHas) return -1;
      if (bHas) return 1;
      return a._fallbackIdx - b._fallbackIdx;
    })
    .map(({ _fallbackIdx, ...rest }) => rest);

  // versions
  const verRes = await db.collection(COL_VERSIONS).get();
  let versions = (verRes && verRes.data) ? verRes.data : [];
  versions = versions.filter((v) => (includeArchived ? true : !v.isArchived));

  const versionsByDoc = {};
  versions.forEach((v) => {
    ensureFilesByLangAllKeys(v);
    ensureTitleByLangAllKeys(v);

    if (!versionsByDoc[v.docId]) versionsByDoc[v.docId] = [];
    versionsByDoc[v.docId].push({
      _id: v._id,
      docId: v.docId,
      created_at: v.created_at || 0,
      created_by: v.created_by || "",
      updated_at: v.updated_at || 0,
      isArchived: !!v.isArchived,
      versionName: String(v.versionName || ""),
      defaultLang: String(v.defaultLang || ""),
      titleByLang: v.titleByLang || {},
      filesByLang: v.filesByLang || {}
    });
  });

  Object.keys(versionsByDoc).forEach((k) => {
    versionsByDoc[k].sort((a, b) => (Number(b.created_at || 0) - Number(a.created_at || 0)));
  });

  const publish = (await getRolePublishList(role)).slice().sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  return { ok: true, role, docs, versionsByDoc, publish };
}

async function adminSafetyDocCreate({ openid, data }) {
  await assertSeniorPlus(openid);

  const payload = data || {};
  const adminTitle = String(payload.adminTitle || "").trim();
  if (!adminTitle) throw new Error("Missing title");

  const docsRes = await db.collection(COL_DOCS).get();
  const docs = (docsRes && docsRes.data) ? docsRes.data : [];
  const existing = docs.map((d) => Number((d && d.order) || 0)).filter((n) => n > 0);
  const maxOrder = existing.length ? Math.max(...existing) : 0;

  const t = now();
  const record = {
    created_at: t,
    updated_at: t,
    created_by: openid,
    isArchived: false,
    adminTitle,
    order: maxOrder + 10
  };

  const r = await db.collection(COL_DOCS).add({ data: record });
  return { ok: true, docId: r._id };
}

async function adminSafetyDocRenameTitle({ openid, data }) {
  await assertSeniorPlus(openid);

  const docId = String((data && data.docId) || "").trim();
  const adminTitle = String((data && data.adminTitle) || "").trim();
  assert(docId, "Missing docId");
  assert(adminTitle, "Missing title");

  const doc = await findDoc(docId);
  if (doc.isArchived) throw new Error("Doc archived");

  await db.collection(COL_DOCS).doc(docId).update({
    data: { adminTitle, updated_at: now() }
  });

  return { ok: true };
}

async function adminSafetyDocSetArchived({ openid, data }) {
  await assertSeniorPlus(openid);

  const docId = String((data && data.docId) || "").trim();
  const archived = !!(data && data.archived);
  assert(docId, "Missing docId");

  const doc = await findDoc(docId);

  await db.collection(COL_DOCS).doc(docId).update({
    data: { isArchived: archived, updated_at: now() }
  });

  // align fake：archive doc -> 從所有 role publish 移除
  if (archived && !doc.isArchived) {
    for (const r of SYSTEM_ROLES) {
      const cur = await getRolePublishList(r);
      const next = cur.filter((p) => String(p.docId || "") !== docId);
      if (next.length !== cur.length) await setRolePublishList(r, next);
    }
  }

  return { ok: true };
}

async function adminSafetyDocsReorder({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "");
  const orders = Array.isArray(data && data.orders) ? data.orders : [];
  if (!role) throw new Error("Missing role");

  const seen = new Set();
  const normalized = [];

  for (let i = 0; i < orders.length; i++) {
    const item = orders[i] || {};
    const docId = String(item.docId || "").trim();
    const order = Number(item.order || ((i + 1) * 10));

    if (!docId) throw new Error("Missing docId");
    if (seen.has(docId)) throw new Error("Duplicate docId");
    seen.add(docId);

    const doc = await findDoc(docId);
    normalized.push({
      docId,
      order,
      createdAt: Number(doc.created_at || 0)
    });
  }

  normalized.sort((a, b) => {
    const ao = Number(a.order || 0);
    const bo = Number(b.order || 0);
    if (ao !== bo) return ao - bo;
    return a.docId > b.docId ? 1 : -1;
  });

  for (let i = 0; i < normalized.length; i++) {
    const item = normalized[i];
    await db.collection(COL_DOCS).doc(item.docId).update({
      data: {
        order: (i + 1) * 10,
        updated_at: now()
      }
    });
  }

  return { ok: true };
}

async function adminSafetyDocVersionCreate({ openid, data }) {
  await assertSeniorPlus(openid);

  const payload = data || {};
  const docId = String(payload.docId || "").trim();
  const versionName = String(payload.versionName || "").trim();
  const defaultLangReq = String(payload.defaultLang || "").trim();

  assert(docId, "Missing docId");

  const doc = await findDoc(docId);
  if (doc.isArchived) throw new Error("Doc archived");

  const inFiles = normalizeFilesByLangInput(payload.filesByLang || {});
  const hasAny = Object.keys(inFiles).some((k) => filePresent(inFiles[k]));
  if (!hasAny) throw new Error("Missing pdf file");

  const inTitles = normalizeTitleByLangInput(payload.titleByLang || {});
  const uploadedLangs = Object.keys(inFiles).filter((k) => filePresent(inFiles[k]));

  // real 環境必須保存 cloud fileId，預覽時才能重新換 temp url
  assertCloudFileIdsForLangs(inFiles, uploadedLangs);

  for (const lang of uploadedLangs) {
    if (!String(inTitles[lang] || "").trim()) throw new Error(`Missing title for ${lang}`);
  }

  const t = now();
  const ver = {
    docId,
    created_at: t,
    updated_at: t,
    created_by: openid,
    isArchived: false,
    versionName,
    defaultLang: "",
    titleByLang: {},
    filesByLang: {}
  };

  ensureFilesByLangAllKeys(ver);
  ensureTitleByLangAllKeys(ver);

  Object.keys(inFiles).forEach((k) => {
    ver.filesByLang[k] = {
      ...ver.filesByLang[k],
      fileId: String(inFiles[k].fileId || "").trim(),
      fileName: String(inFiles[k].fileName || "").trim(),
      fileHash: String(inFiles[k].fileHash || "").trim()
    };

    const f = ver.filesByLang[k] || {};
    if (!String(f.fileHash || "").trim()) {
      const base = `${String(f.fileId || "")}|${String(f.fileName || "")}`;
      if (String(f.fileId || "").trim() || String(f.fileName || "").trim()) {
        ver.filesByLang[k].fileHash = fnv1a32(base);
      }
    }
  });

  Object.keys(inTitles).forEach((k) => {
    ver.titleByLang[k] = String(inTitles[k] || "").trim();
  });

  ver.defaultLang =
    pickDefaultLangForCreate(ver.filesByLang, defaultLangReq) ||
    pickFirstLangByLexicon(getExistingLangs(ver)) ||
    "eng";

  const r = await db.collection(COL_VERSIONS).add({ data: ver });
  return { ok: true, versionId: r._id };
}

async function adminSafetyDocVersionRename({ openid, data }) {
  await assertSeniorPlus(openid);

  const versionId = String((data && data.versionId) || "").trim();
  const name = String((data && data.versionName) || "").trim();
  assert(versionId, "Missing versionId");
  assert(name, "Missing versionName");

  const ver = await findVersion(versionId);
  if (ver.isArchived) throw new Error("Version archived");

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: { versionName: name, updated_at: now() }
  });

  return { ok: true };
}

async function adminSafetyDocVersionSetArchived({ openid, data }) {
  await assertSeniorPlus(openid);

  const versionId = String((data && data.versionId) || "").trim();
  const archived = !!(data && data.archived);
  assert(versionId, "Missing versionId");

  const ver = await findVersion(versionId);

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: { isArchived: archived, updated_at: now() }
  });

  // align fake：archive version -> 從所有 role publish 移除
  if (archived && !ver.isArchived) {
    for (const r of SYSTEM_ROLES) {
      const cur = await getRolePublishList(r);
      const next = cur.filter((p) => String(p.versionId || "") !== versionId);
      if (next.length !== cur.length) await setRolePublishList(r, next);
    }
  }

  return { ok: true };
}

async function adminSafetyDocVersionSetTitleByLang({ openid, data }) {
  await assertSeniorPlus(openid);

  const versionId = String((data && data.versionId) || "").trim();
  const inTitles = normalizeTitleByLangInput((data && data.titleByLang) || {});
  if (!versionId) throw new Error("Missing versionId");
  if (!Object.keys(inTitles).length) throw new Error("Missing titleByLang");

  const ver = await findVersion(versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureTitleByLangAllKeys(ver);

  Object.keys(inTitles).forEach((k) => {
    ver.titleByLang[k] = String(inTitles[k] || "").trim();
  });

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: { titleByLang: ver.titleByLang, updated_at: now() }
  });

  return { ok: true };
}

async function adminSafetyDocVersionUpsertLangFile({ openid, data }) {
  await assertSeniorPlus(openid);

  const versionId = String((data && data.versionId) || "").trim();
  const lang = String((data && data.lang) || "").trim();
  const file = (data && data.file) || {};
  const title = String((data && data.title) || "").trim();

  const allowed = new Set(getContentLangCodes());
  if (!lang || !allowed.has(lang)) throw new Error("Unsupported lang");
  assert(versionId, "Missing versionId");

  const incomingFileId = String(file.fileId || "").trim();
  if (!incomingFileId) throw new Error(`Missing cloud fileId for ${lang}`);

  const ver = await findVersion(versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureFilesByLangAllKeys(ver);
  ensureTitleByLangAllKeys(ver);

  const beforeCount = getExistingLangs(ver).length;

  ver.filesByLang[lang] = {
    ...ver.filesByLang[lang],
    fileId: incomingFileId,
    fileName: String(file.fileName || "").trim(),
    fileHash: String(file.fileHash || "").trim()
  };

  if (!String(ver.filesByLang[lang].fileHash || "").trim()) {
    const base = `${String(ver.filesByLang[lang].fileId || "")}|${String(ver.filesByLang[lang].fileName || "")}`;
    if (String(ver.filesByLang[lang].fileId || "").trim() || String(ver.filesByLang[lang].fileName || "").trim()) {
      ver.filesByLang[lang].fileHash = fnv1a32(base);
    }
  }

  if (title) ver.titleByLang[lang] = title;

  const afterCount = getExistingLangs(ver).length;
  if (!String(ver.defaultLang || "").trim() || (beforeCount === 0 && afterCount > 0)) {
    ver.defaultLang = lang;
  }

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      filesByLang: ver.filesByLang,
      titleByLang: ver.titleByLang,
      defaultLang: ver.defaultLang,
      updated_at: now()
    }
  });

  return { ok: true, defaultLang: String(ver.defaultLang || "") };
}

async function adminSafetyDocVersionSetDefaultLang({ openid, data }) {
  await assertSeniorPlus(openid);

  const versionId = String((data && data.versionId) || "").trim();
  const lang = String((data && data.defaultLang) || "").trim();
  assert(versionId, "Missing versionId");
  if (!lang) throw new Error("Missing defaultLang");

  const ver = await findVersion(versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureFilesByLangAllKeys(ver);

  if (!filePresent(ver.filesByLang[lang])) throw new Error("Default lang file not found");

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: { defaultLang: lang, updated_at: now() }
  });

  return { ok: true };
}

async function adminSafetyDocVersionDeleteLangFile({ openid, data }) {
  await assertSeniorPlus(openid);

  const versionId = String((data && data.versionId) || "").trim();
  const lang = String((data && data.lang) || "").trim();
  assert(versionId, "Missing versionId");
  assert(lang, "Missing lang");

  const ver = await findVersion(versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureFilesByLangAllKeys(ver);
  ensureTitleByLangAllKeys(ver);

  const exist = getExistingLangs(ver);
  if (exist.length <= 1) throw new Error("Only one language file. Archive the version instead.");
  if (!filePresent(ver.filesByLang[lang])) throw new Error("Lang file not found");

  ver.filesByLang[lang] = { ...ver.filesByLang[lang], fileId: "", fileName: "", fileHash: "" };
  ver.titleByLang[lang] = "";

  const remain = getExistingLangs(ver);
  const def = String(ver.defaultLang || "").trim();
  if (!def || def === lang || !filePresent(ver.filesByLang[def])) {
    ver.defaultLang = pickFirstLangByLexicon(remain) || "";
  }

  await db.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      filesByLang: ver.filesByLang,
      titleByLang: ver.titleByLang,
      defaultLang: ver.defaultLang,
      updated_at: now()
    }
  });

  return { ok: true, defaultLang: String(ver.defaultLang || "") };
}

async function adminSafetyDocsPublishSet({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "");
  const publish = Array.isArray(data && data.publish) ? data.publish : [];

  // normalize + validate (align fake)
  const normalized = publish.map((p, idx) => {
    const docId = String(p.docId || "").trim();
    const versionId = String(p.versionId || "").trim();
    const order = Number(p.order || (idx + 1) * 10);

    if (!docId || !versionId) throw new Error("Bad publish item");
    return { docId, versionId, order };
  });

  // validate doc/version existence + archived + docId match
  for (const item of normalized) {
    const doc = await findDoc(item.docId);
    if (doc.isArchived) throw new Error("Doc archived");

    const ver = await findVersion(item.versionId);
    if (ver.isArchived) throw new Error("Version archived");
    if (String(ver.docId) !== String(item.docId)) throw new Error("Version-doc mismatch");

    ensureFilesByLangAllKeys(ver);
    if (!getExistingLangs(ver).length) throw new Error("Missing pdf file");
  }

  // dedup by docId (align fake)
  const seen = new Set();
  const dedup = [];
  normalized.forEach((p) => {
    if (seen.has(p.docId)) return;
    seen.add(p.docId);
    dedup.push(p);
  });

  await setRolePublishList(role, dedup);
  return { ok: true };
}

module.exports = {
  // user
  safetyGetContent,
  safetySubmit,
  safetyGet,

  // admin (align fake)
  adminSafetyLangOptionsGet,
  adminSafetyDocsList,
  adminSafetyDocCreate,
  adminSafetyDocRenameTitle,
  adminSafetyDocSetArchived,
  adminSafetyDocsReorder,

  adminSafetyDocVersionCreate,
  adminSafetyDocVersionSetArchived,
  adminSafetyDocVersionRename,

  adminSafetyDocVersionUpsertLangFile,
  adminSafetyDocVersionSetDefaultLang,
  adminSafetyDocVersionDeleteLangFile,

  adminSafetyDocVersionSetTitleByLang,
  adminSafetyDocsPublishSet
};