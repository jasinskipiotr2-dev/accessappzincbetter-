// miniprogram/cloud/fake/handlers/safety.js
import { DB_CAP, ROLE } from "../constants";
import { ensureAllowedRole, now, requireAdmin } from "../utils";
import { genId } from "../db";

/**
 * FNV-1a 32bit hash (non-crypto)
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

function isSeniorPlus(adminRole) {
  return adminRole === ROLE.SUPER || adminRole === ROLE.SENIOR;
}

function assertSeniorPlus(me) {
  const r = String((me && me.role) || "");
  if (!isSeniorPlus(r)) throw new Error("Permission denied");
}

/**
 * DB shape:
 * db.safetyDocs:
 *  [{ _id, created_at, updated_at, created_by, isArchived,
 *     titleByLang:{eng,chs,cht}, adminSubtitle }]
 *
 * db.safetyDocVersions:
 *  [{ _id, docId, created_at, updated_at, created_by, isArchived,
 *     versionName, // ✅ NEW
 *     filesByLang:{ eng:{localPath,fileName,fileHash,fileId}, ... } }]
 *
 * db.safetyDocPublishByRole:
 *  { logistics:[{docId,versionId,order}], supplier:[...], visitor:[...] }
 */

function ensureDbShape(db) {
  db.safety_agreements = db.safety_agreements || [];

  db.safetyDocs = db.safetyDocs || [];
  db.safetyDocVersions = db.safetyDocVersions || [];
  db.safetyDocPublishByRole = db.safetyDocPublishByRole || {
    logistics: [],
    supplier: [],
    visitor: []
  };
  return db;
}

function getRolePublishList(db, role) {
  ensureDbShape(db);
  const r = String(role || "");
  if (!db.safetyDocPublishByRole[r]) db.safetyDocPublishByRole[r] = [];
  return db.safetyDocPublishByRole[r];
}

function findDoc(db, docId) {
  ensureDbShape(db);
  const id = String(docId || "").trim();
  if (!id) throw new Error("Missing docId");
  const d = (db.safetyDocs || []).find((x) => x && x._id === id);
  if (!d) throw new Error("Doc not found");
  return d;
}

function findVersion(db, versionId) {
  ensureDbShape(db);
  const id = String(versionId || "").trim();
  if (!id) throw new Error("Missing versionId");
  const v = (db.safetyDocVersions || []).find((x) => x && x._id === id);
  if (!v) throw new Error("Version not found");
  return v;
}

function listPublishedDocsForRole(db, role) {
  ensureDbShape(db);
  const list = getRolePublishList(db, role)
    .slice()
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  return list
    .map((p) => {
      const doc = (db.safetyDocs || []).find((d) => d && d._id === p.docId && !d.isArchived);
      if (!doc) return null;
      const ver = (db.safetyDocVersions || []).find(
        (v) => v && v._id === p.versionId && v.docId === p.docId && !v.isArchived
      );
      if (!ver) return null;
      return { publish: p, doc, ver };
    })
    .filter(Boolean);
}

/* =========================
 * Helper: pick file by lang with fallback to eng
 * ========================= */

/**
 * Try to pick file for requested lang; if missing, fallback to eng.
 * Returns { file: {...}, langUsed: "eng"/requested }
 *
 * file presence is determined by any of (fileId, localKey, localPath) being non-empty.
 */
function pickFileByLangWithFallback(ver, lang) {
  const files = (ver && ver.filesByLang) || {};
  const want = String(lang || "eng").trim() || "eng";

  const fWant = files[want] || {};
  const hasWant =
    !!(String(fWant.fileId || "").trim() || String(fWant.localKey || "").trim() || String(fWant.localPath || "").trim());

  if (hasWant) return { file: fWant, langUsed: want };

  const fEng = files.eng || {};
  const hasEng =
    !!(String(fEng.fileId || "").trim() || String(fEng.localKey || "").trim() || String(fEng.localPath || "").trim());

  if (hasEng) return { file: fEng, langUsed: "eng" };

  // fallback to original requested (even if empty)
  return { file: fWant, langUsed: want };
}

function computeBundleHash(published, lang) {
  const parts = [];
  (published || []).forEach(({ doc, ver }) => {
    const picked = pickFileByLangWithFallback(ver, lang);
    const f = picked.file || {};
    const h = String(f.fileHash || "");
    parts.push(`${doc._id}:${ver._id}:${h}`);
  });
  return fnv1a32(parts.join("|"));
}

/* =========================
 * Seed PDFs on first use
 * ========================= */

function hasWx() {
  try {
    return typeof wx !== "undefined" && !!wx.getFileSystemManager;
  } catch (_) {
    return false;
  }
}

