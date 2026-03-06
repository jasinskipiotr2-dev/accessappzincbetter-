// cloudfunctions/app/handlers/admin_audit_analytics.js
const { db, now } = require("../bootstrap");
const { requireAdmin } = require("../validators");
const { findMe } = require("../db");

function safeStr(x) { return String(x || "").trim(); }
function safeArr(x) { return Array.isArray(x) ? x : []; }
function lower(x) { return safeStr(x).toLowerCase(); }

function hasAuditAccess(role) {
  const r = safeStr(role);
  return r === "SUPER_ADMIN" || r === "SENIOR_ADMIN";
}

function rangeToWindow(rangeKey) {
  const key = safeStr(rangeKey) || "7d";
  const day = 24 * 3600 * 1000;
  const untilTs = now();

  if (key === "all") return { sinceTs: 0, untilTs };
  if (key === "today") return { sinceTs: untilTs - day, untilTs };
  if (key === "30d") return { sinceTs: untilTs - 30 * day, untilTs };
  return { sinceTs: untilTs - 7 * day, untilTs };
}

async function listAll(coll, where = {}) {
  if (!coll) return [];
  if (typeof coll.where === "function") {
    const res = await coll.where(where).get();
    return safeArr(res && res.data);
  }
  const res = await coll.get();
  return safeArr(res && res.data);
}

async function getAdminMap(db) {
  const rows = await listAll(db.collection("admin_users"));
  const map = {};
  rows.forEach((x) => {
    const oid = safeStr(x && x.openid);
    if (!oid) return;
    map[oid] = x;
  });
  return map;
}

async function getProfileMap(db) {
  const rows = await listAll(db.collection("user_profiles"));
  const map = {};
  rows.forEach((x) => {
    const oid = safeStr(x && x.openid);
    if (!oid) return;
    map[oid] = x;
  });
  return map;
}

async function getEventsMap(db) {
  const rows = await listAll(db.collection("events"));
  const map = {};
  rows.forEach((x) => {
    const id = safeStr(x && x._id);
    if (!id) return;
    map[id] = x;
  });
  return map;
}

function pickAdminName(admin, profile, openid) {
  return (
    safeStr(admin && (admin.wechatId || admin.name || admin.nickname)) ||
    safeStr(profile && (profile.wechatId || profile.name || profile.nickname)) ||
    safeStr(openid) ||
    "Unknown"
  );
}

function pickManagedRoles(admin) {
  const arr = Array.isArray(admin && admin.managed_roles) ? admin.managed_roles : [];
  return arr.map((x) => safeStr(x)).filter(Boolean);
}

function deriveScene(record, event) {
  const msg = lower(record && record.msg);
  const evStatus = lower(event && event.status);

  if (msg.includes("exit_")) return "exit";
  if (msg.includes("entry_")) return "entry";
  if (evStatus.includes("exit_")) return "exit";
  if (evStatus.includes("entry_")) return "entry";
  return "unknown";
}

function deriveDecision(record) {
  const act = safeStr(record && record.action).toLowerCase();
  if (act === "approve") return "approve";
  if (act === "reject") return "reject";
  return "unknown";
}

function isAuditReviewRecord(record) {
  const act = safeStr(record && record.action).toLowerCase();
  return act === "approve" || act === "reject";
}

function matchKeyword(summary, keyword) {
  const kw = lower(keyword);
  if (!kw) return true;

  const hay = lower([
    summary.adminName,
    summary.wechatId,
    summary.openid,
    summary.role,
    (summary.managedRoles || []).join(" ")
  ].join(" | "));

  return hay.includes(kw);
}

function matchRecordKeyword(rec, keyword) {
  const kw = lower(keyword);
  if (!kw) return true;

  const hay = lower([
    rec.adminName,
    rec.wechatId,
    rec.openid,
    rec.role,
    rec.eventId,
    rec.personName,
    rec.plateNumber,
    rec.targetRole,
    rec.msg
  ].join(" | "));

  return hay.includes(kw);
}

