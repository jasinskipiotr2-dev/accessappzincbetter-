// cloudfunctions/app/handlers/admin_invites.js
const { cloud } = require("../bootstrap");
const {
  db: cloudDb,
  findMe,
  inviterCanGrantAdminManage,
  upsertAdmin,
  ensureProfile
} = require("../db");
const {
  now,
  safeTrim,
  normalizeManagedRoles,
  normalizeCode,
  genInviteCode
} = require("../utils");
const {
  requireAdmin,
  requireAdminManage,
  canManageRoleForInvite,
  isSubsetRoles
} = require("../validators");

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_INVITE_EXPIRE_DAYS = 1;
const MAX_INVITE_EXPIRE_DAYS = 30;

function getStore(db) {
  return db || cloudDb;
}

function parseExpireDays(v) {
  const raw = String(v || "").trim();
  if (!raw) return DEFAULT_INVITE_EXPIRE_DAYS;

  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < DEFAULT_INVITE_EXPIRE_DAYS || n > MAX_INVITE_EXPIRE_DAYS) {
    throw new Error(`expires_days must be between ${DEFAULT_INVITE_EXPIRE_DAYS} and ${MAX_INVITE_EXPIRE_DAYS}`);
  }

  return n;
}

function buildInvitePagePath(inviteCode) {
  return `/pages/admin_invite_accept/admin_invite_accept?ic=${inviteCode}`;
}

/**
 * Best-effort generate a clickable https URL Link for a mini program page.
 * - Requires cloud.openapi permission: urllink.generate (config.json)
 * - If failed, return empty string and an error message for debugging.
 */
async function buildInviteUrlResult(inviteCode, expiresDays) {
  const path = buildInvitePagePath(inviteCode);
  const query = `ic=${inviteCode}`;
  const expireInterval = parseExpireDays(expiresDays);

  try {
    if (!cloud || !cloud.openapi || !cloud.openapi.urllink || !cloud.openapi.urllink.generate) {
      return {
        path,
        url_link: "",
        url_link_error: "cloud.openapi.urllink.generate not available",
        __source: "real_cloud"
      };
    }

    const res = await cloud.openapi.urllink.generate({
      path: "pages/admin_invite_accept/admin_invite_accept",
      query,
      isExpire: true,
      expireType: 1,
      expireInterval
    });

    const url = safeTrim(res && (res.url_link || res.urlLink));
    return {
      path,
      url_link: url || "",
      url_link_error: url ? "" : "urllink.generate returned empty url_link",
      __source: "real_cloud"
    };
  } catch (e) {
    const errMsg = String((e && (e.errMsg || e.message)) || e || "");
    console.error("[admin_invites] urllink.generate failed:", errMsg);
    return {
      path,
      url_link: "",
      url_link_error: errMsg || "urllink.generate failed",
      __source: "real_cloud"
    };
  }
}

async function generateUniqueInviteCode(db) {
  const store = getStore(db);

  for (let i = 0; i < 5; i++) {
    const code = normalizeCode(genInviteCode());

    const dup = await store
      .collection("admin_invites")
      .where({ invite_code: code, status: "pending" })
      .limit(1)
      .get();

    if (!dup.data || dup.data.length === 0) {
      return code;
    }
  }

  throw new Error("Failed to generate invite code");
}

function isInviteExpired(inv) {
  const t = now();
  return !!(inv && inv.expires_at && t > inv.expires_at);
}

function isInviteUsableStatus(status) {
  const s = String(status || "");
  return s === "pending" || s === "activated";
}

function isAdminUser(me) {
  if (!me) return false;
  if (me.isAdmin === true || me.is_admin === true) return true;

  const role = String(me.role || "").toUpperCase();
  if (role === "ADMIN" || role === "SENIOR_ADMIN" || role === "SUPER_ADMIN") return true;

  const roles = Array.isArray(me.roles) ? me.roles : [];
  return roles.map((x) => String(x).toUpperCase()).includes("ADMIN");
}

