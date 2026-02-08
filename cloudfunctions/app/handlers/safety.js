// cloudfunctions/app/handlers/safety.js
const { db, now } = require("../bootstrap");
const { requireRole, requireAdmin } = require("../validators");
const { assert } = require("../utils");
const { safeGetOneById, findMe } = require("../db");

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

function ensureAllowedRole(role) {
  const r = String(role || "").trim();
  requireRole(r);
  return r;
}

function isSeniorPlus(role) {
  // ⚠️ 這裡請依你 real 的 admin role 常數做對齊
  // fake 是 SUPER_ADMIN / SENIOR_ADMIN
  return role === "SUPER_ADMIN" || role === "SENIOR_ADMIN";
}

async function assertSeniorPlus(openid) {
  const me = requireAdmin(await findMe(openid));
  const r = String((me && me.role) || "");
  if (!isSeniorPlus(r)) throw new Error("Permission denied");
  return me;
}

/* =========================
 * Collections
 * ========================= */

const COL_VERSIONS = "safety_rule_versions"; // ✅ NEW
const COL_ACTIVE = "safety_rule_active";     // ✅ NEW
const COL_AGREEMENTS = "safety_agreements";  // existing

async function getActiveVersionId(role) {
  const doc = await safeGetOneById(COL_ACTIVE, role);
  return doc ? String(doc.activeVersionId || "") : "";
}

async function setActiveVersionId(role, id) {
  const t = now();
  const rid = String(role || "").trim();
  const vid = String(id || "").trim();
  assert(rid, "Missing role");
  assert(vid, "Missing id");

  // ✅ 最穩：直接覆蓋寫入到 doc(role)
  // ✅ 注意：data 內不能包含 _id
  await db.collection(COL_ACTIVE).doc(rid).set({
    data: {
      role: rid,                 // 可留可不留，但留著方便 debug
      activeVersionId: vid,
      updated_at: t
    }
  });
}

async function getVersionById(id) {
  const vid = String(id || "").trim();
  assert(vid, "Missing id");
  const doc = await safeGetOneById(COL_VERSIONS, vid);
  if (!doc) throw new Error("Version not found");
  return doc;
}

function toContentByLangFromPayload(payload) {
  const eng = String(payload.contentEng || "");
  const chs = String(payload.contentChs || "");
  const cht = String(payload.contentCht || "");
  return { eng, chs, cht };
}

/* =========================
 * USER
 * ========================= */

async function safetyGetContent({ data }) {
  const role = ensureAllowedRole((data && data.role) || "");
  const lang = String((data && data.lang) || "eng").trim() || "eng";

  const activeId = await getActiveVersionId(role);
  if (!activeId) {
    return {
      ok: true,
      safetyRuleVersionId: "",
      safetyRuleHash: "",
      rulesFormat: "md",
      rulesContent: "",
      title: ""
    };
  }

  const v = await getVersionById(activeId);
  if (String(v.role) !== String(role) || v.isArchived) {
    // active 指到不合法的狀態：當作沒有
    return {
      ok: true,
      safetyRuleVersionId: "",
      safetyRuleHash: "",
      rulesFormat: "md",
      rulesContent: "",
      title: ""
    };
  }

  const content = String((v.contentByLang && v.contentByLang[lang]) || "");
  const hash =
    (v.safetyRuleHashByLang && v.safetyRuleHashByLang[lang]) ? String(v.safetyRuleHashByLang[lang]) : fnv1a32(content);

  return {
    ok: true,
    safetyRuleVersionId: String(v._id),
    safetyRuleHash: hash,
    rulesFormat: String(v.rulesFormat || "md"),
    rulesContent: content,
    title: String(v.title || "")
  };
}