function escapePdfText(s) {
  return String(s || "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/**
 * Minimal 1-page PDF (ASCII safe). We'll seed English lines.
 */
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
  const contentStream = ops.join("\n") + "\n";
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
  if (!hasWx()) return { ok: false, reason: "no_wx" };

  const fs = wx.getFileSystemManager();
  const dir = `${wx.env.USER_DATA_PATH}/seed_safety_pdfs`;
  try {
    fs.mkdirSync(dir, true);
  } catch (_) {}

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
  const p3 = makeIfMissing("nda", ["NDA / Confidentiality", "No photos without permission."]);

  return { ok: true, paths: { intro: p1, safety: p2, nda: p3 } };
}

function seedIfEmpty(db) {
  ensureDbShape(db);
  if ((db.safetyDocs || []).length > 0) return;

  const t = now();
  const wrote = ensureSeedPdfFilesWritten();
  const paths = (wrote && wrote.paths) || { intro: "", safety: "", nda: "" };

  const docIntro = {
    _id: genId("sd"),
    created_at: t,
    updated_at: t,
    created_by: "seed",
    isArchived: false,
    titleByLang: { eng: "入廠須知", chs: "", cht: "" },
    adminSubtitle: "Seed v1"
  };
  const docSafety = {
    _id: genId("sd"),
    created_at: t,
    updated_at: t,
    created_by: "seed",
    isArchived: false,
    titleByLang: { eng: "安全規則", chs: "", cht: "" },
    adminSubtitle: "Seed v1"
  };
  const docNda = {
    _id: genId("sd"),
    created_at: t,
    updated_at: t,
    created_by: "seed",
    isArchived: false,
    titleByLang: { eng: "保密協議", chs: "", cht: "" },
    adminSubtitle: "Seed v1"
  };

  db.safetyDocs.push(docIntro, docSafety, docNda);

  const mkVer = (docId, localPath, fileNameHint) => {
    const fh = localPath ? fnv1a32(localPath + "|" + String(fileNameHint || "")) : fnv1a32("missing");
    return {
      _id: genId("sdv"),
      docId,
      created_at: t,
      updated_at: t,
      created_by: "seed",
      isArchived: false,
      versionName: "v1", // ✅ NEW
      filesByLang: {
        eng: {
          fileId: "",
          localPath: String(localPath || ""),
          fileName: String(fileNameHint || "seed.pdf"),
          fileHash: fh
        },
        chs: { fileId: "", localPath: "", fileName: "", fileHash: "" },
        cht: { fileId: "", localPath: "", fileName: "", fileHash: "" }
      }
    };
  };

  const verIntro = mkVer(docIntro._id, paths.intro, "intro.pdf");
  const verSafety = mkVer(docSafety._id, paths.safety, "safety.pdf");
  const verNda = mkVer(docNda._id, paths.nda, "nda.pdf");

  db.safetyDocVersions.push(verIntro, verSafety, verNda);

  db.safetyDocPublishByRole.logistics = [
    { docId: docIntro._id, versionId: verIntro._id, order: 10 },
    { docId: docSafety._id, versionId: verSafety._id, order: 20 },
    { docId: docNda._id, versionId: verNda._id, order: 30 }
  ];
  db.safetyDocPublishByRole.supplier = [
    { docId: docIntro._id, versionId: verIntro._id, order: 10 },
    { docId: docSafety._id, versionId: verSafety._id, order: 20 },
    { docId: docNda._id, versionId: verNda._id, order: 30 }
  ];
  db.safetyDocPublishByRole.visitor = [{ docId: docNda._id, versionId: verNda._id, order: 10 }];
}

/* ========================= USER ========================= */

export async function safetyGetContent(ctx) {
  const { db, data, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const lang = String((data && data.lang) || "eng").trim() || "eng";

  ensureSeedPdfFilesWritten();

  const published = listPublishedDocsForRole(db, role);
  const docs = published.map(({ doc, ver }) => {
    const picked = pickFileByLangWithFallback(ver, lang);
    const file = picked.file || {};
    return {
      docId: doc._id,
      versionId: ver._id,
      versionName: String(ver.versionName || ""), // ✅ NEW (not used on user page now)

      title: String((doc.titleByLang && doc.titleByLang[lang]) || (doc.titleByLang && doc.titleByLang.eng) || ""),
      fileName: String(file.fileName || ""),
      fileHash: String(file.fileHash || ""),

      fileId: String(file.fileId || ""),
      localPath: String(file.localPath || ""),
      localKey: String(file.localKey || "")
    };
  });

  const bundleHash = computeBundleHash(published, lang);

  setDb(db);
  return { ok: true, role, lang, docs, bundleHash };
}

export async function safetySubmit(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);

  const signatureLocalPath = String(payload.signatureLocalPath || "").trim();
  const signatureFileId = String(payload.signatureFileId || "").trim();
  if (!signatureLocalPath && !signatureFileId) throw new Error("Missing signature");

  const signature = signatureFileId
    ? { type: "cloudFileID", value: signatureFileId }
    : { type: "localTempPath", value: signatureLocalPath };

  const bundleHash = String(payload.bundleHash || "").trim();
  const docsSnapshot = Array.isArray(payload.docsSnapshot) ? payload.docsSnapshot : [];

  if (!bundleHash) throw new Error("Missing bundleHash");
  if (!docsSnapshot.length) throw new Error("Missing docsSnapshot");

  docsSnapshot.forEach((x) => {
    const docId = String(x.docId || "").trim();
    const versionId = String(x.versionId || "").trim();
    if (!docId || !versionId) throw new Error("Bad docsSnapshot");

    const doc = findDoc(db, docId);
    if (doc.isArchived) throw new Error("Doc archived");

    const ver = findVersion(db, versionId);
    if (ver.isArchived) throw new Error("Version archived");
    if (ver.docId !== docId) throw new Error("Version-doc mismatch");
  });

  const record = {
    _id: genId("sa"),
    created_at: now(),
    updated_at: now(),
    openid: requesterOpenid,
    role,
    agree: true,
    bundleHash,
    docsSnapshot,
    signature
  };

  db.safety_agreements.unshift(record);
  db.safety_agreements = db.safety_agreements.slice(0, DB_CAP.safety_agreements);

  setDb(db);
  return { ok: true, id: record._id };
}

export async function safetyGet(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  if (!id) throw new Error("Missing id");

  const record = (db.safety_agreements || []).find(
    (x) => x && x._id === id && x.openid === requesterOpenid && x.role === role
  );
  if (!record) throw new Error("Safety agreement not found");

  setDb(db);
  return { ok: true, safetyAgreement: record };
}

/* ========================= ADMIN ========================= */

export async function adminSafetyDocsList(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);
  ensureSeedPdfFilesWritten();

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const role = ensureAllowedRole((data && data.role) || "logistics");
  const includeArchived = !!(data && data.includeArchived);

  const docs = (db.safetyDocs || [])
    .filter((d) => (includeArchived ? true : !d.isArchived))
    .sort((a, b) => (b.created_at || 0) - (a.created_at || 0))
    .map((d) => ({
      _id: d._id,
      created_at: d.created_at || 0,
      updated_at: d.updated_at || 0,
      created_by: d.created_by || "",
      isArchived: !!d.isArchived,
      titleByLang: d.titleByLang || {},
      adminSubtitle: d.adminSubtitle || ""
    }));

  const versionsByDoc = {};
  (db.safetyDocVersions || [])
    .filter((v) => (includeArchived ? true : !v.isArchived))
    .forEach((v) => {
      if (!versionsByDoc[v.docId]) versionsByDoc[v.docId] = [];
      versionsByDoc[v.docId].push({
        _id: v._id,
        docId: v.docId,
        created_at: v.created_at || 0,
        created_by: v.created_by || "",
        updated_at: v.updated_at || 0,
        isArchived: !!v.isArchived,
        versionName: String(v.versionName || ""), // ✅ NEW
        filesByLang: v.filesByLang || {}
      });
    });

  Object.keys(versionsByDoc).forEach((k) => {
    versionsByDoc[k].sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  });

  const publish = getRolePublishList(db, role).slice().sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  setDb(db);
  return { ok: true, role, docs, versionsByDoc, publish };
}