function buildAuditRecord(raw, adminMap, profileMap, eventsMap) {
  const actor = safeStr(raw && raw.actor);
  const eventId = safeStr(raw && raw.event_id);
  const event = eventsMap[eventId] || null;
  const admin = adminMap[actor] || null;
  const profile = profileMap[actor] || null;

  const decision = deriveDecision(raw);
  const scene = deriveScene(raw, event);
  const adminRole = safeStr(admin && admin.role) || "ADMIN";

  return {
    _id: safeStr(raw && raw._id),
    ts: Number(raw && (raw.ts || raw.created_at || 0)),
    openid: actor,
    adminName: pickAdminName(admin, profile, actor),
    wechatId: safeStr(admin && admin.wechatId) || safeStr(profile && profile.wechatId) || "",
    role: adminRole,
    managedRoles: pickManagedRoles(admin),

    eventId,
    scene,
    decision,
    targetRole: safeStr(event && event.role),
    personName: safeStr(event && (event.personName || event.denorm_name)) || "Unknown",
    plateNumber: safeStr(event && (event.plateNumber || event.denorm_plate || event.plate)) || "No plate",
    status: safeStr(event && event.status),
    msg: safeStr(raw && raw.msg) || `${decision.toUpperCase()} ${scene}`
  };
}

async function buildFilteredRecords(db, data) {
  const adminMap = await getAdminMap(db);
  const profileMap = await getProfileMap(db);
  const eventsMap = await getEventsMap(db);

  const rangeKey = safeStr(data && data.range) || "7d";
  const adminRoleKey = safeStr(data && data.adminRole) || "all";
  const sceneKey = safeStr(data && data.scene) || "all";
  const decisionKey = safeStr(data && data.decision) || "all";
  const keyword = safeStr(data && data.keyword);

  const { sinceTs, untilTs } = rangeKey === "all"
    ? { sinceTs: 0, untilTs: now() }
    : rangeToWindow(rangeKey);

  const rawRecords = await listAll(db.collection("event_records"));

  return rawRecords
    .filter((r) => r && isAuditReviewRecord(r))
    .map((r) => buildAuditRecord(r, adminMap, profileMap, eventsMap))
    .filter((r) => !!r.openid)
    .filter((r) => !!r.ts)
    .filter((r) => rangeKey === "all" ? true : (r.ts >= sinceTs && r.ts <= untilTs))
    .filter((r) => adminRoleKey === "all" ? true : r.role === adminRoleKey)
    .filter((r) => sceneKey === "all" ? true : r.scene === sceneKey)
    .filter((r) => decisionKey === "all" ? true : r.decision === decisionKey)
    .filter((r) => matchRecordKeyword(r, keyword))
    .sort((a, b) => Number(b.ts) - Number(a.ts));
}

