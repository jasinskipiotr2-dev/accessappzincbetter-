// miniprogram/cloud/fake/handlers/admin_invites.js
import { ROLE } from "../constants";
import {
  now,
  requireAdmin,
  requireAdminManage,
  canManageRole,
  isSubsetRoles,
  getProfileByWechatId,
  getPendingInvitesForOpenid,
  upsertAdmin,
  managedRolesFromScopes,
  ensureProfile
} from "../utils";
import { genId } from "../db";

export async function adminInviteCreate(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const me = requireAdmin(db, requesterOpenid);
  requireAdminManage(me);

  const payload = data || {};
  const to_wechatId = String(payload.to_wechatId || "").trim();
  const target_role = String(payload.target_role || "").trim();
  const managed_roles = Array.isArray(payload.managed_roles) ? payload.managed_roles.map(String) : [];

  if (!to_wechatId) throw new Error("Missing to_wechatId");
  if (!target_role) throw new Error("Missing target_role");
  if (target_role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be invited");
  if (!canManageRole(me.role, target_role)) throw new Error("Permission denied");
  if (!isSubsetRoles(managed_roles, me.scopes || [])) throw new Error("managed_roles must be a subset of your scopes");
  if (managed_roles.length === 0) throw new Error("managed_roles is required");

  const p = getProfileByWechatId(db, to_wechatId);
  if (!p) throw new Error("WechatId not found in fake profiles (login once with that user first)");

  const to_openid = p.openid;

  // cannot invite someone already admin (active)
  const exists = (db.admin_users || []).some(u => u && u.openid === to_openid && u.status === "active");
  if (exists) throw new Error("This user is already an admin");

  // avoid duplicate pending invite
  const dup = (db.admin_invites || []).some(inv =>
    inv &&
    inv.status === "pending" &&
    inv.to_openid === to_openid
  );
  if (dup) throw new Error("There is already a pending invite for this user");

  db.admin_invites = db.admin_invites || [];
  db.admin_invites.unshift({
    _id: genId("inv"),
    created_at: now(),
    updated_at: now(),
    from_openid: me.openid,
    to_wechatId,
    to_openid,
    target_role,
    managed_roles,
    status: "pending",
    responded_at: 0
  });

  setDb(db);
  return { ok: true };
}

export async function inviteInboxList(ctx) {
  const { db, requesterOpenid } = ctx;

  // any user can check inbox
  const invites = getPendingInvitesForOpenid(db, requesterOpenid).map(inv => ({
    _id: inv._id,
    from_openid: inv.from_openid,
    to_wechatId: inv.to_wechatId,
    target_role: inv.target_role,
    managed_roles: inv.managed_roles,
    created_at: inv.created_at
  }));

  // newest first
  invites.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  return { ok: true, invites };
}

export async function inviteRespond(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const payload = data || {};
  const inviteId = String(payload.inviteId || "").trim();
  const decision = String(payload.decision || "").trim(); // accept | reject

  if (!inviteId) throw new Error("Missing inviteId");
  if (!(decision === "accept" || decision === "reject")) throw new Error("Invalid decision");

  const inv = (db.admin_invites || []).find(x => x && x._id === inviteId);
  if (!inv) throw new Error("Invite not found");

  if (inv.status !== "pending") throw new Error("Invite is not pending");
  if (String(inv.to_openid || "") !== String(requesterOpenid || "")) throw new Error("Permission denied");

  inv.updated_at = now();
  inv.responded_at = now();
  inv.status = decision === "accept" ? "accepted" : "rejected";

  if (decision === "accept") {
    // create admin
    upsertAdmin(db, {
      openid: requesterOpenid,
      role: inv.target_role,
      scopes: [...inv.managed_roles, "event_audit"], // keep your existing behavior: admins have event_audit
      status: "active",
      created_by: inv.from_openid
    });

    // ensure profile exists (should already)
    ensureProfile(db, { openid: requesterOpenid, wechatId: inv.to_wechatId });
  }

  setDb(db);
  return { ok: true, status: inv.status };
}
