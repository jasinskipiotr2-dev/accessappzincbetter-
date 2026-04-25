// miniprogram/cloud/fake/handlers/safety.js
const { DB_CAP, ROLE } = require("../constants");
const { genId, findMe } = require("../db");
const { ensureAllowedRole, now } = require("../utils");
const { requireAdmin } = require("../validators");
const {
  getContentLangOptions,
  getContentLangCodes,
  normalizeLangTextMap,
  pickFirstLangByLexicon
} = require("./_content_lang");
const {
  filePresent,
  makeEmptyFileRef,
  ensureFilesByLangAllKeys,
  getExistingLangs,
  pickFileSmart,
  normalizeFilesByLangInput,
  normalizeFileRef,
  pickDefaultLangForCreate,
  hasWx,
  ensureDir,
  buildUserDataPath
} = require("./_filekit");

/* =========================
 * store / constants
 * ========================= */

function getStore(db) {
  return db;
}

const COL_DOCS = "safetyDocs";
const COL_VERSIONS = "safetyDocVersions";
const COL_PUBLISH = "safetyDocPublishByRole";
const COL_AGREEMENTS = "safety_agreements";

const SYSTEM_ROLES = ["logistics", "supplier", "visitor"];

/* =========================
 * hash
 * ========================= */

function fnv1a32(str) {
  let h = 0x811c9dc5;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return (`00000000${h.toString(16)}`).slice(-8);
}

/* =========================
 * role / admin
 * ========================= */

function isSeniorPlus(adminRole) {
  return adminRole === ROLE.SUPER || adminRole === ROLE.SENIOR;
}

async function assertSeniorPlus(db, openid) {
  const me = requireAdmin(await findMe(db, openid));
  const r = String((me && me.role) || "");
  if (!isSeniorPlus(r)) throw new Error("Permission denied");
  return me;
}

/* =========================
 * tiny helpers
 * ========================= */

function ensureTitleByLangAllKeys(ver) {
  const v = ver || {};
  v.titleByLang = normalizeLangTextMap(v.titleByLang || {});
  return v;
}

function versionHasAnyFile(ver) {
  const files = (ver && ver.filesByLang) || {};
  const langs = Object.keys(files);
  for (let i = 0; i < langs.length; i++) {
    if (filePresent(files[langs[i]])) return true;
  }
  return false;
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

function computeBundleHash(published, lang) {
  const parts = [];
  (published || []).forEach(({ doc, ver }) => {
    const picked = pickFileSmart(ver, lang);
    const f = picked.file || {};
    const h = String(f.fileHash || "");
    const title = pickTitleSmart(doc, ver, lang, picked.langUsed);
    parts.push(`${doc._id}:${ver._id}:${h}:${String(ver.defaultLang || "")}:${fnv1a32(title)}`);
  });
  return fnv1a32(parts.join("|"));
}

/* =========================
 * db helpers
 * ========================= */

async function findDoc(db, docId) {
  const store = getStore(db);
  const id = String(docId || "").trim();
  if (!id) throw new Error("Missing docId");
  const doc = (store[COL_DOCS] || []).find((x) => x && x._id === id);
  if (!doc) throw new Error("Doc not found");
  return doc;
}

async function findVersion(db, versionId) {
  const store = getStore(db);
  const id = String(versionId || "").trim();
  if (!id) throw new Error("Missing versionId");
  const ver = (store[COL_VERSIONS] || []).find((x) => x && x._id === id);
  if (!ver) throw new Error("Version not found");
  return ver;
}

async function getRolePublishList(db, role) {
  const store = getStore(db);
  const rid = String(role || "").trim();
  if (!rid) throw new Error("Missing role");
  const list = store[COL_PUBLISH] && Array.isArray(store[COL_PUBLISH][rid]) ? store[COL_PUBLISH][rid] : [];
  return list.slice();
}

async function setRolePublishList(db, role, publishList) {
  const store = getStore(db);
  const rid = String(role || "").trim();
  if (!rid) throw new Error("Missing role");

  store[COL_PUBLISH] = store[COL_PUBLISH] || {};
  store[COL_PUBLISH][rid] = Array.isArray(publishList) ? publishList.slice() : [];
}

async function ensurePublishFallback(db) {
  const store = getStore(db);
  ensureFakeSafetyDbShape(store);

  const docs = (store[COL_DOCS] || []).filter((d) => d && !d.isArchived);
  const versions = (store[COL_VERSIONS] || []).filter((v) => v && !v.isArchived);

  if (!docs.length) return;

  for (const role of SYSTEM_ROLES) {
    const current = store[COL_PUBLISH] && store[COL_PUBLISH][role];
    if (Array.isArray(current)) continue;

    const publish = [];
    let order = 10;

    docs.forEach((doc) => {
      const vers = versions
        .filter((v) => String(v.docId) === String(doc._id))
        .slice()
        .sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));

      const picked = vers.find((v) => {
        ensureFilesByLangAllKeys(v, getContentLangCodes());
        return versionHasAnyFile(v);
      });

      if (!picked) return;

      publish.push({
        docId: doc._id,
        versionId: picked._id,
        order
      });
      order += 10;
    });

    await setRolePublishList(store, role, publish);
  }
}

