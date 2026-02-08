// miniprogram/cloud/fake/handlers/safety.js
import { DB_CAP, ROLE } from "../constants";
import { ensureAllowedRole, now, requireAdmin } from "../utils";
import { genId } from "../db";

/**
 * FNV-1a 32bit hash (non-crypto)
 * Good enough to detect changes & version identity in fake.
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

/* =========================
 * DB Shape / Migration
 * ========================= */

function ensureDbShape(db) {
  // ✅ NEW: per-role versions to allow same _id across roles
  db.safetyRuleVersionsByRole = db.safetyRuleVersionsByRole || {
    logistics: [],
    supplier: [],
    visitor: []
  };

  // active pointer by role
  db.safetyRuleActiveByRole = db.safetyRuleActiveByRole || {}; // { logistics: "sr_xxx", ... }

  // legacy field (older fake) - keep if exists; we'll migrate once
  db.safetyRuleVersions = db.safetyRuleVersions || [];

  // agreements
  db.safety_agreements = db.safety_agreements || [];

  return db;
}

function getRoleVersions(db, role) {
  ensureDbShape(db);
  const r = String(role || "");
  if (!db.safetyRuleVersionsByRole[r]) db.safetyRuleVersionsByRole[r] = [];
  return db.safetyRuleVersionsByRole[r];
}

function migrateLegacyVersionsIfNeeded(db) {
  ensureDbShape(db);

  const legacy = Array.isArray(db.safetyRuleVersions) ? db.safetyRuleVersions : [];
  const hasLegacy = legacy.length > 0;

  // only migrate when byRole is empty-ish
  const byRole = db.safetyRuleVersionsByRole || {};
  const byRoleCount =
    (byRole.logistics || []).length + (byRole.supplier || []).length + (byRole.visitor || []).length;

  if (!hasLegacy || byRoleCount > 0) return;

  legacy.forEach((v) => {
    if (!v || !v.role) return;
    const role = String(v.role);
    if (!byRole[role]) byRole[role] = [];
    byRole[role].push(v);
  });

  // clear legacy to avoid double counting
  db.safetyRuleVersions = [];
}

function seedIfEmpty(db) {
  ensureDbShape(db);
  migrateLegacyVersionsIfNeeded(db);

  const roles = ["logistics", "supplier", "visitor"];

  const hasAny =
    getRoleVersions(db, "logistics").length > 0 ||
    getRoleVersions(db, "supplier").length > 0 ||
    getRoleVersions(db, "visitor").length > 0;

  if (hasAny) {
    // ensure active exists
    roles.forEach((role) => {
      if (!db.safetyRuleActiveByRole[role]) {
        const first = getRoleVersions(db, role).find((v) => v && !v.isArchived);
        if (first) db.safetyRuleActiveByRole[role] = first._id;
      }
    });
    return;
  }

  const t = now();

  const seed = {
    logistics: {
      eng: `# Safety Rules (Logistics)
1. Follow all site instructions and staff guidance.
2. Wear required PPE in restricted areas.
3. Keep pathways clear and park only in designated zones.
4. Report hazards immediately.
5. No unauthorized operation of equipment.`,
      chs: `# 安全事项（物流）
1. 请遵守现场管理规定并听从工作人员指引。
2. 进入指定区域需佩戴必要的防护用品。
3. 保持通道畅通，并在指定区域停车。
4. 发现隐患请立即上报。
5. 未经许可不得操作任何设备或机械。`,
      cht: `# 安全事項（物流）
1. 請遵守現場管理規定並聽從工作人員指引。
2. 進入指定區域需配戴必要的防護用品。
3. 保持通道暢通，並在指定區域停車。
4. 發現隱患請立即通報。
5. 未經許可不得操作任何設備或機械。`
    },
    supplier: {
      eng: `# Safety Rules (Supplier)
1. Check in at the reception before entering work areas.
2. Stay within designated routes and zones.
3. Wear PPE when required.
4. Do not enter restricted areas without escort.`,
      chs: `# 安全事项（供应商）
1. 进入作业区前请先报到登记。
2. 请在指定路线与区域内活动。
3. 需佩戴防护用品时请务必佩戴。
4. 未经许可不得进入限制区域。`,
      cht: `# 安全事項（供應商）
1. 進入作業區前請先報到登記。
2. 請在指定路線與區域內活動。
3. 需配戴防護用品時請務必配戴。
4. 未經許可不得進入限制區域。`
    },
    visitor: {
      eng: `# Safety Rules (Visitor)
1. Register at the front desk.
2. Stay with your host and do not enter restricted areas.
3. Follow safety signs and staff instructions.`,
      chs: `# 安全事项（访客）
1. 请先至前台登记。
2. 请跟随接待人员，不得进入限制区域。
3. 请遵守安全标识与工作人员指引。`,
      cht: `# 安全事項（訪客）
1. 請先至前台登記。
2. 請跟隨接待人員，不得進入限制區域。
3. 請遵守安全標示與工作人員指引。`
    }
  };

  roles.forEach((role) => {
    const contentEng = seed[role].eng;
    const contentChs = seed[role].chs;
    const contentCht = seed[role].cht;

    const record = {
      _id: genId("sr"),
      created_at: t,
      updated_at: t,
      created_by: "seed",
      role,
      title: `Seed v1 (${role})`,
      rulesFormat: "md",

      isArchived: false,

      contentByLang: {
        eng: contentEng,
        chs: contentChs,
        cht: contentCht
      },
      safetyRuleHashByLang: {
        eng: fnv1a32(contentEng),
        chs: fnv1a32(contentChs),
        cht: fnv1a32(contentCht)
      }
    };

    getRoleVersions(db, role).push(record);
    db.safetyRuleActiveByRole[role] = record._id;
  });
}