function normalizeAdminName(v) {
  return safeTrim(v).slice(0, 32);
}

const RANDOM_NAME_FIRST = [
  "adam", "allen", "ben", "bruce", "carl", "david", "eric", "frank",
  "george", "henry", "jack", "james", "kevin", "leo", "mark", "mike",
  "nick", "paul", "peter", "ryan", "sam", "steven", "tom", "will"
];

const RANDOM_NAME_SECOND = [
  "amber", "blue", "gray", "green", "indigo", "ivory", "jade", "navy",
  "olive", "orange", "purple", "red", "silver", "violet", "white", "yellow"
];

function randomAdminName() {
  const a = RANDOM_NAME_FIRST[Math.floor(Math.random() * RANDOM_NAME_FIRST.length)];
  const b = RANDOM_NAME_SECOND[Math.floor(Math.random() * RANDOM_NAME_SECOND.length)];
  return `${a}-${b}`;
}

async function getAdminNameByOpenid(db, openid) {
  const oid = safeTrim(openid);
  if (!oid) return "";

  const store = getStore(db);
  const q = await store.collection("admin_users").where({ openid: oid }).limit(1).get();
  const u = (q.data && q.data[0]) || null;

  return safeTrim(
    u && (
      u.adminName ||
      u.admin_name ||
      u.displayName ||
      u.display_name ||
      u.nickname ||
      u.nickName
    )
  );
}

function shouldDeleteInvite(inv) {
  if (!inv) return false;

  const status = String(inv.status || "");
  const redeemedBy = safeTrim(inv.redeemed_by);
  const redeemedAt = Number(inv.redeemed_at || 0);

  if (status === "revoked" && !redeemedBy && !redeemedAt) return true;
  if (isInviteExpired(inv) && !redeemedBy && !redeemedAt) return true;

  return false;
}

async function purgeDeletedInvites(db) {
  const store = getStore(db);
  const q = await store.collection("admin_invites").get();
  const rows = (q && q.data) || [];

  const targets = rows.filter(shouldDeleteInvite);
  for (const inv of targets) {
    await store.collection("admin_invites").doc(inv._id).remove();
  }
}

function isInviteVisibleForHistory(inv) {
  if (!inv) return false;
  const s = String(inv.status || "");
  return s === "pending" || s === "activated" || s === "accepted";
}

async function findUsableInviteByCode(db, inviteCode) {
  const store = getStore(db);
  const q = await store.collection("admin_invites").where({ invite_code: inviteCode }).limit(1).get();
  const inv = (q.data && q.data[0]) || null;
  if (!inv) return null;
  if (isInviteExpired(inv)) return null;
  if (!isInviteUsableStatus(inv.status)) return null;
  return inv;
}

async function markInviteActivated(db, inv) {
  const store = getStore(db);
  if (!inv || String(inv.status) !== "pending") return inv;

  const t = now();
  await store.collection("admin_invites").doc(inv._id).update({
    data: {
      status: "activated",
      activated_at: t,
      updated_at: t
    }
  });

  return {
    ...inv,
    status: "activated",
    activated_at: t,
    updated_at: t
  };
}

function toInviteListItem(inv) {
  const expired = isInviteExpired(inv);
  const status = expired && isInviteUsableStatus(inv.status) ? "expired" : String(inv.status || "");
  const s = String(inv.status || "");

  return {
    _id: inv._id,
    invite_code: inv.invite_code,
    target_role: inv.target_role,
    managed_roles: Array.isArray(inv.managed_roles) ? inv.managed_roles : [],
    status,
    created_at: Number(inv.created_at || 0),
    updated_at: Number(inv.updated_at || 0),
    expires_at: Number(inv.expires_at || 0),
    expires_days: Number(inv.expires_days || DEFAULT_INVITE_EXPIRE_DAYS),
    activated_at: Number(inv.activated_at || 0),
    responded_at: Number(inv.responded_at || 0),

    // ✅ keep openid internally, but frontend should display redeemed_name
    redeemed_by: safeTrim(inv.redeemed_by),
    redeemed_name: safeTrim(inv.redeemed_name || inv.redeemed_by_name || inv.adminName || inv.admin_name),
    redeemed_at: Number(inv.redeemed_at || 0),

    from_openid: safeTrim(inv.from_openid),
    from_name: safeTrim(inv.from_name || inv.from_admin_name),

    path: safeTrim(inv.path),
    url_link: safeTrim(inv.url_link),
    url_link_error: safeTrim(inv.url_link_error),
    can_revoke: !expired && (s === "pending" || s === "activated"),
    can_share: !expired && (s === "pending" || s === "activated")
  };
}

