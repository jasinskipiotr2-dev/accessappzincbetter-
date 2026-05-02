// cloudfunctions/app/handlers/safety.js
const { cloud } = require("../bootstrap");
const { ROLE, ALLOWED_ROLES } = require("../constants");
const { db: cloudDb, safeGetOneById, findMe } = require("../db");
const { requireAdmin } = require("../validators");
const { assert, uniq, now, safeStr, ensureAllowedRole } = require("../utils");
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
  pickDefaultLangForCreate
} = require("./_filekit");

function getStore(db) {
  return db || cloudDb;
}

const COL_DOCS = "safety_docs";
const COL_VERSIONS = "safety_doc_versions";
const COL_PUBLISH = "safety_doc_publish_by_role";
const COL_AGREEMENTS = "safety_agreements";

const SYSTEM_ROLES = Array.isArray(ALLOWED_ROLES) && ALLOWED_ROLES.length
  ? ALLOWED_ROLES.slice()
  : ["logistics", "supplier", "visitor"];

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
  const want = safeStr(requestedLang);
  const used = safeStr(langUsed);

  const a = safeStr(want && t[want]);
  if (a) return a;

  const b = safeStr(used && t[used]);
  if (b) return b;

  const c = safeStr(t.eng);
  if (c) return c;

  return "";
}

async function getTempUrlMapByFileIds(fileIds) {
  const ids = Array.from(new Set((fileIds || []).map((x) => safeStr(x)).filter(Boolean)));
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

      if (fileId) {
        out[fileId] = {
          tempUrl,
          status,
          errMsg
        };
      }
    });
  } catch (e) {
    console.error("[safety] getTempFileURL failed:", e);
  }

  return out;
}

function getTempUrlInfo(tempUrlMap, fileId) {
  const fid = safeStr(fileId);
  if (!fid) return { tempUrl: "", tempUrlStatus: 0, tempUrlError: "" };

  const item = tempUrlMap[fid] || {};
  return {
    tempUrl: safeStr(item.tempUrl),
    tempUrlStatus: Number(item.status || 0),
    tempUrlError: safeStr(item.errMsg)
  };
}

function computeBundleHash(publishedPairs, lang) {
  const parts = [];
  (publishedPairs || []).forEach(({ doc, ver }) => {
    const picked = pickFileSmart(ver, lang);
    const f = picked.file || {};
    const h = safeStr(f.fileHash);
    const title = pickTitleSmart(doc, ver, lang, picked.langUsed);
    parts.push(`${doc._id}:${ver._id}:${h}:${safeStr(ver.defaultLang)}:${fnv1a32(title)}`);
  });
  return fnv1a32(parts.join("|"));
}

/* =========================
 * db helpers
 * ========================= */

async function findDoc(db, docId) {
  const id = safeStr(docId);
  assert(id, "Missing docId");
  const doc = await safeGetOneById(db, COL_DOCS, id);
  if (!doc) throw new Error("Doc not found");
  return doc;
}

async function findVersion(db, versionId) {
  const id = safeStr(versionId);
  assert(id, "Missing versionId");
  const ver = await safeGetOneById(db, COL_VERSIONS, id);
  if (!ver) throw new Error("Version not found");
  return ver;
}

async function getRolePublishList(db, role) {
  const rid = safeStr(role);
  assert(rid, "Missing role");

  const doc = await safeGetOneById(db, COL_PUBLISH, rid);
  const list = doc && Array.isArray(doc.publish) ? doc.publish : [];
  return list.slice();
}

async function setRolePublishList(db, role, publishList) {
  const store = getStore(db);
  const rid = safeStr(role);
  assert(rid, "Missing role");

  await store.collection(COL_PUBLISH).doc(rid).set({
    data: {
      role: rid,
      publish: Array.isArray(publishList) ? publishList : [],
      updated_at: now()
    }
  });
}

async function ensurePublishFallback(db) {
  const store = getStore(db);

  const docsRes = await store.collection(COL_DOCS).get();
  const versRes = await store.collection(COL_VERSIONS).get();

  const docs = ((docsRes && docsRes.data) || []).filter((d) => d && !d.isArchived);
  const versions = ((versRes && versRes.data) || []).filter((v) => v && !v.isArchived);

  if (!docs.length) return;

  for (const role of SYSTEM_ROLES) {
    const current = await safeGetOneById(db, COL_PUBLISH, role);
    if (current && Array.isArray(current.publish)) continue;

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

    await setRolePublishList(db, role, publish);
  }
}