async function listPublishedDocsForRole(db, role) {
  await ensurePublishFallback(db);

  const store = getStore(db);
  const list = (await getRolePublishList(store, role))
    .slice()
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  return list
    .map((p) => {
      const doc = (store[COL_DOCS] || []).find((d) => d && d._id === p.docId && !d.isArchived);
      if (!doc) return null;

      const ver = (store[COL_VERSIONS] || []).find(
        (v) => v && v._id === p.versionId && String(v.docId) === String(p.docId) && !v.isArchived
      );
      if (!ver) return null;

      ensureFilesByLangAllKeys(ver, getContentLangCodes());
      ensureTitleByLangAllKeys(ver);

      if (!versionHasAnyFile(ver)) return null;
      return { publish: p, doc, ver };
    })
    .filter(Boolean);
}

/* =========================
 * input normalize
 * ========================= */

function normalizeTitleByLangInput(titleByLang) {
  return normalizeLangTextMap(titleByLang || {});
}

/* =========================
 * USER
 * ========================= */

async function safetyGetContent(ctx) {
  const { db, data, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  const role = ensureAllowedRole((data && data.role) || "");
  const lang = String((data && data.lang) || "eng").trim() || "eng";

  ensureSeedPdfFilesWritten();

  const published = await listPublishedDocsForRole(store, role);
  const docs = published.map(({ doc, ver }) => {
    ensureFilesByLangAllKeys(ver, getContentLangCodes());
    ensureTitleByLangAllKeys(ver);

    const picked = pickFileSmart(ver, lang);
    const file = picked.file || {};
    const langUsed = picked.langUsed;
    const title = pickTitleSmart(doc, ver, lang, langUsed);

    return {
      docId: doc._id,
      versionId: ver._id,
      versionName: String(ver.versionName || ""),
      defaultLang: String(ver.defaultLang || ""),
      langUsed: String(langUsed || ""),
      title,
      fileName: String(file.fileName || ""),
      fileHash: String(file.fileHash || ""),
      fileId: String(file.fileId || ""),
      localPath: String(file.localPath || ""),
      localKey: String(file.localKey || ""),
      tempUrl: "",
      tempUrlStatus: 0,
      tempUrlError: ""
    };
  });

  const bundleHash = computeBundleHash(published, lang);

  setDb(store);
  return { ok: true, role, lang, docs, bundleHash };
}

async function safetySubmit(ctx) {
  const { db, requesterOpenid, data, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);

  const signatureLocalPath = String(payload.signatureLocalPath || "").trim();
  const signatureFileId = String(payload.signatureFileId || "").trim();
  if (!signatureLocalPath && !signatureFileId) throw new Error("Missing signature");

  const signature = signatureFileId
    ? { type: "cloudFileID", value: signatureFileId }
    : { type: "localTempPath", value: signatureLocalPath };

  const bundleHash = String(payload.bundleHash || "").trim();
  const lang = String(payload.lang || "eng").trim() || "eng";
  const docs = Array.isArray(payload.docs) ? payload.docs : [];
  const hasDocs = docs.length > 0;

  if (hasDocs) {
    if (!bundleHash) throw new Error("Missing bundleHash");
    docs.forEach((d) => {
      if (!String(d.docId || "").trim()) throw new Error("Bad docs item");
      if (!String(d.versionId || "").trim()) throw new Error("Bad docs item");
    });
  }

  const t = now();
  const record = {
    _id: genId("sa"),
    created_at: t,
    updated_at: t,
    openid: requesterOpenid,
    role,
    agree: true,
    hasDocs,
    bundleHash: hasDocs ? bundleHash : "",
    lang,
    docsSnapshot: hasDocs ? docs : [],
    signature
  };

  store[COL_AGREEMENTS].unshift(record);

  const cap = Math.max(DB_CAP.safety_agreements || 300, 300);
  if (store[COL_AGREEMENTS].length > cap) {
    store[COL_AGREEMENTS] = store[COL_AGREEMENTS].slice(0, cap);
  }

  setDb(store);
  return { ok: true, id: record._id };
}

async function safetyGet(ctx) {
  const { db, requesterOpenid, data, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  if (!id) throw new Error("Missing id");

  const doc = (store[COL_AGREEMENTS] || []).find((x) => x && String(x._id) === id);
  if (!doc || String(doc.openid || "") !== String(requesterOpenid || "") || String(doc.role || "") !== role) {
    throw new Error("Safety agreement not found");
  }

  setDb(store);
  return { ok: true, safetyAgreement: doc };
}

/* =========================
 * ADMIN
 * ========================= */

async function adminSafetyLangOptionsGet(ctx) {
  const { db, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  setDb(store);
  return { ok: true, options: getContentLangOptions() };
}

async function adminSafetyDocsList(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);
  ensureSeedPdfFilesWritten();

  await assertSeniorPlus(store, requesterOpenid);

  const role = ensureAllowedRole((data && data.role) || "logistics");
  const includeArchived = !!(data && data.includeArchived);

  const docs = (store[COL_DOCS] || [])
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

  const versionsByDoc = {};
  (store[COL_VERSIONS] || [])
    .filter((v) => (includeArchived ? true : !v.isArchived))
    .forEach((v) => {
      ensureFilesByLangAllKeys(v, getContentLangCodes());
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
    versionsByDoc[k].sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));
  });

  const publish = (await getRolePublishList(store, role))
    .slice()
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  setDb(store);
  return { ok: true, role, docs, versionsByDoc, publish };
}

