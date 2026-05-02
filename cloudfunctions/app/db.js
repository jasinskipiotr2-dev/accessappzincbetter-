// cloudfunctions/app/db.js
const { cloud } = require("./bootstrap");
const { ROLE, ALLOWED_ROLES } = require("./constants");
const {
  now,
  normalizeScopes,
  uniq,
  normalizeManagedRoles,
  managedRolesFromScopes,
  normalizeWechatId
} = require("./utils");

const cloudDb = cloud.database();

function getStore(db) {
  return db || cloudDb;
}

const db = cloudDb;

function ensureDbShape(db) {
  // REAL: cloud db does not need local shape hydration.
  // Keep this function for interface alignment with FAKE.
  return db;
}

async function dbGet() {
  // REAL: no single in-memory DB snapshot.
  // Keep interface only for alignment.
  return null;
}

async function dbSet(_db) {
  // REAL: writes are done by collection/doc operations.
  // Kept as a no-op for interface alignment.
}

function genId(prefix = "id") {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

// -------------------------
// Admin auth helpers
// -------------------------
async function findMe(db, openid) {
  const store = getStore(db);
  const res = await store
    .collection("admin_users")
    .where({ openid, status: "active" })
    .limit(1)
    .get();
  return (res.data && res.data[0]) || null;
}

async function findAdminByOpenid(db, openid) {
  const store = getStore(db);
  const oid = String(openid || "").trim();
  if (!oid) return null;

  const res = await store.collection("admin_users").where({ openid: oid }).limit(1).get();
  return (res.data && res.data[0]) || null;
}

async function listAdminUsers(db) {
  const store = getStore(db);
  const res = await store.collection("admin_users").get();
  return (res && res.data) || [];
}

async function safeGetOneById(db, collection, id) {
  const store = getStore(db);
  try {
    const r = await store.collection(collection).doc(id).get();
    return r.data || null;
  } catch (_) {
    return null;
  }
}

async function safeCountEventsBy(db, filter = {}) {
  const store = getStore(db);
  try {
    const r = await store.collection("events").where(filter).count();
    return (r && r.total) || 0;
  } catch (_) {
    return 0;
  }
}

// -------------------------
// user_profiles helpers (REAL)
// -------------------------
async function getProfileByOpenid(db, openid) {
  const store = getStore(db);
  const oid = String(openid || "").trim();
  if (!oid) return null;

  try {
    const r = await store.collection("user_profiles").where({ openid: oid }).limit(1).get();
    return (r.data && r.data[0]) || null;
  } catch (_) {
    return null;
  }
}

async function getProfileByWechatId(db, wechatId) {
  const store = getStore(db);
  const w = normalizeWechatId(wechatId);
  if (!w) return null;

  try {
    const r = await store.collection("user_profiles").where({ wechatId: w }).limit(1).get();
    return (r.data && r.data[0]) || null;
  } catch (_) {
    return null;
  }
}

async function listProfiles(db) {
  const store = getStore(db);
  try {
    const r = await store.collection("user_profiles").get();
    return (r && r.data) || [];
  } catch (_) {
    return [];
  }
}

async function ensureProfile(db, { openid, wechatId }) {
  const store = getStore(db);
  const oid = String(openid || "").trim();
  const wid = normalizeWechatId(wechatId);
  if (!oid) return null;

  const t = now();
  const defaultWechatId = wid || `wx_${oid}`;

  const existing = await getProfileByOpenid(store, oid);
  if (!existing) {
    try {
      await store.collection("user_profiles").add({
        data: {
          openid: oid,
          wechatId: defaultWechatId,
          created_at: t,
          updated_at: t
        }
      });
    } catch (_) {}
    return { openid: oid, wechatId: defaultWechatId };
  }

  if (wid && String(existing.wechatId || "").trim() !== wid) {
    try {
      await store.collection("user_profiles").doc(existing._id).update({
        data: { wechatId: wid, updated_at: t }
      });
    } catch (_) {}
    return { ...existing, wechatId: wid };
  }

  return existing;
}

// -------------------------
// events helpers (REAL)
// -------------------------
async function listEvents(db) {
  const store = getStore(db);
  try {
    const r = await store.collection("events").get();
    return (r && r.data) || [];
  } catch (_) {
    return [];
  }
}

async function listEventRecords(db) {
  const store = getStore(db);
  try {
    const r = await store.collection("event_records").get();
    return (r && r.data) || [];
  } catch (_) {
    return [];
  }
}

// -------------------------
// upsertAdmin (REAL)
// -------------------------
async function upsertAdmin(db, record) {
  const store = getStore(db);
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

  const q = await store.collection("admin_users").where({ openid }).limit(1).get();
  const exists = (q.data && q.data[0]) || null;

  if (exists) {
    await store.collection("admin_users").doc(exists._id).update({
      data: {
        ...fixed,
        created_at: exists.created_at || fixed.created_at,
        created_by: exists.created_by || fixed.created_by
      }
    });
  } else {
    await store.collection("admin_users").add({ data: fixed });
  }
}

async function inviterCanGrantAdminManage(db, inviterOpenid) {
  const store = getStore(db);
  const oid = String(inviterOpenid || "").trim();
  if (!oid) return false;

  try {
    const r = await store.collection("admin_users").where({ openid: oid, status: "active" }).limit(1).get();
    const inviter = (r.data && r.data[0]) || null;
    if (!inviter) return false;
    return Array.isArray(inviter.scopes) && inviter.scopes.includes("admin_manage");
  } catch (_) {
    return false;
  }
}

module.exports = {
  db,
  ensureDbShape,
  dbGet,
  dbSet,
  genId,
  findMe,
  findAdminByOpenid,
  listAdminUsers,
  safeGetOneById,
  safeCountEventsBy,
  getProfileByOpenid,
  getProfileByWechatId,
  listProfiles,
  ensureProfile,
  listEvents,
  listEventRecords,
  upsertAdmin,
  inviterCanGrantAdminManage
};