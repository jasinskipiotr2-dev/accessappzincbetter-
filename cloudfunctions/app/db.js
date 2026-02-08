// cloudfunctions/app/db.js
const { db, now } = require("./bootstrap");
const { ROLE, ALLOWED_ROLES } = require("./constants");
const {
  normalizeScopes,
  uniq,
  normalizeManagedRoles,
  managedRolesFromScopes,
  normalizeWechatId
} = require("./utils");

// -------------------------
// Admin auth helpers
// -------------------------
async function findMe(openid) {
  const res = await db
    .collection("admin_users")
    .where({ openid, status: "active" })
    .limit(1)
    .get();
  return (res.data && res.data[0]) || null;
}

async function safeGetOneById(collection, id) {
  try {
    const r = await db.collection(collection).doc(id).get();
    return r.data || null;
  } catch (e) {
    // collection not exist / doc not exist -> null
    return null;
  }
}

async function safeCountEventsBy(filter) {
  try {
    const r = await db.collection("events").where(filter).count();
    return (r && r.total) || 0;
  } catch (e) {
    return 0;
  }
}

// -------------------------
// user_profiles helpers (REAL)
// -------------------------
async function getProfileByOpenid(openid) {
  const oid = String(openid || "").trim();
  if (!oid) return null;
  try {
    const r = await db.collection("user_profiles").where({ openid: oid }).limit(1).get();
    return (r.data && r.data[0]) || null;
  } catch (e) {
    return null;
  }
}

async function getProfileByWechatId(wechatId) {
  const w = normalizeWechatId(wechatId);
  if (!w) return null;
  try {
    const r = await db.collection("user_profiles").where({ wechatId: w }).limit(1).get();
    return (r.data && r.data[0]) || null;
  } catch (e) {
    return null;
  }
}

async function ensureProfile({ openid, wechatId }) {
  const oid = String(openid || "").trim();
  const wid = normalizeWechatId(wechatId);
  if (!oid) return null;

  const t = now();
  const defaultWechatId = wid || `wx_${oid}`;

  const existing = await getProfileByOpenid(oid);
  if (!existing) {
    try {
      await db.collection("user_profiles").add({
        data: {
          openid: oid,
          wechatId: defaultWechatId,
          created_at: t,
          updated_at: t
        }
      });
    } catch (e) {}
    return { openid: oid, wechatId: defaultWechatId };
  }

  if (wid && String(existing.wechatId || "").trim() !== wid) {
    try {
      await db.collection("user_profiles").doc(existing._id).update({
        data: { wechatId: wid, updated_at: t }
      });
    } catch (e) {}
    return { ...existing, wechatId: wid };
  }

  return existing;
}

// -------------------------
// upsertAdmin (REAL) - keep scopes + managed_roles consistent
// -------------------------
async function upsertAdmin(record) {
  const openid = String(record.openid || "").trim();
  if (!openid) return;

  const role = String(record.role || ROLE.ADMIN).trim();

  const incomingScopes = normalizeScopes(record.scopes);
  const incomingManaged = normalizeManagedRoles(record.managed_roles);

  let finalManaged = [];
  if (role === ROLE.SUPER || role === ROLE.SENIOR) {
    finalManaged = ALLOWED_ROLES.slice();
  } else {
    finalManaged = incomingManaged.length > 0 ? incomingManaged : managedRolesFromScopes(incomingScopes);
  }

  const finalScopes = uniq([...(incomingScopes || []), ...(finalManaged || [])]);

  const fixed = {
    openid,
    role,
    scopes: finalScopes,
    managed_roles: finalManaged,
    status: record.status || "active",
    created_at: record.created_at || now(),
    created_by: record.created_by || "system",
    updated_at: now()
  };

  // find existing
  const q = await db.collection("admin_users").where({ openid }).limit(1).get();
  const exists = (q.data && q.data[0]) || null;

  if (exists) {
    await db.collection("admin_users").doc(exists._id).update({
      data: {
        ...fixed,
        created_at: exists.created_at || fixed.created_at,
        created_by: exists.created_by || fixed.created_by
      }
    });
  } else {
    await db.collection("admin_users").add({ data: fixed });
  }
}

// ✅ 只允許 inviter 具有 admin_manage 才能下放 admin_manage（與 fake 一致）
async function inviterCanGrantAdminManage(inviterOpenid) {
  const oid = String(inviterOpenid || "").trim();
  if (!oid) return false;
  try {
    const r = await db.collection("admin_users").where({ openid: oid, status: "active" }).limit(1).get();
    const inviter = (r.data && r.data[0]) || null;
    if (!inviter) return false;
    return Array.isArray(inviter.scopes) && inviter.scopes.includes("admin_manage");
  } catch (e) {
    return false;
  }
}

module.exports = {
  findMe,
  safeGetOneById,
  safeCountEventsBy,
  getProfileByOpenid,
  getProfileByWechatId,
  ensureProfile,
  upsertAdmin,
  inviterCanGrantAdminManage
};