async function adminAuditAnalyticsOverview({ openid, data }) {
  const me = requireAdmin(await findMe(openid));
  if (!hasAuditAccess(me.role)) throw new Error("Permission denied");

  const offset = Math.max(0, Number(data && data.offset) || 0);
  const limit = Math.max(1, Math.min(50, Number(data && data.limit) || 10));

  const records = await buildFilteredRecords(db, data);

  let entryApproved = 0;
  let entryRejected = 0;
  let exitApproved = 0;
  let exitRejected = 0;

  const agg = {};
  const activeSet = new Set();

  records.forEach((r) => {
    activeSet.add(r.openid);

    if (!agg[r.openid]) {
      agg[r.openid] = {
        openid: r.openid,
        adminName: r.adminName,
        wechatId: r.wechatId,
        role: r.role,
        managedRoles: r.managedRoles || [],
        totalReviews: 0,
        approvedCount: 0,
        rejectedCount: 0,
        entryApproved: 0,
        entryRejected: 0,
        exitApproved: 0,
        exitRejected: 0,
        lastActionTs: 0
      };
    }

    const it = agg[r.openid];
    it.totalReviews += 1;
    if (r.decision === "approve") it.approvedCount += 1;
    if (r.decision === "reject") it.rejectedCount += 1;

    if (r.scene === "entry" && r.decision === "approve") {
      it.entryApproved += 1;
      entryApproved += 1;
    }
    if (r.scene === "entry" && r.decision === "reject") {
      it.entryRejected += 1;
      entryRejected += 1;
    }
    if (r.scene === "exit" && r.decision === "approve") {
      it.exitApproved += 1;
      exitApproved += 1;
    }
    if (r.scene === "exit" && r.decision === "reject") {
      it.exitRejected += 1;
      exitRejected += 1;
    }

    if (r.ts > it.lastActionTs) it.lastActionTs = r.ts;
  });

  const all = Object.values(agg)
    .filter((x) => matchKeyword(x, data && data.keyword))
    .map((x) => ({
      ...x,
      rejectRate: x.totalReviews > 0
        ? Math.round((x.rejectedCount / x.totalReviews) * 1000) / 10
        : 0
    }))
    .sort((a, b) => {
      if (Number(b.totalReviews) !== Number(a.totalReviews)) {
        return Number(b.totalReviews) - Number(a.totalReviews);
      }
      return Number(b.lastActionTs) - Number(a.lastActionTs);
    });

  const itemsTotal = all.length;
  const items = all.slice(offset, offset + limit);
  const nextOffset = offset + items.length;
  const itemsHasMore = nextOffset < itemsTotal;

  return {
    ok: true,
    kpi: {
      totalReviews: records.length,
      entryApproved,
      entryRejected,
      exitApproved,
      exitRejected,
      activeAdmins: activeSet.size
    },
    items,
    itemsTotal,
    itemsHasMore
  };
}

async function adminAuditAnalyticsGetDetail({ openid, data }) {
  const me = requireAdmin(await findMe(openid));
  if (!hasAuditAccess(me.role)) throw new Error("Permission denied");

  const targetOpenid = safeStr(data && data.openid);
  if (!targetOpenid) throw new Error("Missing openid");

  const offset = Math.max(0, Number(data && data.offset) || 0);
  const limit = Math.max(1, Math.min(50, Number(data && data.limit) || 10));

  const adminMap = await getAdminMap(db);
  const profileMap = await getProfileMap(db);

  const admin = adminMap[targetOpenid] || null;
  const profileRaw = profileMap[targetOpenid] || null;
  const allRecords = (await buildFilteredRecords(db, data)).filter((r) => r.openid === targetOpenid);

  let entryApproved = 0;
  let entryRejected = 0;
  let exitApproved = 0;
  let exitRejected = 0;

  allRecords.forEach((r) => {
    if (r.scene === "entry" && r.decision === "approve") entryApproved += 1;
    if (r.scene === "entry" && r.decision === "reject") entryRejected += 1;
    if (r.scene === "exit" && r.decision === "approve") exitApproved += 1;
    if (r.scene === "exit" && r.decision === "reject") exitRejected += 1;
  });

  const recordsTotal = allRecords.length;
  const records = allRecords.slice(offset, offset + limit);
  const nextOffset = offset + records.length;
  const recordsHasMore = nextOffset < recordsTotal;

  const profile = {
    openid: targetOpenid,
    adminName: pickAdminName(admin, profileRaw, targetOpenid),
    wechatId: safeStr(admin && admin.wechatId) || safeStr(profileRaw && profileRaw.wechatId) || "",
    role: safeStr(admin && admin.role) || "ADMIN",
    managedRoles: pickManagedRoles(admin),
    lastActionTs: allRecords.length > 0 ? Number(allRecords[0].ts || 0) : 0
  };

  return {
    ok: true,
    profile,
    kpi: {
      totalReviews: recordsTotal,
      approvedCount: entryApproved + exitApproved,
      rejectedCount: entryRejected + exitRejected,
      entryApproved,
      entryRejected,
      exitApproved,
      exitRejected
    },
    records,
    recordsTotal,
    recordsHasMore
  };
}

module.exports = {
  adminAuditAnalyticsOverview,
  adminAuditAnalyticsGetDetail
};