async function listPublishedDocsForRole(db, role) {
  const store = getStore(db);
  await ensurePublishFallback(db);

  const list = (await getRolePublishList(db, role))
    .slice()
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  if (!list.length) return [];

  const docIds = uniq(list.map((x) => safeStr(x.docId)).filter(Boolean));
  const verIds = uniq(list.map((x) => safeStr(x.versionId)).filter(Boolean));

  const docsMap = new Map();
  const versMap = new Map();

  if (docIds.length) {
    const docsRes = await store.collection(COL_DOCS).where({
      _id: store.command.in(docIds)
    }).get();
    ((docsRes && docsRes.data) || []).forEach((d) => docsMap.set(String(d._id), d));
  }

  if (verIds.length) {
    const versRes = await store.collection(COL_VERSIONS).where({
      _id: store.command.in(verIds)
    }).get();
    ((versRes && versRes.data) || []).forEach((v) => versMap.set(String(v._id), v));
  }

  return list
    .map((p) => {
      const doc = docsMap.get(safeStr(p.docId));
      if (!doc || doc.isArchived) return null;

      const ver = versMap.get(safeStr(p.versionId));
      if (!ver || ver.isArchived) return null;
      if (String(ver.docId) !== String(doc._id)) return null;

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
  const { db, data } = ctx;

  const role = ensureAllowedRole((data && data.role) || "");
  const lang = safeStr((data && data.lang) || "eng") || "eng";

  const published = await listPublishedDocsForRole(db, role);

  const pickedDocs = published.map(({ doc, ver }) => {
    ensureFilesByLangAllKeys(ver, getContentLangCodes());
    ensureTitleByLangAllKeys(ver);

    const picked = pickFileSmart(ver, lang);
    const file = picked.file || {};
    const langUsed = picked.langUsed;
    const title = pickTitleSmart(doc, ver, lang, langUsed);

    return {
      docId: String(doc._id),
      versionId: String(ver._id),
      versionName: safeStr(ver.versionName),
      defaultLang: safeStr(ver.defaultLang),
      langUsed: safeStr(langUsed),
      title,
      fileName: safeStr(file.fileName),
      fileHash: safeStr(file.fileHash),
      fileId: safeStr(file.fileId),
      localPath: "",
      localKey: ""
    };
  });

  const tempUrlMap = await getTempUrlMapByFileIds(pickedDocs.map((x) => x.fileId));

  const docs = pickedDocs.map((doc) => ({
    ...doc,
    ...getTempUrlInfo(tempUrlMap, doc.fileId)
  }));

  const bundleHash = computeBundleHash(published, lang);
  return { ok: true, role, lang, docs, bundleHash };
}

async function safetySubmit(ctx) {
  const { db, requesterOpenid, data } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);

  const signatureLocalPath = safeStr(payload.signatureLocalPath);
  const signatureFileId = safeStr(payload.signatureFileId);
  assert(signatureLocalPath || signatureFileId, "Missing signature");

  const signature = signatureFileId
    ? { type: "cloudFileID", value: signatureFileId }
    : { type: "localTempPath", value: signatureLocalPath };

  const bundleHash = safeStr(payload.bundleHash);
  const lang = safeStr(payload.lang || "eng") || "eng";
  const docs = Array.isArray(payload.docs) ? payload.docs : [];
  const hasDocs = docs.length > 0;

  if (hasDocs) {
    assert(bundleHash, "Missing bundleHash");
    docs.forEach((d) => {
      assert(safeStr(d.docId), "Bad docs item");
      assert(safeStr(d.versionId), "Bad docs item");
    });
  }

  const t = now();
  const record = {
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

  const r = await store.collection(COL_AGREEMENTS).add({ data: record });
  return { ok: true, id: r._id };
}

async function safetyGet(ctx) {
  const { db, requesterOpenid, data } = ctx;

  const role = ensureAllowedRole((data && data.role) || "");
  const id = safeStr((data && data.id) || "");
  assert(id, "Missing id");

  const doc = await safeGetOneById(db, COL_AGREEMENTS, id);
  if (!doc || String(doc.openid) !== String(requesterOpenid) || String(doc.role) !== role) {
    throw new Error("Safety agreement not found");
  }

  return { ok: true, safetyAgreement: doc };
}

/* =========================
 * ADMIN
 * ========================= */

async function adminSafetyLangOptionsGet(ctx) {
  const { db, requesterOpenid } = ctx;
  await assertSeniorPlus(db, requesterOpenid);
  return { ok: true, options: getContentLangOptions() };
}

async function adminSafetyDocsList(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const role = ensureAllowedRole((data && data.role) || "logistics");
  const includeArchived = !!(data && data.includeArchived);

  await ensurePublishFallback(db);

  const docsRes = await store.collection(COL_DOCS).get();
  let docs = (docsRes && docsRes.data) || [];
  docs = docs
    .filter((d) => (includeArchived ? true : !d.isArchived))
    .map((d, i) => ({
      _id: d._id,
      created_at: d.created_at || 0,
      updated_at: d.updated_at || 0,
      created_by: d.created_by || "",
      isArchived: !!d.isArchived,
      adminTitle: safeStr(d.adminTitle),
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

  const versionsRes = await store.collection(COL_VERSIONS).get();
  const versions = ((versionsRes && versionsRes.data) || []).filter((v) => (includeArchived ? true : !v.isArchived));

  const versionsByDoc = {};
  versions.forEach((v) => {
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
      versionName: safeStr(v.versionName),
      defaultLang: safeStr(v.defaultLang),
      titleByLang: v.titleByLang || {},
      filesByLang: v.filesByLang || {}
    });
  });

  Object.keys(versionsByDoc).forEach((k) => {
    versionsByDoc[k].sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));
  });

  const publish = (await getRolePublishList(db, role))
    .slice()
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  return { ok: true, role, docs, versionsByDoc, publish };
}

async function adminSafetyDocCreate(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const payload = data || {};
  const adminTitle = safeStr(payload.adminTitle);
  if (!adminTitle) throw new Error("Missing title");

  const docsRes = await store.collection(COL_DOCS).get();
  const docs = (docsRes && docsRes.data) || [];
  const existing = docs.map((d) => Number((d && d.order) || 0)).filter((n) => n > 0);
  const maxOrder = existing.length ? Math.max(...existing) : 0;

  const t = now();
  const record = {
    created_at: t,
    updated_at: t,
    created_by: requesterOpenid,
    isArchived: false,
    adminTitle,
    order: maxOrder + 10
  };

  const r = await store.collection(COL_DOCS).add({ data: record });
  return { ok: true, docId: r._id };
}

async function adminSafetyDocRenameTitle(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const docId = safeStr((data && data.docId) || "");
  const adminTitle = safeStr((data && data.adminTitle) || "");
  assert(docId, "Missing docId");
  assert(adminTitle, "Missing title");

  const doc = await findDoc(db, docId);
  if (doc.isArchived) throw new Error("Doc archived");

  await store.collection(COL_DOCS).doc(docId).update({
    data: { adminTitle, updated_at: now() }
  });

  return { ok: true };
}

async function adminSafetyDocSetArchived(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const docId = safeStr((data && data.docId) || "");
  const archived = !!(data && data.archived);
  assert(docId, "Missing docId");

  await findDoc(db, docId);

  await store.collection(COL_DOCS).doc(docId).update({
    data: {
      isArchived: archived,
      updated_at: now()
    }
  });

  if (archived) {
    for (const role of SYSTEM_ROLES) {
      const cur = await getRolePublishList(db, role);
      const next = cur.filter((p) => safeStr(p.docId) !== docId);
      await setRolePublishList(db, role, next);
    }
  }

  return { ok: true };
}

async function adminSafetyDocsReorder(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  ensureAllowedRole((data && data.role) || "");
  const orders = Array.isArray(data && data.orders) ? data.orders : [];

  const seen = new Set();
  const normalized = [];

  for (let i = 0; i < orders.length; i++) {
    const item = orders[i] || {};
    const docId = safeStr(item.docId);
    const order = Number(item.order || ((i + 1) * 10));

    if (!docId) throw new Error("Missing docId");
    if (seen.has(docId)) throw new Error("Duplicate docId");
    seen.add(docId);

    const doc = await findDoc(db, docId);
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
    await store.collection(COL_DOCS).doc(item.docId).update({
      data: {
        order: (i + 1) * 10,
        updated_at: now()
      }
    });
  }

  return { ok: true };
}

async function adminSafetyDocVersionCreate(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const payload = data || {};
  const docId = safeStr(payload.docId);
  const versionName = safeStr(payload.versionName);
  const defaultLangReq = safeStr(payload.defaultLang);

  assert(docId, "Missing docId");

  const doc = await findDoc(db, docId);
  if (doc.isArchived) throw new Error("Doc archived");

  const inFiles = normalizeFilesByLangInput(payload.filesByLang || {}, getContentLangCodes(), fnv1a32);
  const hasAny = Object.keys(inFiles).some((k) => filePresent(inFiles[k]));
  if (!hasAny) throw new Error("Missing pdf file");

  const inTitles = normalizeTitleByLangInput(payload.titleByLang || {});
  const uploadedLangs = Object.keys(inFiles).filter((k) => filePresent(inFiles[k]));

  for (const lang of uploadedLangs) {
    if (!safeStr(inFiles[lang].fileId)) throw new Error(`Missing cloud fileId for ${lang}`);
    if (!safeStr(inTitles[lang])) throw new Error(`Missing title for ${lang}`);
  }

  const t = now();
  const ver = {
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
    ver.titleByLang[k] = safeStr(inTitles[k]);
  });

  ver.defaultLang =
    pickDefaultLangForCreate(ver.filesByLang, defaultLangReq) ||
    pickFirstLangByLexicon(getExistingLangs(ver)) ||
    "eng";

  const r = await store.collection(COL_VERSIONS).add({ data: ver });
  return { ok: true, versionId: r._id };
}