export async function adminSafetyDocCreate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const payload = data || {};
  const titleByLang = payload.titleByLang || {};
  const adminSubtitle = String(payload.adminSubtitle || "").trim();

  const t = now();
  const doc = {
    _id: genId("sd"),
    created_at: t,
    updated_at: t,
    created_by: requesterOpenid,
    isArchived: false,
    titleByLang: {
      eng: String(titleByLang.eng || "").trim(),
      chs: "",
      cht: ""
    },
    adminSubtitle
  };

  if (!doc.titleByLang.eng) throw new Error("Missing title");

  db.safetyDocs.unshift(doc);
  setDb(db);
  return { ok: true, docId: doc._id };
}

export async function adminSafetyDocRenameTitle(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const docId = String((data && data.docId) || "").trim();
  const titleByLang = (data && data.titleByLang) || {};
  const doc = findDoc(db, docId);

  doc.titleByLang = {
    eng: String(titleByLang.eng || doc.titleByLang.eng || "").trim(),
    chs: "",
    cht: ""
  };
  if (!doc.titleByLang.eng) throw new Error("Missing title");
  doc.updated_at = now();

  setDb(db);
  return { ok: true };
}

export async function adminSafetyDocSetSubtitle(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const docId = String((data && data.docId) || "").trim();
  const subtitle = String((data && data.adminSubtitle) || "").trim();

  const doc = findDoc(db, docId);
  doc.adminSubtitle = subtitle;
  doc.updated_at = now();

  setDb(db);
  return { ok: true };
}

