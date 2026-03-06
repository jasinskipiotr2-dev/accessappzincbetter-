// miniprogram/cloud/fake/handlers/admin_visitor_analytics.js
import { now, requireAdmin, deriveNamePlate } from "../utils";

// -------------------------
// helpers
// -------------------------
function safeStr(x) { return String(x || "").trim(); }
function safeArr(x) { return Array.isArray(x) ? x : []; }
function lower(s) { return safeStr(s).toLowerCase(); }

function isApproved(st) { return st === "entry_approved" || st === "exit_approved"; }
function isRejected(st) { return st === "entry_rejected" || st === "exit_rejected"; }
function isPending(st) { return st === "entry_pending" || st === "exit_pending" || st === "submitted"; }

function matchKeyword(target, kw) {
  const k = lower(kw);
  if (!k) return true;
  return lower(target).includes(k);
}

function rangeToWindow(rangeKey) {
  const key = safeStr(rangeKey) || "7d";
  const day = 24 * 3600 * 1000;
  const ms = key === "today" ? day : key === "30d" ? 30 * day : 7 * day;
  const untilTs = now();
  const sinceTs = untilTs - ms;
  return { sinceTs, untilTs };
}

function resolvePersonKey(ev) {
  return safeStr(ev.openid) || safeStr(ev._openid) || "unknown";
}

function pickPhoneFromForm(form) {
  const f = form || {};
  return safeStr(f.phone || f.mobile || f.tel);
}

function getBasicFormById(db, id) {
  const bid = safeStr(id);
  if (!bid) return null;
  return safeArr(db.basic_forms).find((x) => x && safeStr(x._id) === bid) || null;
}

function getLatestBasicFormByOpenid(db) {
  const map = {};
  safeArr(db.basic_forms).forEach((bf) => {
    const oid = safeStr(bf.openid);
    if (!oid) return;

    const ts = Number(bf.updated_at || bf.created_at || 0);
    const prev = map[oid];
    const prevTs = prev ? Number(prev.updated_at || prev.created_at || 0) : 0;
    if (!prev || ts >= prevTs) map[oid] = bf;
  });
  return map;
}

function getVisitorListMap(db) {
  const map = {};
  safeArr(db.visitor_lists).forEach((r) => {
    const pk = safeStr(r.personKey);
    if (!pk) return;
    map[pk] = r;
  });
  return map;
}

function upsertVisitorList(db, { personKey, listType, reason, actor }) {
  db.visitor_lists = db.visitor_lists || [];
  const pk = safeStr(personKey);
  if (!pk) throw new Error("Missing personKey");

  const t = safeStr(listType);

  if (t === "none") {
    db.visitor_lists = safeArr(db.visitor_lists).filter((x) => safeStr(x.personKey) !== pk);
    return;
  }

  const fixedType = t === "black" ? "black" : "white";
  const at = now();

  const idx = safeArr(db.visitor_lists).findIndex((x) => safeStr(x.personKey) === pk);
  const next = {
    _id: (idx >= 0 && db.visitor_lists[idx]._id) ? db.visitor_lists[idx]._id : `vl_${at}_${Math.random().toString(36).slice(2, 8)}`,
    personKey: pk,
    listType: fixedType,
    reason: safeStr(reason),
    updatedBy: safeStr(actor),
    updatedAt: at
  };

  if (idx >= 0) db.visitor_lists[idx] = { ...db.visitor_lists[idx], ...next };
  else db.visitor_lists.unshift(next);

  db.visitor_lists = db.visitor_lists.slice(0, 500);
}

function pushRecord(db, msg, actor) {
  db.event_records = db.event_records || [];
  db.event_records.unshift({
    _id: `er_${now()}_${Math.random().toString(36).slice(2, 8)}`,
    event_id: "N/A",
    ts: now(),
    created_at: now(),
    actor: safeStr(actor),
    action: "visitor_analytics",
    msg: safeStr(msg)
  });
  db.event_records = db.event_records.slice(0, 500);
}

// -------------------------
// routes
// -------------------------