async function adminInviteCreate(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await purgeDeletedInvites(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));
  requireAdminManage(me);

  const payload = data || {};
  const target_role = safeTrim(payload.target_role);
  const managed_roles_raw = Array.isArray(payload.managed_roles)
    ? payload.managed_roles.map(String)
    : [];
  const expires_days = parseExpireDays(payload.expires_days);

  if (!target_role) throw new Error("Missing target_role");
  if (!canManageRoleForInvite(me, target_role)) throw new Error("Permission denied");

  const managed_roles = normalizeManagedRoles(managed_roles_raw);
  if (managed_roles.length === 0) throw new Error("managed_roles is required");

  if (!isSubsetRoles(managed_roles, me.scopes || [])) {
    throw new Error("managed_roles must be a subset of your scopes");
  }

  const invite_code = await generateUniqueInviteCode(db);
  const t = now();
  const urlResult = await buildInviteUrlResult(invite_code, expires_days);

  const record = {
    created_at: t,
    updated_at: t,
    from_openid: me.openid,
    from_name: normalizeAdminName(
      me.adminName ||
      me.admin_name ||
      me.displayName ||
      me.display_name ||
      ""
    ),

    invite_code,
    target_role,
    managed_roles,

    status: "pending",
    activated_at: 0,
    responded_at: 0,

    redeemed_by: "",
    redeemed_at: 0,

    expires_days,
    expires_at: t + expires_days * ONE_DAY_MS,

    path: urlResult.path,
    url_link: urlResult.url_link,
    url_link_error: urlResult.url_link_error
  };

  await store.collection("admin_invites").add({ data: record });

  return {
    ok: true,
    invite_code: record.invite_code,
    path: record.path,
    url_link: record.url_link,
    url_link_error: record.url_link_error,
    invite: toInviteListItem(record),
    __source: urlResult.__source
  };
}

async function adminInviteList(ctx) {
  const { db, requesterOpenid } = ctx;
  const store = getStore(db);

  await purgeDeletedInvites(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));
  requireAdminManage(me);

  const q = await store
    .collection("admin_invites")
    .where({ from_openid: me.openid })
    .get();

  const raw = ((q && q.data) || [])
    .filter(isInviteVisibleForHistory)
    .slice()
    .sort((a, b) => Number(b.created_at || 0) - Number(a.created_at || 0));

  const invites = [];
  for (const inv of raw) {
    const fromName = safeTrim(inv.from_name) || await getAdminNameByOpenid(db, inv.from_openid);
    const redeemedName = safeTrim(inv.redeemed_name || inv.redeemed_by_name) ||
      await getAdminNameByOpenid(db, inv.redeemed_by);

    invites.push(toInviteListItem({
      ...inv,
      from_name: fromName,
      redeemed_name: redeemedName
    }));
  }

  return { ok: true, invites };
}

async function adminInviteRevoke(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await purgeDeletedInvites(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));
  requireAdminManage(me);

  const invite_code = normalizeCode(data && data.invite_code);
  if (!invite_code) throw new Error("Missing invite_code");

  const q = await store
    .collection("admin_invites")
    .where({ from_openid: me.openid, invite_code })
    .limit(1)
    .get();

  const inv = (q.data && q.data[0]) || null;
  if (!inv) throw new Error("Invite not found");
  if (isInviteExpired(inv)) throw new Error("Invite expired");

  const s = String(inv.status || "");
  if (!(s === "pending" || s === "activated")) {
    throw new Error("Invite cannot be revoked");
  }

  await store.collection("admin_invites").doc(inv._id).update({
    data: {
      status: "revoked",
      updated_at: now()
    }
  });

  await purgeDeletedInvites(db);

  return { ok: true, status: "revoked" };
}