async function adminSafetyDocCreate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  const payload = data || {};
  const adminTitle = String(payload.adminTitle || "").trim();
  if (!adminTitle) throw new Error("Missing title");

  const existing = (store[COL_DOCS] || []).map((d) => Number((d && d.order) || 0)).filter((n) => n > 0);
  const maxOrder = existing.length ? Math.max.apply(null, existing) : 0;

  const t = now();
  const doc = {
    _id: genId("sd"),
    created_at: t,
    updated_at: t,
    created_by: requesterOpenid,
    isArchived: false,
    adminTitle,
    order: maxOrder + 10
  };

  store[COL_DOCS].unshift(doc);
  setDb(store);
  return { ok: true, docId: doc._id };
}

async function adminSafetyDocRenameTitle(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  const docId = String((data && data.docId) || "").trim();
  const adminTitle = String((data && data.adminTitle) || "").trim();
  if (!docId) throw new Error("Missing docId");
  if (!adminTitle) throw new Error("Missing title");

  const doc = await findDoc(store, docId);
  if (doc.isArchived) throw new Error("Doc archived");

  doc.adminTitle = adminTitle;
  doc.updated_at = now();

  setDb(store);
  return { ok: true };
}

async function adminSafetyDocSetArchived(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  const docId = String((data && data.docId) || "").trim();
  const archived = !!(data && data.archived);
  if (!docId) throw new Error("Missing docId");

  const doc = await findDoc(store, docId);
  doc.isArchived = archived;
  doc.updated_at = now();

  if (archived) {
    for (const r of SYSTEM_ROLES) {
      const cur = await getRolePublishList(store, r);
      store[COL_PUBLISH][r] = cur.filter((p) => String(p.docId || "") !== docId);
    }
  }

  setDb(store);
  return { ok: true };
}

