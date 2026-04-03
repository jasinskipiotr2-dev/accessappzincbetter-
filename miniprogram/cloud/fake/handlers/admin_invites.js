// miniprogram/cloud/fake/handlers/admin_invites.js
const {
  findMe,
  upsertAdmin,
  ensureProfile,
  genId,
  inviterCanGrantAdminManage
} = require("../db");
const {
  now,
  safeTrim,
  normalizeManagedRoles,
  genInviteCode,
  normalizeCode
} = require("../utils");
const {
  requireAdmin,
  requireAdminManage,
  canManageRoleForInvite,
  isSubsetRoles
} = require("../validators");

function getStore(db) {
  return db;
}

function buildInvitePagePath(inviteCode) {
  return `/pages/admin_invite_accept/admin_invite_accept?ic=${inviteCode}`;
}

async function buildInviteUrlResult(inviteCode) {
  return buildFakeInviteUrlResult(inviteCode);
}

async function generateUniqueInviteCode(db) {
  const store = getStore(db);
  store.admin_invites = store.admin_invites || [];

  for (let i = 0; i < 5; i++) {
    const code = normalizeCode(genInviteCode());
    const dup = (store.admin_invites || []).some(
      (x) => x && normalizeCode(x.invite_code) === code && x.status === "pending"
    );

    if (!dup) return code;
  }

  throw new Error("Failed to generate invite code");
}

async function findPendingInviteByCode(db, inviteCode) {
  const store = getStore(db);
  const inv = (store.admin_invites || []).find(
    (x) => x && normalizeCode(x.invite_code) === inviteCode
  );
  if (!inv) return null;

  const t = now();
  if (inv.expires_at && t > inv.expires_at) return null;
  if (inv.status !== "pending") return null;

  return inv;
}

async function adminInviteCreate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const me = requireAdmin(await findMe(db, requesterOpenid));
  requireAdminManage(me);

  const payload = data || {};
  const target_role = safeTrim(payload.target_role);
  const managed_roles_raw = Array.isArray(payload.managed_roles)
    ? payload.managed_roles.map(String)
    : [];

  if (!target_role) throw new Error("Missing target_role");
  if (!canManageRoleForInvite(me, target_role)) throw new Error("Permission denied");

  const managed_roles = normalizeManagedRoles(managed_roles_raw);
  if (managed_roles.length === 0) throw new Error("managed_roles is required");

  if (!isSubsetRoles(managed_roles, me.scopes || [])) {
    throw new Error("managed_roles must be a subset of your scopes");
  }

  const invite_code = await generateUniqueInviteCode(db);
  const t = now();

  store.admin_invites = store.admin_invites || [];
  store.admin_invites.unshift({
    _id: genId("inv"),
    created_at: t,
    updated_at: t,
    from_openid: me.openid,

    invite_code,
    target_role,
    managed_roles,

    status: "pending",
    responded_at: 0,

    redeemed_by: "",
    redeemed_at: 0,

    expires_at: t + 24 * 60 * 60 * 1000
  });

  setDb(store);

  const urlResult = await buildInviteUrlResult(invite_code);

  return {
    ok: true,
    invite_code,
    path: urlResult.path,
    url_link: urlResult.url_link,
    url_link_error: urlResult.url_link_error,
    __source: urlResult.__source
  };
}

async function inviteGetByCode(ctx) {
  const { db, data } = ctx;
  const payload = data || {};
  const invite_code = normalizeCode(payload.invite_code);

  if (!invite_code) throw new Error("Missing invite_code");

  const inv = await findPendingInviteByCode(db, invite_code);
  if (!inv) return { ok: true, found: false };

  return {
    ok: true,
    found: true,
    invite: {
      from_openid: inv.from_openid,
      target_role: inv.target_role,
      managed_roles: Array.isArray(inv.managed_roles) ? inv.managed_roles : [],
      created_at: inv.created_at
    }
  };
}

async function inviteRedeemCode(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const invite_code = normalizeCode(payload.invite_code);
  const decision = safeTrim(payload.decision);

  if (!invite_code) throw new Error("Missing invite_code");
  if (!(decision === "accept" || decision === "reject")) throw new Error("Invalid decision");

  store.admin_invites = store.admin_invites || [];

  const inv = (store.admin_invites || []).find(
    (x) => x && normalizeCode(x.invite_code) === invite_code
  );
  if (!inv) throw new Error("Invite not found");
  if (inv.status !== "pending") throw new Error("Invite already used");
  if (inv.expires_at && now() > inv.expires_at) throw new Error("Invite expired");

  const t = now();

  inv.updated_at = t;
  inv.responded_at = t;
  inv.redeemed_by = String(requesterOpenid || "");
  inv.redeemed_at = t;
  inv.status = decision === "accept" ? "accepted" : "rejected";

  if (decision === "accept") {
    const managed_roles = normalizeManagedRoles(inv.managed_roles || []);
    if (managed_roles.length === 0) throw new Error("Invite managed_roles invalid");

    const extraScopes = [];
    if (await inviterCanGrantAdminManage(db, inv.from_openid)) {
      extraScopes.push("admin_manage");
    }

    await upsertAdmin(db, {
      openid: requesterOpenid,
      role: inv.target_role,
      managed_roles,
      scopes: ["event_audit", ...extraScopes],
      status: "active",
      created_by: inv.from_openid
    });

    await ensureProfile(db, {
      openid: requesterOpenid,
      wechatId: `wx_${requesterOpenid}`
    });
  }

  setDb(store);
  return { ok: true, status: decision === "accept" ? "accepted" : "rejected" };
}

/* =========================
 * FAKE-only helpers
 * - fake env cannot generate real clickable url_link
 * - frontend should fallback to path
 * ========================= */
async function buildFakeInviteUrlResult(inviteCode) {
  const path = buildInvitePagePath(inviteCode);

  return {
    path,
    url_link: "",
    url_link_error: "",
    __source: "fake"
  };
}

module.exports = {
  adminInviteCreate,
  inviteGetByCode,
  inviteRedeemCode
};