async function inviteGetByCode(ctx) {
  const { db, data } = ctx;
  const payload = data || {};
  const invite_code = normalizeCode(payload.invite_code);

  if (!invite_code) throw new Error("Missing invite_code");

  await purgeDeletedInvites(db);

  let inv = await findUsableInviteByCode(db, invite_code);
  if (!inv) return { ok: true, found: false };

  inv = await markInviteActivated(db, inv);

  const fromName = safeTrim(inv.from_name) || await getAdminNameByOpenid(db, inv.from_openid);

  return {
    ok: true,
    found: true,
    invite: {
      from_name: fromName,
      target_role: inv.target_role,
      managed_roles: Array.isArray(inv.managed_roles) ? inv.managed_roles : [],
      created_at: inv.created_at
    }
  };
}

async function inviteRedeemCode(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  await purgeDeletedInvites(db);

  const payload = data || {};
  const invite_code = normalizeCode(payload.invite_code);
  const decision = safeTrim(payload.decision);

  if (!invite_code) throw new Error("Missing invite_code");
  if (!(decision === "accept" || decision === "reject")) throw new Error("Invalid decision");

  const q = await store.collection("admin_invites").where({ invite_code }).limit(1).get();
  const inv = (q.data && q.data[0]) || null;
  if (!inv) throw new Error("Invite not found");
  if (!isInviteUsableStatus(inv.status)) throw new Error("Invite unavailable");
  if (isInviteExpired(inv)) throw new Error("Invite expired");

  const t = now();

  if (decision === "reject") {
    const rejectCount = Number(inv.reject_count || 0) + 1;

    await store.collection("admin_invites").doc(inv._id).update({
      data: {
        updated_at: t,
        last_rejected_by: String(requesterOpenid || ""),
        last_rejected_at: t,
        reject_count: rejectCount
      }
    });

    return { ok: true, status: "rejected" };
  }

  if (decision === "accept") {
    const existingUser = await findMe(db, requesterOpenid);
    if (isAdminUser(existingUser)) {
      return {
        ok: false,
        code: "ALREADY_ADMIN",
        message: "Already an admin"
      };
    }
  
    const adminName = normalizeAdminName(payload.adminName || payload.admin_name) || randomAdminName();
  
    const managed_roles = normalizeManagedRoles(inv.managed_roles || []);
    if (managed_roles.length === 0) throw new Error("Invite managed_roles invalid");
  
    const extraScopes = [];
    if (await inviterCanGrantAdminManage(db, inv.from_openid)) {
      extraScopes.push("admin_manage");
    }
  
    // ✅ 先建立 / 更新 admin，成功後才把邀請標記為 accepted
    await upsertAdmin(db, {
      openid: requesterOpenid,
      role: inv.target_role,
      managed_roles,
      scopes: ["event_audit", ...extraScopes],
      status: "active",
      created_by: inv.from_openid,
  
      adminName,
      admin_name: adminName,
      displayName: adminName,
      display_name: adminName
    });
  
    await ensureProfile(db, {
      openid: requesterOpenid,
      wechatId: `wx_${requesterOpenid}`
    });
  
    await store.collection("admin_invites").doc(inv._id).update({
      data: {
        updated_at: t,
        responded_at: t,
        redeemed_by: String(requesterOpenid || ""),
        redeemed_name: adminName,
        redeemed_by_name: adminName,
        redeemed_at: t,
        status: "accepted"
      }
    });
  
    return { ok: true, status: "accepted" };
  }

  throw new Error("Invalid decision");
}

module.exports = {
  adminInviteCreate,
  adminInviteList,
  adminInviteRevoke,
  inviteGetByCode,
  inviteRedeemCode
};