/* =========================
 * Query helpers
 * ========================= */

function getActiveVersion(db, role) {
  ensureDbShape(db);
  seedIfEmpty(db);

  const activeId = String(db.safetyRuleActiveByRole[role] || "");
  const list = getRoleVersions(db, role);

  let v = list.find((x) => x && x._id === activeId && !x.isArchived);

  // fallback: newest non-archived for role
  if (!v) {
    const candidates = list.filter((x) => x && !x.isArchived);
    candidates.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    v = candidates[0] || null;
    if (v) db.safetyRuleActiveByRole[role] = v._id;
  }
  return v;
}

function findVersion(db, role, id) {
  ensureDbShape(db);
  seedIfEmpty(db);

  const vid = String(id || "").trim();
  if (!vid) throw new Error("Missing id");

  const list = getRoleVersions(db, role);
  const v = list.find((x) => x && x._id === vid);
  if (!v) throw new Error("Version not found");
  return v;
}

function capRoleVersions(db, role) {
  const list = getRoleVersions(db, role);
  const cap = Math.max(DB_CAP.safety_rule_versions || 200, 200);
  // keep newest first (we use unshift)
  if (list.length > cap) db.safetyRuleVersionsByRole[role] = list.slice(0, cap);
}

/* ========================= USER ========================= */