export async function adminVisitorAnalyticsOverview(ctx) {
  const { db, data, requesterOpenid } = ctx;
  requireAdmin(db, requesterOpenid);

  const rangeKey = safeStr(data && data.range) || "7d";
  const roleKey = safeStr(data && data.role) || "all";
  const statusKey = safeStr(data && data.status) || "all";
  const keyword = safeStr(data && data.keyword);

  const offset = Math.max(0, Number(data && data.offset) || 0);
  const limit = Math.max(1, Math.min(50, Number(data && data.limit) || 10));

  let total = 0, approved = 0, rejected = 0, alerts = 0;

  const basicByOpenid = getLatestBasicFormByOpenid(db);
  const listMap = getVisitorListMap(db);

  const { sinceTs, untilTs } = (rangeKey === "all")
    ? { sinceTs: 0, untilTs: now() }
    : rangeToWindow(rangeKey);

  const agg = {};
  const events = safeArr(db.events);

  events.forEach((ev) => {
    const ts = Number(ev.updated_at || ev.created_at || 0);
    if (!ts) return;
    if (rangeKey !== "all" && (ts < sinceTs || ts > untilTs)) return;

    const role = safeStr(ev.role);
    if (roleKey !== "all" && role !== roleKey) return;

    const st = safeStr(ev.status);
    if (statusKey === "approved" && !isApproved(st)) return;
    if (statusKey === "rejected" && !isRejected(st)) return;
    if (statusKey === "pending" && !isPending(st)) return;

    total += 1;
    if (isApproved(st)) approved += 1;
    if (isRejected(st)) rejected += 1;

    const oid = safeStr(ev.openid);
    const bf = getBasicFormById(db, ev.basicFormId) || basicByOpenid[oid] || null;
    const form = (bf && bf.form) || {};

    const { name, plate } = deriveNamePlate(role, form);
    const phoneNumber = pickPhoneFromForm(form);
    const personName = safeStr(ev.personName) || safeStr(ev.denorm_name) || name || "Unknown";
    const plateNumber = safeStr(ev.plateNumber) || safeStr(ev.denorm_plate) || plate || "No plate";
    const personKey = resolvePersonKey(ev);

    if (keyword) {
      const ok =
        matchKeyword(personName, keyword) ||
        matchKeyword(phoneNumber, keyword) ||
        matchKeyword(plateNumber, keyword) ||
        matchKeyword(personKey, keyword);
      if (!ok) return;
    }

    if (!agg[personKey]) {
      const lr0 = listMap[personKey] || null;
      const ls0 = lr0 ? safeStr(lr0.listType) : "";
      const rs0 = lr0 ? safeStr(lr0.reason) : "";
      if (ls0 === "black") alerts += 1;

      agg[personKey] = {
        personKey,
        personName,
        phoneNumber: phoneNumber || "",
        plateNumber,
        total: 0,
        approved: 0,
        rejected: 0,
        lastSeenTs: 0,
        listStatus: ls0,
        listReason: rs0
      };
    }

    const it = agg[personKey];
    it.total += 1;
    if (isApproved(st)) it.approved += 1;
    if (isRejected(st)) it.rejected += 1;

    if (ts > it.lastSeenTs) {
      it.lastSeenTs = ts;
      it.personName = personName;
      it.phoneNumber = phoneNumber || "";
      it.plateNumber = plateNumber;
    }

    if (it.rejected >= 3) alerts += 1;
  });

  const all = Object.values(agg).sort((a, b) => Number(b.lastSeenTs) - Number(a.lastSeenTs));
  const totalItems = all.length;
  const page = all.slice(offset, offset + limit);
  const nextOffset = offset + page.length;
  const hasMore = nextOffset < totalItems;

  return {
    ok: true,
    kpi: { total, approved, rejected, alerts },
    items: page,
    itemsTotal: totalItems,
    itemsHasMore: hasMore
  };
}