async function safetySubmit({ openid, data }) {
  const payload = data || {};
  const role = ensureAllowedRole(payload.role);

  const signatureLocalPath = String(payload.signatureLocalPath || "").trim();
  const signatureFileId = String(payload.signatureFileId || "").trim();
  assert(signatureLocalPath || signatureFileId, "Missing signature");

  const signature = signatureFileId
    ? { type: "cloudFileID", value: signatureFileId }
    : { type: "localTempPath", value: signatureLocalPath };

  const safetyRuleVersionId = String(payload.safetyRuleVersionId || "").trim();
  const safetyRuleHash = String(payload.safetyRuleHash || "").trim();
  const rulesFormat = String(payload.rulesFormat || "md").trim() || "md";
  const rulesContent = String(payload.rulesContent || "");
  const title = String(payload.title || "");

  assert(safetyRuleVersionId && safetyRuleHash, "Missing safetyRuleVersionId or safetyRuleHash");

  // verify version exists & role matches
  const v = await getVersionById(safetyRuleVersionId);
  if (String(v.role) !== String(role)) throw new Error("Safety rule role mismatch");

  const record = {
    created_at: now(),
    updated_at: now(),
    openid,
    role,
    agree: true,

    safetyRuleVersionId,
    safetyRuleHash,
    rulesFormat,

    // snapshot
    rulesContent,
    title,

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

  let resolvedRule = null;
  if (doc.safetyRuleVersionId) {
    try {
      resolvedRule = await getVersionById(doc.safetyRuleVersionId);
    } catch (e) {
      resolvedRule = null;
    }
  }

  return { ok: true, safetyAgreement: doc, safetyRuleVersion: resolvedRule };
}

/* =========================
 * ADMIN
 * ========================= */

async function adminSafetyRulesList({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "logistics");
  const includeArchived = !!(data && data.includeArchived);

  const activeId = await getActiveVersionId(role);

  const q = db.collection(COL_VERSIONS).where({ role });
  const res = await q.get();

  let list = (res && res.data) ? res.data : [];
  list = list
    .filter((x) => (includeArchived ? true : !x.isArchived))
    .sort((a, b) => (Number(b.created_at || 0) - Number(a.created_at || 0)))
    .map((v) => ({
      _id: v._id,
      role: v.role,
      title: v.title || "",
      created_at: v.created_at || 0,
      created_by: v.created_by || "",
      updated_at: v.updated_at || 0,
      isActive: String(v._id) === String(activeId),
      isArchived: !!v.isArchived,
      rulesFormat: v.rulesFormat || "md",
      safetyRuleHashByLang: v.safetyRuleHashByLang || {},
      sourceRole: v.sourceRole || "",
      sourceVersionId: v.sourceVersionId || ""
    }));

  return { ok: true, role, activeVersionId: activeId, versions: list };
}

async function adminSafetyRulesCreate({ openid, data }) {
  await assertSeniorPlus(openid);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const title = String(payload.title || "").trim() || `v${new Date(now()).toISOString()}`;
  const rulesFormat = String(payload.rulesFormat || "md").trim() || "md";

  const contentByLang = toContentByLangFromPayload(payload);
  const eng = String(contentByLang.eng || "");
  const chs = String(contentByLang.chs || "");
  const cht = String(contentByLang.cht || "");
  if (!eng.trim() && !chs.trim() && !cht.trim()) throw new Error("Missing content");

  const t = now();
  const record = {
    created_at: t,
    updated_at: t,
    created_by: openid,
    role,
    title,
    rulesFormat,
    isArchived: false,
    contentByLang,
    safetyRuleHashByLang: {
      eng: fnv1a32(eng),
      chs: fnv1a32(chs),
      cht: fnv1a32(cht)
    },

    // import fields (empty for created)
    sourceRole: "",
    sourceVersionId: ""
  };

  const r = await db.collection(COL_VERSIONS).add({ data: record });
  return { ok: true, id: r._id };
}

async function adminSafetyRulesPublish({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  assert(id, "Missing id");

  const v = await getVersionById(id);
  if (String(v.role) !== String(role)) throw new Error("Role mismatch");
  if (v.isArchived) throw new Error("Cannot publish archived version");

  await setActiveVersionId(role, id);
  return { ok: true, role, activeVersionId: id };
}

async function adminSafetyRulesGet({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  assert(id, "Missing id");

  const v = await getVersionById(id);
  if (String(v.role) !== String(role)) throw new Error("Role mismatch");

  return {
    ok: true,
    version: {
      _id: v._id,
      role: v.role,
      title: v.title || "",
      created_at: v.created_at || 0,
      updated_at: v.updated_at || 0,
      created_by: v.created_by || "",
      rulesFormat: v.rulesFormat || "md",
      isArchived: !!v.isArchived,
      contentByLang: v.contentByLang || {},
      safetyRuleHashByLang: v.safetyRuleHashByLang || {},
      sourceRole: v.sourceRole || "",
      sourceVersionId: v.sourceVersionId || ""
    }
  };
}

async function adminSafetyRulesRenameTitle({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  const title = String((data && data.title) || "").trim();
  assert(id, "Missing id");
  assert(title, "Missing title");

  const v = await getVersionById(id);
  if (String(v.role) !== String(role)) throw new Error("Role mismatch");

  await db.collection(COL_VERSIONS).doc(id).update({
    data: { title, updated_at: now() }
  });

  return { ok: true };
}

async function adminSafetyRulesSetArchived({ openid, data }) {
  await assertSeniorPlus(openid);

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  const archived = !!(data && data.archived);
  assert(id, "Missing id");

  const activeId = await getActiveVersionId(role);
  if (archived && String(activeId) === String(id)) throw new Error("Cannot archive active version");

  const v = await getVersionById(id);
  if (String(v.role) !== String(role)) throw new Error("Role mismatch");

  await db.collection(COL_VERSIONS).doc(id).update({
    data: { isArchived: archived, updated_at: now() }
  });

  return { ok: true };
}

/**
 * ✅ Import from another role (real)
 * 注意：real DB collection 的 _id 必須唯一，所以「跨 role 同一 _id」做不到。
 * 我們用 sourceRole+sourceVersionId 來判斷是否已導入過，避免重複。
 */
async function adminSafetyRulesImportFromRole({ openid, data }) {
  await assertSeniorPlus(openid);

  const fromRole = ensureAllowedRole((data && data.fromRole) || "");
  const toRole = ensureAllowedRole((data && data.toRole) || "");
  const id = String((data && data.id) || "").trim();
  assert(fromRole && toRole && id, "Missing params");
  if (fromRole === toRole) throw new Error("fromRole equals toRole");

  const src = await getVersionById(id);
  if (String(src.role) !== String(fromRole)) throw new Error("Role mismatch");

  // check already imported into toRole
  const res = await db.collection(COL_VERSIONS).where({
    role: toRole,
    sourceRole: fromRole,
    sourceVersionId: id
  }).get();

  const existed = (res && res.data && res.data.length > 0);
  if (existed) return { ok: true, skipped: true, reason: "already_exists", id };

  const t = now();
  const record = {
    created_at: t,
    updated_at: t,
    created_by: openid,
    role: toRole,
    title: String(src.title || ""),
    rulesFormat: String(src.rulesFormat || "md"),
    isArchived: false,
    contentByLang: src.contentByLang || {},
    safetyRuleHashByLang: src.safetyRuleHashByLang || {},

    sourceRole: fromRole,
    sourceVersionId: id
  };

  const r = await db.collection(COL_VERSIONS).add({ data: record });
  return { ok: true, imported: true, id: r._id };
}

module.exports = {
  // user
  safetyGetContent,
  safetySubmit,
  safetyGet,

  // admin
  adminSafetyRulesList,
  adminSafetyRulesCreate,
  adminSafetyRulesPublish,
  adminSafetyRulesGet,
  adminSafetyRulesRenameTitle,
  adminSafetyRulesSetArchived,
  adminSafetyRulesImportFromRole
};