export async function safetyGetContent(ctx) {
  const { db, data, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const role = ensureAllowedRole((data && data.role) || "");
  const lang = String((data && data.lang) || "eng").trim() || "eng";
  const v = getActiveVersion(db, role);

  if (!v) {
    setDb(db);
    return {
      ok: true,
      safetyRuleVersionId: "",
      safetyRuleHash: "",
      rulesFormat: "md",
      rulesContent: ""
    };
  }

  const content = String((v.contentByLang && v.contentByLang[lang]) || "");
  const hash = String((v.safetyRuleHashByLang && v.safetyRuleHashByLang[lang]) || fnv1a32(content));

  setDb(db);
  return {
    ok: true,
    safetyRuleVersionId: v._id,
    safetyRuleHash: hash,
    rulesFormat: String(v.rulesFormat || "md"),
    rulesContent: content,
    title: v.title || ""
  };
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

  const safetyRuleVersionId = String(payload.safetyRuleVersionId || "").trim();
  const safetyRuleHash = String(payload.safetyRuleHash || "").trim();
  const rulesFormat = String(payload.rulesFormat || "md").trim() || "md";
  const rulesContent = String(payload.rulesContent || "");

  if (!safetyRuleVersionId || !safetyRuleHash) {
    throw new Error("Missing safetyRuleVersionId or safetyRuleHash");
  }

  // check version exists & role matches
  const v = findVersion(db, role, safetyRuleVersionId);
  if (!v) throw new Error("Safety rule version not found");

  const record = {
    _id: genId("sa"),
    created_at: now(),
    updated_at: now(),
    openid: requesterOpenid,
    role,
    agree: true,

    safetyRuleVersionId,
    safetyRuleHash,
    rulesFormat,

    // snapshot (fake keeps it)
    rulesContent,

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

  let resolvedRule = null;
  if (record.safetyRuleVersionId) {
    resolvedRule = getRoleVersions(db, role).find((x) => x && x._id === record.safetyRuleVersionId) || null;
  }

  setDb(db);
  return { ok: true, safetyAgreement: record, safetyRuleVersion: resolvedRule };
}

/* ========================= ADMIN ========================= */

export async function adminSafetyRulesList(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const role = ensureAllowedRole((data && data.role) || "logistics");
  const includeArchived = !!(data && data.includeArchived);

  const activeId = String(db.safetyRuleActiveByRole[role] || "");

  const list = getRoleVersions(db, role)
    .filter((x) => (includeArchived ? true : !x.isArchived))
    .sort((a, b) => (b.created_at || 0) - (a.created_at || 0))
    .map((v) => ({
      _id: v._id,
      role: v.role,
      title: v.title || "",
      created_at: v.created_at || 0,
      created_by: v.created_by || "",
      updated_at: v.updated_at || 0,
      isActive: v._id === activeId,
      isArchived: !!v.isArchived,
      rulesFormat: v.rulesFormat || "md",
      safetyRuleHashByLang: v.safetyRuleHashByLang || {}
    }));

  setDb(db);
  return { ok: true, role, activeVersionId: activeId, versions: list };
}

export async function adminSafetyRulesCreate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const title = String(payload.title || "").trim() || `v${new Date(now()).toISOString()}`;
  const rulesFormat = String(payload.rulesFormat || "md").trim() || "md";

  const eng = String(payload.contentEng || "");
  const chs = String(payload.contentChs || "");
  const cht = String(payload.contentCht || "");

  if (!eng.trim() && !chs.trim() && !cht.trim()) {
    throw new Error("Missing content");
  }

  const t = now();
  const record = {
    _id: genId("sr"),
    created_at: t,
    updated_at: t,
    created_by: requesterOpenid,
    role,
    title,
    rulesFormat,
    isArchived: false,
    contentByLang: { eng, chs, cht },
    safetyRuleHashByLang: {
      eng: fnv1a32(eng),
      chs: fnv1a32(chs),
      cht: fnv1a32(cht)
    }
  };

  const list = getRoleVersions(db, role);
  list.unshift(record);
  capRoleVersions(db, role);

  setDb(db);
  return { ok: true, id: record._id };
}

export async function adminSafetyRulesPublish(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  if (!id) throw new Error("Missing id");

  const v = findVersion(db, role, id);
  if (v.isArchived) throw new Error("Cannot publish archived version");

  db.safetyRuleActiveByRole[role] = id;

  setDb(db);
  return { ok: true, role, activeVersionId: id };
}

export async function adminSafetyRulesGet(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  if (!id) throw new Error("Missing id");

  const v = findVersion(db, role, id);

  setDb(db);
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
      safetyRuleHashByLang: v.safetyRuleHashByLang || {}
    }
  };
}

/**
 * ✅ rename title
 */
export async function adminSafetyRulesRenameTitle(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  const title = String((data && data.title) || "").trim();
  if (!id) throw new Error("Missing id");
  if (!title) throw new Error("Missing title");

  const v = findVersion(db, role, id);
  v.title = title;
  v.updated_at = now();

  setDb(db);
  return { ok: true };
}

/**
 * ✅ archive / unarchive
 */
export async function adminSafetyRulesSetArchived(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  const archived = !!(data && data.archived);
  if (!id) throw new Error("Missing id");

  const activeId = String(db.safetyRuleActiveByRole[role] || "");
  if (archived && id === activeId) {
    throw new Error("Cannot archive active version");
  }

  const v = findVersion(db, role, id);
  v.isArchived = archived;
  v.updated_at = now();

  setDb(db);
  return { ok: true };
}

/**
 * ✅ NEW: import from another role
 * - Keep same _id (possible now because we store versions per-role)
 * - If target already has same id => return skipped
 * - Import resets isArchived=false, and does NOT auto-publish
 */
export async function adminSafetyRulesImportFromRole(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const fromRole = ensureAllowedRole((data && data.fromRole) || "");
  const toRole = ensureAllowedRole((data && data.toRole) || "");
  const id = String((data && data.id) || "").trim();
  if (!fromRole || !toRole || !id) throw new Error("Missing params");
  if (fromRole === toRole) throw new Error("fromRole equals toRole");

  const src = findVersion(db, fromRole, id);

  // already exists in target role?
  const targetList = getRoleVersions(db, toRole);
  const exist = targetList.find((x) => x && x._id === id);
  if (exist) {
    setDb(db);
    return { ok: true, skipped: true, reason: "already_exists", id };
  }

  const t = now();
  const copied = {
    ...src,
    _id: id,
    role: toRole,

    // metadata
    created_at: t,
    updated_at: t,
    created_by: requesterOpenid,

    // status reset
    isArchived: false
  };

  // keep title as-is (or you can append a hint)
  // copied.title = src.title || "";

  targetList.unshift(copied);
  capRoleVersions(db, toRole);

  setDb(db);
  return { ok: true, imported: true, id };
}
