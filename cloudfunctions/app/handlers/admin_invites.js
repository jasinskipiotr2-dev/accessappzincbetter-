// cloudfunctions/app/handlers/admin_invites.js
const { db, now } = require("../bootstrap");
const { requireAdmin, requireAdminManage, canManageRoleForInvite, isSubsetRoles } = require("../validators");
const { normalizeManagedRoles, normalizeCode, genInviteCode } = require("../utils");
const { findMe, inviterCanGrantAdminManage, upsertAdmin, ensureProfile } = require("../db");

async function adminInviteCreate({ openid, data }) {
  const me = requireAdmin(await findMe(openid));
  requireAdminManage(me);

  const payload = data || {};
  const target_role = String(payload.target_role || "").trim();
  const managed_roles_raw = Array.isArray(payload.managed_roles) ? payload.managed_roles.map(String) : [];

  if (!target_role) throw new Error("Missing target_role");
  if (!canManageRoleForInvite(me, target_role)) throw new Error("Permission denied");

  const managed_roles = normalizeManagedRoles(managed_roles_raw);
  if (managed_roles.length === 0) throw new Error("managed_roles is required");

  // 必須是我的 scopes 子集合（與 fake 一致）
  if (!isSubsetRoles(managed_roles, me.scopes || [])) {
    throw new Error("managed_roles must be a subset of your scopes");
  }

  // generate unique code (best effort)
  let invite_code = "";
  for (let i = 0; i < 5; i++) {
    const c = genInviteCode();
    const dup = await db
      .collection("admin_invites")
      .where({ invite_code: normalizeCode(c), status: "pending" })
      .limit(1)
      .get();
    if (!dup.data || dup.data.length === 0) {
      invite_code = normalizeCode(c);
      break;
    }
  }
  if (!invite_code) throw new Error("Failed to generate invite code");

  const t = now();

  await db.collection("admin_invites").add({
    data: {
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
    }
  });

  const path = `/pages/admin_invite_accept/admin_invite_accept?ic=${invite_code}`;
  return { ok: true, invite_code, path };
}

async function inviteGetByCode({ data }) {
  const payload = data || {};
  const invite_code = normalizeCode(payload.invite_code);
  if (!invite_code) throw new Error("Missing invite_code");

  const q = await db.collection("admin_invites").where({ invite_code }).limit(1).get();
  const inv = (q.data && q.data[0]) || null;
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
      managed_roles: Array.isArray(inv.managed_roles) ? inv.managed_roles : [],
      created_at: inv.created_at
    }
  };
}

async function inviteRedeemCode({ openid, data }) {
  const payload = data || {};
  const invite_code = normalizeCode(payload.invite_code);
  const decision = String(payload.decision || "").trim(); // accept | reject

  if (!invite_code) throw new Error("Missing invite_code");
  if (!(decision === "accept" || decision === "reject")) throw new Error("Invalid decision");

  const q = await db.collection("admin_invites").where({ invite_code }).limit(1).get();
  const inv = (q.data && q.data[0]) || null;
  if (!inv) throw new Error("Invite not found");
  if (inv.status !== "pending") throw new Error("Invite already used");
  if (inv.expires_at && now() > inv.expires_at) throw new Error("Invite expired");

  const t = now();

  await db.collection("admin_invites").doc(inv._id).update({
    data: {
      updated_at: t,
      responded_at: t,
      redeemed_by: String(openid || ""),
      redeemed_at: t,
      status: decision === "accept" ? "accepted" : "rejected"
    }
  });

  if (decision === "accept") {
    const managed_roles = normalizeManagedRoles(inv.managed_roles || []);
    if (managed_roles.length === 0) throw new Error("Invite managed_roles invalid");

    const extraScopes = [];
    if (await inviterCanGrantAdminManage(inv.from_openid)) {
      extraScopes.push("admin_manage");
    }

    await upsertAdmin({
      openid,
      role: inv.target_role,
      managed_roles, // ✅ MUST
      scopes: ["event_audit", ...extraScopes],
      status: "active",
      created_by: inv.from_openid
    });

    await ensureProfile({ openid, wechatId: `wx_${openid}` });
  }

  return { ok: true, status: decision === "accept" ? "accepted" : "rejected" };
}

module.exports = {
  adminInviteCreate,
  inviteGetByCode,
  inviteRedeemCode
};