async function adminSafetyDocVersionRename(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const versionId = safeStr((data && data.versionId) || "");
  const versionName = safeStr((data && data.versionName) || "");
  assert(versionId, "Missing versionId");
  assert(versionName, "Missing versionName");

  const ver = await findVersion(db, versionId);
  if (ver.isArchived) throw new Error("Version archived");

  await store.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      versionName,
      updated_at: now()
    }
  });

  return { ok: true };
}

async function adminSafetyDocVersionSetArchived(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const versionId = safeStr((data && data.versionId) || "");
  const archived = !!(data && data.archived);
  assert(versionId, "Missing versionId");

  await findVersion(db, versionId);

  await store.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      isArchived: archived,
      updated_at: now()
    }
  });

  if (archived) {
    for (const role of SYSTEM_ROLES) {
      const cur = await getRolePublishList(db, role);
      const next = cur.filter((p) => safeStr(p.versionId) !== versionId);
      await setRolePublishList(db, role, next);
    }
  }

  return { ok: true };
}

async function adminSafetyDocVersionSetTitleByLang(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const versionId = safeStr((data && data.versionId) || "");
  const inTitles = normalizeTitleByLangInput((data && data.titleByLang) || {});
  assert(versionId, "Missing versionId");
  if (!Object.keys(inTitles).length) throw new Error("Missing titleByLang");

  const ver = await findVersion(db, versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureTitleByLangAllKeys(ver);

  Object.keys(inTitles).forEach((k) => {
    ver.titleByLang[k] = safeStr(inTitles[k]);
  });

  await store.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      titleByLang: ver.titleByLang,
      updated_at: now()
    }
  });

  return { ok: true };
}