async function adminSafetyDocsReorder(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  ensureAllowedRole((data && data.role) || "");
  const orders = Array.isArray(data && data.orders) ? data.orders : [];

  const seen = new Set();
  const normalized = orders.map((x, idx) => {
    const docId = String((x && x.docId) || "").trim();
    const order = Number((x && x.order) || ((idx + 1) * 10));

    if (!docId) throw new Error("Missing docId");
    if (seen.has(docId)) throw new Error("Duplicate docId");
    seen.add(docId);

    const doc = (store[COL_DOCS] || []).find((d) => d && d._id === docId);
    if (!doc) throw new Error("Doc not found");

    return { docId, order, createdAt: Number(doc.created_at || 0) };
  });

  normalized.sort((a, b) => {
    const ao = Number(a.order || 0);
    const bo = Number(b.order || 0);
    if (ao !== bo) return ao - bo;
    return a.docId > b.docId ? 1 : -1;
  });

  normalized.forEach((item, idx) => {
    const doc = (store[COL_DOCS] || []).find((d) => d && d._id === item.docId);
    if (!doc) return;
    doc.order = (idx + 1) * 10;
    doc.updated_at = now();
  });

  setDb(store);
  return { ok: true };
}

async function adminSafetyDocVersionCreate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  const payload = data || {};
  const docId = String(payload.docId || "").trim();
  const versionName = String(payload.versionName || "").trim();
  const defaultLangReq = String(payload.defaultLang || "").trim();

  if (!docId) throw new Error("Missing docId");

  const doc = await findDoc(store, docId);
  if (doc.isArchived) throw new Error("Doc archived");

  const inFiles = normalizeFilesByLangInput(payload.filesByLang || {}, getContentLangCodes(), fnv1a32);
  const hasAny = Object.keys(inFiles).some((k) => filePresent(inFiles[k]));
  if (!hasAny) throw new Error("Missing pdf file");

  const inTitles = normalizeTitleByLangInput(payload.titleByLang || {});
  const uploadedLangs = Object.keys(inFiles).filter((k) => filePresent(inFiles[k]));

  for (const lang of uploadedLangs) {
    if (!String(inTitles[lang] || "").trim()) throw new Error(`Missing title for ${lang}`);
  }

  const t = now();
  const ver = {
    _id: genId("sdv"),
    docId,
    created_at: t,
    updated_at: t,
    created_by: requesterOpenid,
    isArchived: false,
    versionName,
    defaultLang: "",
    titleByLang: {},
    filesByLang: {}
  };

  ensureFilesByLangAllKeys(ver, getContentLangCodes());
  ensureTitleByLangAllKeys(ver);

  Object.keys(inFiles).forEach((k) => {
    ver.filesByLang[k] = {
      ...ver.filesByLang[k],
      ...normalizeFileRef(inFiles[k], fnv1a32)
    };
  });

  Object.keys(inTitles).forEach((k) => {
    ver.titleByLang[k] = String(inTitles[k] || "").trim();
  });

  ver.defaultLang =
    pickDefaultLangForCreate(ver.filesByLang, defaultLangReq) ||
    pickFirstLangByLexicon(getExistingLangs(ver)) ||
    "eng";

  store[COL_VERSIONS].unshift(ver);

  const cap = Math.max(DB_CAP.safety_rules_versions || 200, 200);
  if (store[COL_VERSIONS].length > cap) {
    store[COL_VERSIONS] = store[COL_VERSIONS].slice(0, cap);
  }

  setDb(store);
  return { ok: true, versionId: ver._id };
}

