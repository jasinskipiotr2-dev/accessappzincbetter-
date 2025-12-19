// miniprogram/cloud/fake/functions.js
import { dbGet, dbSet } from "./db";

const DEV_OPENID_KEY = "DEV_CURRENT_OPENID";

const ROLE = {
  SUPER: "SUPER_ADMIN",
  SENIOR: "SENIOR_ADMIN",
  ADMIN: "ADMIN",
  USER: "USER"
};

function now() {
  return Date.now();
}

function normalizeScopes(scopes) {
  if (!Array.isArray(scopes)) return [];
  return scopes.map(s => String(s)).filter(Boolean);
}

function upsertAdmin(db, record) {
  db.admin_users = db.admin_users || [];
  const idx = db.admin_users.findIndex(u => u.openid === record.openid);

  const fixed = {
    openid: record.openid,
    role: record.role,
    scopes: normalizeScopes(record.scopes),
    status: record.status || "active",
    created_at: record.created_at || now(),
    created_by: record.created_by || "system"
  };

  if (idx >= 0) {
    // ✅ 修復舊資料：強制把 role/status/scopes 調回正確
    db.admin_users[idx] = {
      ...db.admin_users[idx],
      ...fixed,
      // 保留最早 created_at / created_by（可選）
      created_at: db.admin_users[idx].created_at || fixed.created_at,
      created_by: db.admin_users[idx].created_by || fixed.created_by
    };
  } else {
    db.admin_users.push(fixed);
  }
}

function ensureBootstrap() {
  const db = dbGet();
  db.admin_users = db.admin_users || [];
  db.event_records = db.event_records || [];
  db.templates = db.templates || [];
  db.dev_user_openids = db.dev_user_openids || [];

  // ✅ 確保唯一 SUPER_ADMIN（固定 openid）
  upsertAdmin(db, {
    openid: "fake-super-admin",
    role: ROLE.SUPER,
    scopes: [
      "logistics", "supplier", "visitor",
      "admin_manage", "template_manage",
      "event_view_all", "event_audit"
    ],
    status: "active",
    created_by: "system"
  });

  // ✅ 確保 SENIOR_ADMIN 可登入
  upsertAdmin(db, {
    openid: "fake-senior-admin",
    role: ROLE.SENIOR,
    // 你說：高級管理員可以建立/刪除 ADMIN，所以給 admin_manage
    scopes: [
      "logistics", "supplier", "visitor",
      "admin_manage",
      "template_manage",
      "event_audit"
    ],
    status: "active",
    created_by: "fake-super-admin"
  });

  // ✅ 確保 ADMIN 可登入
  upsertAdmin(db, {
    openid: "fake-admin-logistics",
    role: ROLE.ADMIN,
    // ADMIN 不應有 admin_manage
    scopes: ["logistics", "event_audit"],
    status: "active",
    created_by: "fake-super-admin"
  });

  dbSet(db);

  // default dev identity
  if (!wx.getStorageSync(DEV_OPENID_KEY)) {
    wx.setStorageSync(DEV_OPENID_KEY, "fake-super-admin");
  }
}

function getCurrentOpenid() {
  return wx.getStorageSync(DEV_OPENID_KEY) || ("fake-user-" + now());
}

function findMe(db, openid) {
  return (db.admin_users || []).find(u => u.openid === openid && u.status === "active") || null;
}

function canManageRole(requesterRole, targetRole) {
  if (requesterRole === ROLE.SUPER) {
    return targetRole === ROLE.SENIOR || targetRole === ROLE.ADMIN;
  }
  if (requesterRole === ROLE.SENIOR) {
    return targetRole === ROLE.ADMIN;
  }
  return false;
}

function requireAdmin(db, openid) {
  const me = findMe(db, openid);
  if (!me) throw new Error("Permission denied");
  return me;
}

function requireAdminManage(me) {
  if (!me.scopes || !me.scopes.includes("admin_manage")) {
    throw new Error("Permission denied");
  }
}