async function adminSafetyDocVersionUpsertLangFile(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const versionId = safeStr((data && data.versionId) || "");
  const lang = safeStr((data && data.lang) || "");
  const file = (data && data.file) || {};
  const title = safeStr((data && data.title) || "");

  const allowed = new Set(getContentLangCodes());
  if (!lang || !allowed.has(lang)) throw new Error("Unsupported lang");
  if (!versionId) throw new Error("Missing versionId");

  const ver = await findVersion(db, versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureFilesByLangAllKeys(ver, getContentLangCodes());
  ensureTitleByLangAllKeys(ver);

  const beforeCount = getExistingLangs(ver).length;
  const normalized = normalizeFileRef(file, fnv1a32);

  if (!safeStr(normalized.fileId)) throw new Error("Missing cloud fileId");

  ver.filesByLang[lang] = {
    ...ver.filesByLang[lang],
    ...normalized
  };

  if (title) ver.titleByLang[lang] = title;

  const afterCount = getExistingLangs(ver).length;
  if (!safeStr(ver.defaultLang) || (beforeCount === 0 && afterCount > 0)) {
    ver.defaultLang = lang;
  }

  await store.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      filesByLang: ver.filesByLang,
      titleByLang: ver.titleByLang,
      defaultLang: ver.defaultLang,
      updated_at: now()
    }
  });

  return { ok: true, defaultLang: safeStr(ver.defaultLang) };
}

