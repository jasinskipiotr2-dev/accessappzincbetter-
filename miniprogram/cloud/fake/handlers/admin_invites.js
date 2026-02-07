// miniprogram/cloud/fake/handlers/admin_invites.js
import { ROLE } from "../constants";
import {
  now,
  requireAdmin,
  requireAdminManage,
  canManageRole,
  isSubsetRoles,
  upsertAdmin,
  ensureProfile
} from "../utils";
import { genId } from "../db";

function genInviteCode() {
  // fake: short enough for testing, but non-trivial
  // real should be longer (16+)
  const a = Math.random().toString(36).slice(2, 8);
  const b = Math.random().toString(36).slice(2, 8);
  return (a + b).toUpperCase();
}

function normalizeCode(code) {
  return String(code || "").trim().toUpperCase();
}

/**
 * ✅ Inviter-based privilege propagation
 * - Only propagate admin_manage if the inviter currently has admin_manage.
 * - This prevents accidentally granting admin management to someone invited by a non-manager.
 */
function inviterCanGrantAdminManage(db, inviterOpenid) {
  const oid = String(inviterOpenid || "").trim();
  if (!oid) return false;

  const inviter = (db.admin_users || []).find(
    (u) => u && u.openid === oid && u.status === "active"
  );
  if (!inviter) return false;

  return Array.isArray(inviter.scopes) && inviter.scopes.includes("admin_manage");
}

// ✅ NEW: create invite code (no wechatId search)
export async function adminInviteCreate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const payload = data || {};
  const target_role = String(payload.target_role || "").trim();
  const managed_roles = Array.isArray(payload.managed_roles)
    ? payload.managed_roles.map(String)
    : [];

  if (!target_role) throw new Error("Missing target_role");
  if (target_role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be invited");
  if (!canManageRole(me.role, target_role)) throw new Error("Permission denied");
  if (!isSubsetRoles(managed_roles, me.scopes || [])) {
    throw new Error("managed_roles must be a subset of your scopes");
  }
  if (managed_roles.length === 0) throw new Error("managed_roles is required");

  db.admin_invites = db.admin_invites || [];

  // avoid duplicate pending invite with same code (very unlikely) by retry a few times
  let invite_code = "";
  for (let i = 0; i < 5; i++) {
    const c = genInviteCode();
    const dup = (db.admin_invites || []).some(
      (x) => x && normalizeCode(x.invite_code) === normalizeCode(c) && x.status === "pending"
    );
    if (!dup) {
      invite_code = c;
      break;
    }
  }
  if (!invite_code) throw new Error("Failed to generate invite code");

  const t = now();

  db.admin_invites.unshift({
    _id: genId("inv"),
    created_at: t,
    updated_at: t,
    from_openid: me.openid,

    // code-based
    invite_code,
    target_role,
    managed_roles,

    status: "pending",
    responded_at: 0,

    redeemed_by: "",
    redeemed_at: 0,

    // optional expiry for fake (24h)
    expires_at: t + 24 * 60 * 60 * 1000
  });

  setDb(db);

  const path = `/pages/admin_invite_accept/admin_invite_accept?ic=${invite_code}`;
  return { ok: true, invite_code, path };
}

// ✅ NEW: get invite by code
export async function inviteGetByCode(ctx) {
  const { db, data } = ctx;
  const payload = data || {};
  const invite_code = normalizeCode(payload.invite_code);
  if (!invite_code) throw new Error("Missing invite_code");

  const inv = (db.admin_invites || []).find(
    (x) => x && normalizeCode(x.invite_code) === invite_code
  );
  if (!inv) return { ok: true, found: false };

  const t = now();
  if (inv.expires_at && t > inv.expires_at) return { ok: true, found: false };
  if (inv.status !== "pending") return { ok: true, found: false };

  return {
    ok: true,
    found: true,
    invite: {
      from_openid: inv.from_openid,
      target_role: inv.target_role,
      managed_roles: inv.managed_roles,
      created_at: inv.created_at
    }
  };
}

// ✅ NEW: redeem invite code (accept/reject) - one-time
export async function inviteRedeemCode(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const payload = data || {};
  const invite_code = normalizeCode(payload.invite_code);
  const decision = String(payload.decision || "").trim(); // accept | reject

  if (!invite_code) throw new Error("Missing invite_code");
  if (!(decision === "accept" || decision === "reject")) throw new Error("Invalid decision");

  const inv = (db.admin_invites || []).find(
    (x) => x && normalizeCode(x.invite_code) === invite_code
  );
  if (!inv) throw new Error("Invite not found");
  if (inv.status !== "pending") throw new Error("Invite already used");
  if (inv.expires_at && now() > inv.expires_at) throw new Error("Invite expired");

  // one-time binding: first redeemer wins
  const t = now();
  inv.updated_at = t;
  inv.responded_at = t;
  inv.redeemed_by = String(requesterOpenid || "");
  inv.redeemed_at = t;
  inv.status = decision === "accept" ? "accepted" : "rejected";

  if (decision === "accept") {
    // ✅ NEW: propagate admin_manage only if inviter has it
    const extraScopes = [];
    if (inviterCanGrantAdminManage(db, inv.from_openid)) {
      extraScopes.push("admin_manage");
    }

    // create admin
    upsertAdmin(db, {
      openid: requesterOpenid,
      role: inv.target_role,
      scopes: [...(inv.managed_roles || []), "event_audit", ...extraScopes],
      status: "active",
      created_by: inv.from_openid
    });

    // ensure profile exists (simulate wechatId)
    ensureProfile(db, {
      openid: requesterOpenid,
      wechatId: `wx_${requesterOpenid}`
    });
  }

  setDb(db);
  return { ok: true, status: inv.status };
}