async function adminSafetyDocVersionRename(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  const versionId = String((data && data.versionId) || "").trim();
  const name = String((data && data.versionName) || "").trim();
  if (!versionId) throw new Error("Missing versionId");
  if (!name) throw new Error("Missing versionName");

  const ver = await findVersion(store, versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ver.versionName = name;
  ver.updated_at = now();

  setDb(store);
  return { ok: true };
}

async function adminSafetyDocVersionSetArchived(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  const versionId = String((data && data.versionId) || "").trim();
  const archived = !!(data && data.archived);
  if (!versionId) throw new Error("Missing versionId");

  const ver = await findVersion(store, versionId);
  ver.isArchived = archived;
  ver.updated_at = now();

  if (archived) {
    for (const r of SYSTEM_ROLES) {
      const cur = await getRolePublishList(store, r);
      store[COL_PUBLISH][r] = cur.filter((p) => String(p.versionId || "") !== versionId);
    }
  }

  setDb(store);
  return { ok: true };
}

async function adminSafetyDocVersionSetTitleByLang(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  const versionId = String((data && data.versionId) || "").trim();
  const inTitles = normalizeTitleByLangInput((data && data.titleByLang) || {});
  if (!versionId) throw new Error("Missing versionId");
  if (!Object.keys(inTitles).length) throw new Error("Missing titleByLang");

  const ver = await findVersion(store, versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureTitleByLangAllKeys(ver);

  Object.keys(inTitles).forEach((k) => {
    ver.titleByLang[k] = String(inTitles[k] || "").trim();
  });

  ver.updated_at = now();
  setDb(store);
  return { ok: true };
}

async function adminSafetyDocVersionUpsertLangFile(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  const versionId = String((data && data.versionId) || "").trim();
  const lang = String((data && data.lang) || "").trim();
  const file = (data && data.file) || {};
  const title = String((data && data.title) || "").trim();

  const allowed = new Set(getContentLangCodes());
  if (!lang || !allowed.has(lang)) throw new Error("Unsupported lang");
  if (!versionId) throw new Error("Missing versionId");

  const ver = await findVersion(store, versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureFilesByLangAllKeys(ver, getContentLangCodes());
  ensureTitleByLangAllKeys(ver);

  const beforeCount = getExistingLangs(ver).length;

  ver.filesByLang[lang] = {
    ...ver.filesByLang[lang],
    ...normalizeFileRef(file, fnv1a32)
  };

  if (title) ver.titleByLang[lang] = title;

  const afterCount = getExistingLangs(ver).length;
  if (!String(ver.defaultLang || "").trim() || (beforeCount === 0 && afterCount > 0)) {
    ver.defaultLang = lang;
  }

  ver.updated_at = now();
  setDb(store);
  return { ok: true, defaultLang: String(ver.defaultLang || "") };
}

async function adminSafetyDocVersionSetDefaultLang(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  const versionId = String((data && data.versionId) || "").trim();
  const lang = String((data && data.defaultLang) || "").trim();
  if (!versionId) throw new Error("Missing versionId");
  if (!lang) throw new Error("Missing defaultLang");

  const ver = await findVersion(store, versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureFilesByLangAllKeys(ver, getContentLangCodes());
  if (!filePresent(ver.filesByLang[lang])) throw new Error("Default lang file not found");

  ver.defaultLang = lang;
  ver.updated_at = now();

  setDb(store);
  return { ok: true };
}

async function adminSafetyDocVersionDeleteLangFile(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  const versionId = String((data && data.versionId) || "").trim();
  const lang = String((data && data.lang) || "").trim();
  if (!versionId) throw new Error("Missing versionId");
  if (!lang) throw new Error("Missing lang");

  const ver = await findVersion(store, versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureFilesByLangAllKeys(ver, getContentLangCodes());
  ensureTitleByLangAllKeys(ver);

  const exist = getExistingLangs(ver);
  if (exist.length <= 1) throw new Error("Only one language file. Archive the version instead.");
  if (!filePresent(ver.filesByLang[lang])) throw new Error("Lang file not found");

  ver.filesByLang[lang] = makeEmptyFileRef();
  ver.titleByLang[lang] = "";

  const remain = getExistingLangs(ver);
  const def = String(ver.defaultLang || "").trim();
  if (!def || def === lang || !filePresent(ver.filesByLang[def])) {
    ver.defaultLang = pickFirstLangByLexicon(remain) || "";
  }

  ver.updated_at = now();
  setDb(store);
  return { ok: true, defaultLang: String(ver.defaultLang || "") };
}

async function adminSafetyDocsPublishSet(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  ensureFakeSafetyDbShape(store);
  seedIfEmpty(store);

  await assertSeniorPlus(store, requesterOpenid);

  const role = ensureAllowedRole((data && data.role) || "");
  const publish = Array.isArray(data && data.publish) ? data.publish : [];

  const normalized = [];
  for (let i = 0; i < publish.length; i++) {
    const p = publish[i] || {};
    const docId = String(p.docId || "").trim();
    const versionId = String(p.versionId || "").trim();
    const order = Number(p.order || ((i + 1) * 10));

    if (!docId || !versionId) throw new Error("Bad publish item");

    const doc = await findDoc(store, docId);
    if (doc.isArchived) throw new Error("Doc archived");

    const ver = await findVersion(store, versionId);
    if (ver.isArchived) throw new Error("Version archived");
    if (String(ver.docId) !== String(docId)) throw new Error("Version-doc mismatch");

    ensureFilesByLangAllKeys(ver, getContentLangCodes());
    if (!getExistingLangs(ver).length) throw new Error("Missing pdf file");

    normalized.push({ docId, versionId, order });
  }

  const seen = new Set();
  const dedup = [];
  normalized.forEach((p) => {
    if (seen.has(p.docId)) return;
    seen.add(p.docId);
    dedup.push(p);
  });

  await setRolePublishList(store, role, dedup);

  setDb(store);
  return { ok: true };
}

/* =========================
 * FAKE-only helpers
 * - local DB shape
 * - seed PDFs / demo docs
 * ========================= */

function ensureFakeSafetyDbShape(db) {
  db[COL_AGREEMENTS] = db[COL_AGREEMENTS] || [];
  db[COL_DOCS] = db[COL_DOCS] || [];
  db[COL_VERSIONS] = db[COL_VERSIONS] || [];
  db[COL_PUBLISH] = db[COL_PUBLISH] || {};
  return db;
}

function escapePdfText(s) {
  return String(s || "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function buildMinimalPdfBytes(lines) {
  const textLines = (Array.isArray(lines) ? lines : [String(lines || "")]).filter(Boolean);
  const y0 = 760;

  const ops = [];
  ops.push("BT");
  ops.push("/F1 16 Tf");
  let y = y0;
  textLines.forEach((ln) => {
    ops.push(`1 0 0 1 72 ${y} Tm`);
    ops.push(`(${escapePdfText(ln)}) Tj`);
    y -= 22;
  });
  ops.push("ET");
  const contentStream = `${ops.join("\n")}\n`;
  const contentLen = contentStream.length;

  const objs = [];
  objs.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objs.push("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  objs.push(
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] " +
      "/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n"
  );
  objs.push(`4 0 obj\n<< /Length ${contentLen} >>\nstream\n${contentStream}endstream\nendobj\n`);
  objs.push("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 0; i < objs.length; i++) {
    offsets.push(pdf.length);
    pdf += objs[i];
  }

  const xrefPos = pdf.length;
  pdf += "xref\n";
  pdf += `0 ${objs.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    const off = String(offsets[i]).padStart(10, "0");
    pdf += `${off} 00000 n \n`;
  }
  pdf += "trailer\n";
  pdf += `<< /Size ${objs.length + 1} /Root 1 0 R >>\n`;
  pdf += "startxref\n";
  pdf += `${xrefPos}\n`;
  pdf += "%%EOF\n";

  const buf = new ArrayBuffer(pdf.length);
  const u8 = new Uint8Array(buf);
  for (let i = 0; i < pdf.length; i++) u8[i] = pdf.charCodeAt(i) & 0xff;
  return u8;
}

function ensureSeedPdfFilesWritten() {
  const fallback = {
    ok: false,
    reason: "no_wx",
    paths: { intro: "", safety: "", nda: "" },
    localKeys: { intro: "seed:intro", safety: "seed:safety", nda: "seed:nda" }
  };

  if (!hasWx()) return fallback;

  const fs = wx.getFileSystemManager();
  const dir = buildUserDataPath("seed_safety_pdfs");
  ensureDir(dir);

  const makeIfMissing = (name, lines) => {
    const filePath = `${dir}/${name}.pdf`;
    try {
      fs.accessSync(filePath);
      return filePath;
    } catch (_) {
      const bytes = buildMinimalPdfBytes(lines);
      fs.writeFileSync(filePath, bytes.buffer, "binary");
      return filePath;
    }
  };

  const p1 = makeIfMissing("intro", ["Site Entry Notice", "Please follow staff instructions."]);
  const p2 = makeIfMissing("safety", ["Safety Rules", "Wear PPE in restricted areas."]);
  const p3 = makeIfMissing("nda", ["Confidentiality", "No photos without permission."]);

  return {
    ok: true,
    paths: { intro: p1, safety: p2, nda: p3 },
    localKeys: { intro: "seed:intro", safety: "seed:safety", nda: "seed:nda" }
  };
}

function seedTitleOf(docKey, lang) {
  const k = String(docKey || "");
  const l = String(lang || "").trim() || "eng";

  const dict = {
    intro: { eng: "Site Entry Notice", chs: "入厂须知", cht: "入廠須知" },
    safety: { eng: "Safety Rules", chs: "安全规则", cht: "安全規則" },
    nda: { eng: "Confidentiality Agreement", chs: "保密协议", cht: "保密協議" }
  };

  const row = dict[k] || {};
  return String(row[l] || row.eng || "").trim();
}

function seedIfEmpty(db) {
  ensureFakeSafetyDbShape(db);
  if ((db[COL_DOCS] || []).length > 0) return;

  const t = now();
  const wrote = ensureSeedPdfFilesWritten();
  const paths = (wrote && wrote.paths) || { intro: "", safety: "", nda: "" };
  const keys = (wrote && wrote.localKeys) || {
    intro: "seed:intro",
    safety: "seed:safety",
    nda: "seed:nda"
  };

  const docIntro = {
    _id: genId("sd"),
    created_at: t,
    updated_at: t,
    created_by: "seed",
    isArchived: false,
    adminTitle: "入廠須知",
    order: 10
  };
  const docSafety = {
    _id: genId("sd"),
    created_at: t,
    updated_at: t,
    created_by: "seed",
    isArchived: false,
    adminTitle: "安全規則",
    order: 20
  };
  const docNda = {
    _id: genId("sd"),
    created_at: t,
    updated_at: t,
    created_by: "seed",
    isArchived: false,
    adminTitle: "保密協議",
    order: 30
  };

  db[COL_DOCS].push(docIntro, docSafety, docNda);

  const mkVer = (docId, localPath, localKey, fileNameHint, docKey) => {
    const key = String(localKey || "").trim();
    const lp = String(localPath || "").trim();
    const name = String(fileNameHint || "seed.pdf");
    const fh = fnv1a32(`${lp || key || "seed"}|${name}`);

    const langs = getContentLangCodes();
    const filesByLang = {};
    langs.forEach((c) => {
      filesByLang[c] = makeEmptyFileRef();
    });

    filesByLang.eng = {
      fileId: "",
      localKey: key,
      localPath: lp,
      fileName: name,
      fileHash: fh
    };

    const titleByLang = {};
    langs.forEach((c) => {
      titleByLang[c] = seedTitleOf(docKey, c);
    });

    return {
      _id: genId("sdv"),
      docId,
      created_at: t,
      updated_at: t,
      created_by: "seed",
      isArchived: false,
      versionName: "v1",
      defaultLang: "eng",
      titleByLang,
      filesByLang
    };
  };

  const verIntro = mkVer(docIntro._id, paths.intro, keys.intro, "intro.pdf", "intro");
  const verSafety = mkVer(docSafety._id, paths.safety, keys.safety, "safety.pdf", "safety");
  const verNda = mkVer(docNda._id, paths.nda, keys.nda, "nda.pdf", "nda");

  db[COL_VERSIONS].push(verIntro, verSafety, verNda);

  db[COL_PUBLISH].logistics = [
    { docId: docIntro._id, versionId: verIntro._id, order: 10 },
    { docId: docSafety._id, versionId: verSafety._id, order: 20 },
    { docId: docNda._id, versionId: verNda._id, order: 30 }
  ];
  db[COL_PUBLISH].supplier = [
    { docId: docIntro._id, versionId: verIntro._id, order: 10 },
    { docId: docSafety._id, versionId: verSafety._id, order: 20 },
    { docId: docNda._id, versionId: verNda._id, order: 30 }
  ];
  db[COL_PUBLISH].visitor = [
    { docId: docNda._id, versionId: verNda._id, order: 10 }
  ];
}

module.exports = {
  safetyGetContent,
  safetySubmit,
  safetyGet,
  adminSafetyLangOptionsGet,
  adminSafetyDocsList,
  adminSafetyDocCreate,
  adminSafetyDocRenameTitle,
  adminSafetyDocSetArchived,
  adminSafetyDocsReorder,
  adminSafetyDocVersionCreate,
  adminSafetyDocVersionRename,
  adminSafetyDocVersionSetArchived,
  adminSafetyDocVersionSetTitleByLang,
  adminSafetyDocVersionUpsertLangFile,
  adminSafetyDocVersionSetDefaultLang,
  adminSafetyDocVersionDeleteLangFile,
  adminSafetyDocsPublishSet
};