async function adminSafetyDocVersionSetDefaultLang(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const versionId = safeStr((data && data.versionId) || "");
  const lang = safeStr((data && data.defaultLang) || "");
  assert(versionId, "Missing versionId");
  assert(lang, "Missing defaultLang");

  const ver = await findVersion(db, versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureFilesByLangAllKeys(ver, getContentLangCodes());
  if (!filePresent(ver.filesByLang[lang])) throw new Error("Default lang file not found");

  await store.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      defaultLang: lang,
      updated_at: now()
    }
  });

  return { ok: true };
}

async function adminSafetyDocVersionDeleteLangFile(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const versionId = safeStr((data && data.versionId) || "");
  const lang = safeStr((data && data.lang) || "");
  assert(versionId, "Missing versionId");
  assert(lang, "Missing lang");

  const ver = await findVersion(db, versionId);
  if (ver.isArchived) throw new Error("Version archived");

  ensureFilesByLangAllKeys(ver, getContentLangCodes());
  ensureTitleByLangAllKeys(ver);

  const exist = getExistingLangs(ver);
  if (exist.length <= 1) throw new Error("Only one language file. Archive the version instead.");
  if (!filePresent(ver.filesByLang[lang])) throw new Error("Lang file not found");

  ver.filesByLang[lang] = makeEmptyFileRef();
  ver.titleByLang[lang] = "";

  const remain = getExistingLangs(ver);
  const def = safeStr(ver.defaultLang);
  if (!def || def === lang || !filePresent(ver.filesByLang[def])) {
    ver.defaultLang = pickFirstLangByLexicon(remain) || "";
  }

  await store.collection(COL_VERSIONS).doc(versionId).update({
    data: {
      filesByLang: ver.filesByLang,
      titleByLang: ver.titleByLang,
      defaultLang: ver.defaultLang,
      updated_at: now()
    }
  });

  return { ok: true, defaultLang: safeStr(ver.defaultLang) };
}

async function adminSafetyDocsPublishSet(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await assertSeniorPlus(db, requesterOpenid);

  const role = ensureAllowedRole((data && data.role) || "");
  const publish = Array.isArray(data && data.publish) ? data.publish : [];

  const normalized = [];
  for (let i = 0; i < publish.length; i++) {
    const p = publish[i] || {};
    const docId = safeStr(p.docId);
    const versionId = safeStr(p.versionId);
    const order = Number(p.order || ((i + 1) * 10));

    if (!docId || !versionId) throw new Error("Bad publish item");

    const doc = await findDoc(db, docId);
    if (doc.isArchived) throw new Error("Doc archived");

    const ver = await findVersion(db, versionId);
    if (ver.isArchived) throw new Error("Version archived");
    if (String(ver.docId) !== String(docId)) throw new Error("Version-doc mismatch");

    ensureFilesByLangAllKeys(ver, getContentLangCodes());
    if (!getExistingLangs(ver).length) throw new Error("Missing pdf file");

    normalized.push({ docId, versionId, order });
  }

  const dedup = [];
  const seen = new Set();
  normalized.forEach((p) => {
    if (seen.has(p.docId)) return;
    seen.add(p.docId);
    dedup.push(p);
  });

  await setRolePublishList(db, role, dedup);

  return { ok: true };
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