export async function adminSafetyDocSetArchived(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const docId = String((data && data.docId) || "").trim();
  const archived = !!(data && data.archived);

  const doc = findDoc(db, docId);
  doc.isArchived = archived;
  doc.updated_at = now();

  if (archived) {
    ["logistics", "supplier", "visitor"].forEach((r) => {
      const cur = getRolePublishList(db, r);
      db.safetyDocPublishByRole[r] = cur.filter((p) => p.docId !== docId);
    });
  }

  setDb(db);
  return { ok: true };
}

export async function adminSafetyDocVersionCreate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const payload = data || {};
  const docId = String(payload.docId || "").trim();
  const filesByLang = payload.filesByLang || {};
  const versionName = String(payload.versionName || "").trim(); // ✅ NEW

  const doc = findDoc(db, docId);
  if (doc.isArchived) throw new Error("Doc archived");

  const hasAny = ["eng", "chs", "cht"].some((k) => {
    const f = filesByLang && filesByLang[k];
    return f && (String(f.fileId || "").trim() || String(f.localPath || "").trim());
  });
  if (!hasAny) throw new Error("Missing pdf file");

  const t = now();
  const ver = {
    _id: genId("sdv"),
    docId,
    created_at: t,
    updated_at: t,
    created_by: requesterOpenid,
    isArchived: false,
    versionName, // ✅ NEW
    filesByLang: {
      eng: {
        fileId: String((filesByLang.eng && filesByLang.eng.fileId) || "").trim(),
        localPath: String((filesByLang.eng && filesByLang.eng.localPath) || "").trim(),
        fileName: String((filesByLang.eng && filesByLang.eng.fileName) || "").trim(),
        fileHash: String((filesByLang.eng && filesByLang.eng.fileHash) || "").trim()
      },
      chs: { fileId: "", localPath: "", fileName: "", fileHash: "" },
      cht: { fileId: "", localPath: "", fileName: "", fileHash: "" }
    }
  };

  db.safetyDocVersions.unshift(ver);

  const cap = Math.max(DB_CAP.safety_rule_versions || 200, 200);
  if (db.safetyDocVersions.length > cap) db.safetyDocVersions = db.safetyDocVersions.slice(0, cap);

  setDb(db);
  return { ok: true, versionId: ver._id };
}

export async function adminSafetyDocVersionRename(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const versionId = String((data && data.versionId) || "").trim();
  const name = String((data && data.versionName) || "").trim();

  const ver = findVersion(db, versionId);
  ver.versionName = name;
  ver.updated_at = now();

  setDb(db);
  return { ok: true };
}

export async function adminSafetyDocVersionSetArchived(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const versionId = String((data && data.versionId) || "").trim();
  const archived = !!(data && data.archived);

  const ver = findVersion(db, versionId);
  ver.isArchived = archived;
  ver.updated_at = now();

  if (archived) {
    ["logistics", "supplier", "visitor"].forEach((r) => {
      const cur = getRolePublishList(db, r);
      db.safetyDocPublishByRole[r] = cur.filter((p) => p.versionId !== versionId);
    });
  }

  setDb(db);
  return { ok: true };
}

export async function adminSafetyDocsPublishSet(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const role = ensureAllowedRole((data && data.role) || "");
  const publish = Array.isArray(data && data.publish) ? data.publish : [];

  const normalized = publish.map((p, idx) => {
    const docId = String(p.docId || "").trim();
    const versionId = String(p.versionId || "").trim();
    const order = Number(p.order || (idx + 1) * 10);

    if (!docId || !versionId) throw new Error("Bad publish item");

    const doc = findDoc(db, docId);
    if (doc.isArchived) throw new Error("Doc archived");

    const ver = findVersion(db, versionId);
    if (ver.isArchived) throw new Error("Version archived");
    if (ver.docId !== docId) throw new Error("Version-doc mismatch");

    return { docId, versionId, order };
  });

  const seen = new Set();
  const dedup = [];
  normalized.forEach((p) => {
    if (seen.has(p.docId)) return;
    seen.add(p.docId);
    dedup.push(p);
  });

  db.safetyDocPublishByRole[role] = dedup;
  setDb(db);
  return { ok: true };
}