export async function adminVisitorAnalyticsGetProfile(ctx) {
  const { db, data, requesterOpenid } = ctx;
  requireAdmin(db, requesterOpenid);

  const personKey = safeStr(data && data.personKey);
  if (!personKey) throw new Error("Missing personKey");

  const offset = Math.max(0, Number(data && data.offset) || 0);
  const limit = Math.max(1, Math.min(50, Number(data && data.limit) || 10));

  const basicByOpenid = getLatestBasicFormByOpenid(db);
  const listMap = getVisitorListMap(db);

  const related = safeArr(db.events).filter((ev) => {
    const pk = resolvePersonKey(ev);
    return safeStr(pk) === personKey;
  });

  let lastSeenTs = 0;
  let personName = "Unknown";
  let plateNumber = "No plate";

  related.forEach((ev) => {
    const ts = Number(ev.updated_at || ev.created_at || ev.ts || 0);
    if (ts > lastSeenTs) {
      lastSeenTs = ts;

      const role = safeStr(ev.role);
      const bf = getBasicFormById(db, ev.basicFormId) || basicByOpenid[safeStr(ev.openid)] || null;
      const { name, plate } = deriveNamePlate(role, (bf && bf.form) || {});

      personName = safeStr(ev.personName) || safeStr(ev.denorm_name) || name || personName;
      plateNumber = safeStr(ev.plateNumber) || safeStr(ev.denorm_plate) || plate || plateNumber;
    }
  });

  const totalByUser = related.length;
  const totalByPlate = related.filter((x) => safeStr(x.plateNumber || x.denorm_plate)).length;
  const rejectedCount = related.filter((x) => isRejected(safeStr(x.status))).length;

  const auditTrail = safeArr(db.event_records)
    .filter((r) => safeStr(r.msg).includes(personKey))
    .sort((a, b) => Number(b.ts || b.created_at || 0) - Number(a.ts || a.created_at || 0))
    .slice(0, 50)
    .map((r) => ({ ts: Number(r.ts || r.created_at || 0), msg: safeStr(r.msg || r.action) }));

  const lr = listMap[personKey] || null;

  const profile = {
    personKey,
    personName,
    plateNumber,
    lastSeenTs,
    listStatus: lr ? safeStr(lr.listType) : "",
    listReason: lr ? safeStr(lr.reason) : ""
  };

  const sorted = related
    .slice()
    .sort((a, b) => Number(b.updated_at || b.created_at || b.ts || 0) - Number(a.updated_at || a.created_at || a.ts || 0));

  const total = sorted.length;
  const page = sorted.slice(offset, offset + limit).map((ev) => {
    const role = safeStr(ev.role);
    const bf = getBasicFormById(db, ev.basicFormId) || basicByOpenid[safeStr(ev.openid)] || null;
    const form = (bf && bf.form) || {};
    const { name, plate } = deriveNamePlate(role, form);
    const plateNumber = safeStr(ev.plateNumber) || safeStr(ev.denorm_plate) || plate || "No plate";
    const phoneNumber = pickPhoneFromForm(form);
    const personName = safeStr(ev.personName) || safeStr(ev.denorm_name) || name || "Unknown";

    return {
      _id: safeStr(ev._id),
      role,
      personName,
      phoneNumber,
      plateNumber,
      status: safeStr(ev.status),
      statusText: safeStr(ev.status),
      ts: Number(ev.updated_at || ev.created_at || ev.ts || 0)
    };
  });

  const nextOffset = offset + page.length;
  const hasMore = nextOffset < total;

  return {
    ok: true,
    profile,
    history: { totalByUser, totalByPlate, rejectedCount, auditTrail },
    events: page,
    eventsTotal: total,
    eventsHasMore: hasMore
  };
}

export async function adminVisitorAnalyticsSetListStatus(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  requireAdmin(db, requesterOpenid);

  const personKey = safeStr(data && data.personKey);
  const listType = safeStr(data && data.listType);
  const reason = safeStr(data && data.reason);

  upsertVisitorList(db, { personKey, listType, reason, actor: requesterOpenid });
  pushRecord(db, `VISITOR_LIST ${personKey} -> ${listType}${reason ? ` (${reason})` : ""}`, requesterOpenid);

  setDb(db);
  return { ok: true };
}