export async function fakeCallFunction({ name, data }) {
  ensureBootstrap();
  const db = dbGet();
  const requesterOpenid = getCurrentOpenid(); // current dev identity

  switch (name) {
    case "authLogin": {
      const openid = requesterOpenid;
      const me = findMe(db, openid);

      if (me) {
        return { openid, isAdmin: true, role: me.role, scopes: me.scopes || [] };
      }
      return { openid, isAdmin: false, role: ROLE.USER, scopes: [] };
    }

    // dev helper (optional)
    case "devSetOpenid": {
      const openid = data && data.openid;
      if (!openid) throw new Error("Missing openid");
      wx.setStorageSync(DEV_OPENID_KEY, String(openid));
      return { ok: true, openid: String(openid) };
    }

    // admin management
    case "adminListUsers": {
      const me = requireAdmin(db, requesterOpenid);
      requireAdminManage(me);

      let users = db.admin_users || [];
      if (me.role === ROLE.SENIOR) {
        users = users.filter(u => u.role === ROLE.ADMIN || u.openid === me.openid);
      }
      return { users };
    }

    case "adminCreateUser": {
      const me = requireAdmin(db, requesterOpenid);
      requireAdminManage(me);

      const newUser = (data && data.newUser) || {};
      const targetOpenid = String(newUser.openid || "").trim();
      const targetRole = String(newUser.role || ROLE.ADMIN).trim();
      const targetScopes = normalizeScopes(newUser.scopes);

      if (!targetOpenid) throw new Error("Missing newUser.openid");
      if (targetRole === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be created");
      if (!canManageRole(me.role, targetRole)) throw new Error("Permission denied");
      if ((db.admin_users || []).some(u => u.openid === targetOpenid)) throw new Error("Admin already exists");

      db.admin_users.push({
        openid: targetOpenid,
        role: targetRole,
        scopes: targetScopes,
        status: "active",
        created_at: now(),
        created_by: me.openid
      });
      dbSet(db);
      return { ok: true };
    }

    case "adminDeleteUser": {
      const me = requireAdmin(db, requesterOpenid);
      requireAdminManage(me);
    
      const { openid } = (data || {});
      const targetOpenid = String(openid || "").trim();
      if (!targetOpenid) throw new Error("Missing openid");
    
      const idx = (db.admin_users || []).findIndex(u => u.openid === targetOpenid);
      if (idx < 0) throw new Error("User not found");
    
      const target = db.admin_users[idx];
    
      // Cannot delete SUPER_ADMIN
      if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be deleted");
    
      // Hierarchy check (SUPER can delete SENIOR/ADMIN; SENIOR can delete ADMIN only)
      if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");
    
      // Hard delete
      db.admin_users.splice(idx, 1);
      dbSet(db);
    
      return { ok: true };
    }    

    case "adminSetStatus": {
      const me = requireAdmin(db, requesterOpenid);
      requireAdminManage(me);

      const { openid, status } = (data || {});
      const targetOpenid = String(openid || "").trim();
      const targetStatus = String(status || "").trim();
      if (!targetOpenid) throw new Error("Missing openid");
      if (targetStatus !== "active" && targetStatus !== "disabled") throw new Error("Invalid status");

      const target = (db.admin_users || []).find(u => u.openid === targetOpenid);
      if (!target) throw new Error("User not found");
      if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
      if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

      target.status = targetStatus;
      dbSet(db);
      return { ok: true };
    }

    case "adminUpdateScopes": {
      const me = requireAdmin(db, requesterOpenid);
      requireAdminManage(me);

      const { openid, scopes } = (data || {});
      const targetOpenid = String(openid || "").trim();
      if (!targetOpenid) throw new Error("Missing openid");

      const target = (db.admin_users || []).find(u => u.openid === targetOpenid);
      if (!target) throw new Error("User not found");
      if (target.role === ROLE.SUPER) throw new Error("SUPER_ADMIN cannot be modified");
      if (!canManageRole(me.role, target.role)) throw new Error("Permission denied");

      target.scopes = normalizeScopes(scopes);
      dbSet(db);
      return { ok: true };
    }

    // ✅ NEW: Provide OpenID options for Login DEV dropdown
    case "devListLoginOpenids": {
      // Presets you asked for
      const presets = [
        "fake-super-admin",
        "fake-senior-admin",
        "fake-admin-logistics",
        "fake-user-example"
      ];

      const admins = (db.admin_users || []).map(u => u.openid);
      const users = (db.dev_user_openids || []);

      // Merge + unique + keep presets first
      const set = new Set();
      const merged = [];
      [...presets, ...admins, ...users].forEach(id => {
        const openid = String(id || "").trim();
        if (!openid) return;
        if (set.has(openid)) return;
        set.add(openid);
        merged.push(openid);
      });

      return { openids: merged };
    }

    case "devGenerateUserOpenid": {
      const openid = "fake-user-" + now();
      db.dev_user_openids = db.dev_user_openids || [];
      db.dev_user_openids.unshift(openid);
    
      // optional: keep last 30 users to avoid infinite growth
      db.dev_user_openids = db.dev_user_openids.slice(0, 30);
    
      dbSet(db);
      wx.setStorageSync(DEV_OPENID_KEY, openid);
      return { ok: true, openid };
    }

    case "devDeleteUserOpenid": {
      const { openid } = (data || {});
      const target = String(openid || "").trim();
      if (!target) throw new Error("Missing openid");

      // 只允許刪 fake-user-*
      if (!target.startsWith("fake-user-")) {
        throw new Error("Only fake-user-* can be deleted");
      }

      db.dev_user_openids = db.dev_user_openids || [];

      // 從 fake DB 清單移除
      db.dev_user_openids = db.dev_user_openids.filter(id => String(id) !== target);
      dbSet(db);

      // 如果刪的是目前 DEV_CURRENT_OPENID，切回 super admin
      const current = wx.getStorageSync(DEV_OPENID_KEY);
      if (String(current) === target) {
        wx.setStorageSync(DEV_OPENID_KEY, "fake-super-admin");
      }

      return { ok: true };
    }

    default:
      throw new Error(`Unknown function: ${name}`);
  }
}
