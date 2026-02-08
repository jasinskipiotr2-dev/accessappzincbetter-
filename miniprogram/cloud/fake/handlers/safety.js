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

function ensureDbShape(db) {
  db.safetyRuleVersions = db.safetyRuleVersions || [];
  db.safetyRuleActiveByRole = db.safetyRuleActiveByRole || {}; // { logistics: "sr_xxx", ... }
  return db;
}

function seedIfEmpty(db) {
  ensureDbShape(db);

  const roles = ["logistics", "supplier", "visitor"];
  const hasAny = (db.safetyRuleVersions || []).length > 0;
  if (hasAny) {
    // ensure active exists
    roles.forEach((role) => {
      if (!db.safetyRuleActiveByRole[role]) {
        const first = (db.safetyRuleVersions || []).find((v) => v.role === role);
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
      created_by: "seed",
      role,
      rulesFormat: "md",
      contentByLang: {
        eng: contentEng,
        chs: contentChs,
        cht: contentCht
      },
      safetyRuleHashByLang: {
        eng: fnv1a32(contentEng),
        chs: fnv1a32(contentChs),
        cht: fnv1a32(contentCht)
      },
      title: `Seed v1 (${role})`
    };

    db.safetyRuleVersions.push(record);
    db.safetyRuleActiveByRole[role] = record._id;
  });
}

function getActiveVersion(db, role) {
  ensureDbShape(db);
  seedIfEmpty(db);

  const activeId = String(db.safetyRuleActiveByRole[role] || "");
  let v = (db.safetyRuleVersions || []).find((x) => x && x._id === activeId && x.role === role);

  // fallback: newest for role
  if (!v) {
    const list = (db.safetyRuleVersions || []).filter((x) => x && x.role === role);
    list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    v = list[0] || null;
    if (v) db.safetyRuleActiveByRole[role] = v._id;
  }
  return v;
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
  const v = (db.safetyRuleVersions || []).find((x) => x && x._id === safetyRuleVersionId);
  if (!v) throw new Error("Safety rule version not found");
  if (String(v.role) !== String(role)) throw new Error("Safety rule role mismatch");

  db.safety_agreements = db.safety_agreements || [];

  const record = {
    _id: genId("sa"),
    created_at: now(),
    updated_at: now(),
    openid: requesterOpenid,
    role,
    agree: true,

    // rule identity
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

  // optional: attach resolved version for display
  let resolvedRule = null;
  if (record.safetyRuleVersionId) {
    resolvedRule =
      (db.safetyRuleVersions || []).find((x) => x && x._id === record.safetyRuleVersionId) || null;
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
  const activeId = String(db.safetyRuleActiveByRole[role] || "");

  const list = (db.safetyRuleVersions || [])
    .filter((x) => x && x.role === role)
    .sort((a, b) => (b.created_at || 0) - (a.created_at || 0))
    .map((v) => ({
      _id: v._id,
      role: v.role,
      title: v.title || "",
      created_at: v.created_at || 0,
      created_by: v.created_by || "",
      isActive: v._id === activeId,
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

  const record = {
    _id: genId("sr"),
    created_at: now(),
    created_by: requesterOpenid,
    role,
    title,
    rulesFormat,
    contentByLang: { eng, chs, cht },
    safetyRuleHashByLang: {
      eng: fnv1a32(eng),
      chs: fnv1a32(chs),
      cht: fnv1a32(cht)
    }
  };

  db.safetyRuleVersions.unshift(record);
  // cap: reuse safety_agreements cap or default 200
  db.safetyRuleVersions = db.safetyRuleVersions.slice(0, Math.max(DB_CAP.safety_agreements || 200, 200));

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

  const v = (db.safetyRuleVersions || []).find((x) => x && x._id === id);
  if (!v) throw new Error("Version not found");
  if (String(v.role) !== String(role)) throw new Error("Role mismatch");

  db.safetyRuleActiveByRole[role] = id;

  setDb(db);
  return { ok: true, role, activeVersionId: id };
}

/**
 * ✅ NEW: adminSafetyRulesGet
 * For version preview: fetch full contentByLang for a given version id.
 */
export async function adminSafetyRulesGet(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  ensureDbShape(db);
  seedIfEmpty(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  if (!id) throw new Error("Missing id");

  const v = (db.safetyRuleVersions || []).find((x) => x && x._id === id);
  if (!v) throw new Error("Version not found");
  if (String(v.role) !== String(role)) throw new Error("Role mismatch");

  setDb(db);
  return {
    ok: true,
    version: {
      _id: v._id,
      role: v.role,
      title: v.title || "",
      created_at: v.created_at || 0,
      created_by: v.created_by || "",
      rulesFormat: v.rulesFormat || "md",
      contentByLang: v.contentByLang || {},
      safetyRuleHashByLang: v.safetyRuleHashByLang || {}
    }
  };
}
