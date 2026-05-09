// cloudfunctions/app/handlers/admin_visitor_analytics.js
const { db: cloudDb, findMe } = require("../db");
const { now, safeStr, safeArr, deriveNamePlate } = require("../utils");
const { requireAdmin, getAllowedRolesForAdmin } = require("../validators");

function getStore(db) {
  return db || cloudDb;
}

function lower(s) {
  return safeStr(s).toLowerCase();
}

function isApproved(st) {
  return st === "entry_approved" || st === "exit_approved";
}

function isRejected(st) {
  return st === "entry_rejected" || st === "exit_rejected";
}

function isPending(st) {
  return st === "entry_pending" || st === "exit_pending" || st === "submitted";
}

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

async function getBasicFormById(db, id) {
  const store = getStore(db);
  const bid = safeStr(id);

  if (!bid) return null;

  try {
    const res = await store.collection("basic_forms").where({ _id: bid }).limit(1).get();

    return (res.data || [])[0] || null;
  } catch (_) {
    return null;
  }
}

async function getLatestBasicFormByOpenid(db) {
  const store = getStore(db);
  const res = await store.collection("basic_forms").limit(1000).get();
  const map = {};

  (res.data || []).forEach((bf) => {
    const oid = safeStr(bf && bf.openid);

    if (!oid) return;

    const ts = Number(bf.updated_at || bf.created_at || 0);
    const prev = map[oid];
    const prevTs = prev ? Number(prev.updated_at || prev.created_at || 0) : 0;

    if (!prev || ts >= prevTs) {
      map[oid] = bf;
    }
  });

  return map;
}

async function getVisitorListMap(db) {
  const store = getStore(db);
  const res = await store.collection("visitor_lists").limit(1000).get();
  const map = {};

  (res.data || []).forEach((r) => {
    const pk = safeStr(r && r.personKey);

    if (!pk) return;

    map[pk] = r;
  });

  return map;
}

async function upsertVisitorList(db, { personKey, listType, reason, actor }) {
  const store = getStore(db);
  const pk = safeStr(personKey);

  if (!pk) throw new Error("Missing personKey");

  const t = safeStr(listType);
  const hit = await store.collection("visitor_lists").where({ personKey: pk }).limit(1).get();
  const current = (hit.data || [])[0] || null;

  if (t === "none") {
    if (current && current._id) {
      await store.collection("visitor_lists").doc(current._id).remove();
    }

    return;
  }

  const fixedType = t === "black" ? "black" : "white";
  const at = now();
  const payload = {
    personKey: pk,
    listType: fixedType,
    reason: safeStr(reason),
    updatedBy: safeStr(actor),
    updatedAt: at
  };

  if (current && current._id) {
    await store.collection("visitor_lists").doc(current._id).update({ data: payload });
  } else {
    await store.collection("visitor_lists").add({ data: payload });
  }
}

async function pushRecord(db, msg, actor) {
  const store = getStore(db);
  const t = now();

  await store.collection("event_records").add({
    data: {
      event_id: "N/A",
      ts: t,
      created_at: t,
      actor: safeStr(actor),
      action: "visitor_analytics",
      msg: safeStr(msg)
    }
  });
}

async function adminVisitorAnalyticsOverview(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const me = requireAdmin(await findMe(db, requesterOpenid));
  const allowedRoles = getAllowedRolesForAdmin(me);

  const rangeKey = safeStr(data && data.range) || "7d";
  const roleKey = safeStr(data && data.role) || "all";
  const statusKey = safeStr(data && data.status) || "all";
  const keyword = safeStr(data && data.keyword);

  const offset = Math.max(0, Number(data && data.offset) || 0);
  const limit = Math.max(1, Math.min(50, Number(data && data.limit) || 10));

  let total = 0;
  let approved = 0;
  let rejected = 0;
  let alerts = 0;

  const basicByOpenid = await getLatestBasicFormByOpenid(db);
  const listMap = await getVisitorListMap(db);

  const { sinceTs, untilTs } = rangeKey === "all"
    ? { sinceTs: 0, untilTs: now() }
    : rangeToWindow(rangeKey);

  const eventsRes = await getStore(db)
    .collection("events")
    .orderBy("updated_at", "desc")
    .limit(1000)
    .get();

  const events = safeArr(eventsRes.data).filter((ev) => allowedRoles.includes(ev.role));
  const agg = {};

  for (const ev of events) {
    const ts = Number(ev.updated_at || ev.created_at || 0);

    if (!ts) continue;
    if (rangeKey !== "all" && (ts < sinceTs || ts > untilTs)) continue;

    const role = safeStr(ev.role);

    if (roleKey !== "all" && role !== roleKey) continue;

    const st = safeStr(ev.status);

    if (statusKey === "approved" && !isApproved(st)) continue;
    if (statusKey === "rejected" && !isRejected(st)) continue;
    if (statusKey === "pending" && !isPending(st)) continue;

    total += 1;

    if (isApproved(st)) approved += 1;
    if (isRejected(st)) rejected += 1;

    const oid = safeStr(ev.openid);
    const bf = await getBasicFormById(db, ev.basicFormId) || basicByOpenid[oid] || null;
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

      if (!ok) continue;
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
  }

  Object.values(agg).forEach((it) => {
    if (Number(it.rejected || 0) >= 3) {
      alerts += 1;
    }
  });

  const all = Object.values(agg).sort((a, b) => Number(b.lastSeenTs) - Number(a.lastSeenTs));
  const totalItems = all.length;
  const page = all.slice(offset, offset + limit);
  const nextOffset = offset + page.length;
  const hasMore = nextOffset < totalItems;

  return {
    ok: true,
    kpi: {
      total,
      approved,
      rejected,
      alerts
    },
    items: page,
    itemsTotal: totalItems,
    itemsHasMore: hasMore
  };
}

async function adminVisitorAnalyticsGetProfile(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const me = requireAdmin(await findMe(db, requesterOpenid));
  const allowedRoles = getAllowedRolesForAdmin(me);

  const personKey = safeStr(data && data.personKey);

  if (!personKey) throw new Error("Missing personKey");

  const offset = Math.max(0, Number(data && data.offset) || 0);
  const limit = Math.max(1, Math.min(50, Number(data && data.limit) || 10));

  const basicByOpenid = await getLatestBasicFormByOpenid(db);
  const listMap = await getVisitorListMap(db);

  const eventsRes = await getStore(db)
    .collection("events")
    .orderBy("updated_at", "desc")
    .limit(1000)
    .get();

  const allEvents = safeArr(eventsRes.data).filter((ev) => allowedRoles.includes(ev.role));
  const related = allEvents.filter((ev) => safeStr(resolvePersonKey(ev)) === personKey);

  let lastSeenTs = 0;
  let personName = "Unknown";
  let plateNumber = "No plate";

  for (const ev of related) {
    const ts = Number(ev.updated_at || ev.created_at || ev.ts || 0);

    if (ts > lastSeenTs) {
      lastSeenTs = ts;

      const role = safeStr(ev.role);
      const bf = await getBasicFormById(db, ev.basicFormId) || basicByOpenid[safeStr(ev.openid)] || null;
      const { name, plate } = deriveNamePlate(role, (bf && bf.form) || {});

      personName = safeStr(ev.personName) || safeStr(ev.denorm_name) || name || personName;
      plateNumber = safeStr(ev.plateNumber) || safeStr(ev.denorm_plate) || plate || plateNumber;
    }
  }

  const totalByUser = related.length;
  const totalByPlate = related.filter((x) => safeStr(x.plateNumber || x.denorm_plate)).length;
  const rejectedCount = related.filter((x) => isRejected(safeStr(x.status))).length;

  const recRes = await getStore(db)
    .collection("event_records")
    .orderBy("ts", "desc")
    .limit(500)
    .get();

  const auditTrail = safeArr(recRes.data)
    .filter((r) => safeStr(r.msg).includes(personKey))
    .sort((a, b) => Number(b.ts || b.created_at || 0) - Number(a.ts || a.created_at || 0))
    .slice(0, 50)
    .map((r) => ({
      ts: Number(r.ts || r.created_at || 0),
      msg: safeStr(r.msg || r.action)
    }));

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

  const totalEvents = sorted.length;
  const page = [];

  for (const ev of sorted.slice(offset, offset + limit)) {
    const role = safeStr(ev.role);
    const bf = await getBasicFormById(db, ev.basicFormId) || basicByOpenid[safeStr(ev.openid)] || null;
    const form = (bf && bf.form) || {};
    const { name, plate } = deriveNamePlate(role, form);

    const plateNumberCurrent = safeStr(ev.plateNumber) || safeStr(ev.denorm_plate) || plate || "No plate";
    const phoneNumber = pickPhoneFromForm(form);
    const personNameCurrent = safeStr(ev.personName) || safeStr(ev.denorm_name) || name || "Unknown";

    page.push({
      _id: safeStr(ev._id),
      role,
      personName: personNameCurrent,
      phoneNumber,
      plateNumber: plateNumberCurrent,
      status: safeStr(ev.status),
      statusText: safeStr(ev.status),
      ts: Number(ev.updated_at || ev.created_at || ev.ts || 0)
    });
  }

  const nextOffset = offset + page.length;
  const hasMore = nextOffset < totalEvents;

  return {
    ok: true,
    profile,
    history: {
      totalByUser,
      totalByPlate,
      rejectedCount,
      auditTrail
    },
    events: page,
    eventsTotal: totalEvents,
    eventsHasMore: hasMore
  };
}

async function adminVisitorAnalyticsSetListStatus(ctx) {
  const { db, data, requesterOpenid } = ctx;

  requireAdmin(await findMe(db, requesterOpenid));

  const personKey = safeStr(data && data.personKey);
  const listType = safeStr(data && data.listType);
  const reason = safeStr(data && data.reason);

  await upsertVisitorList(db, {
    personKey,
    listType,
    reason,
    actor: requesterOpenid
  });

  await pushRecord(
    db,
    `VISITOR_LIST ${personKey} -> ${listType}${reason ? ` (${reason})` : ""}`,
    requesterOpenid
  );

  return { ok: true };
}

module.exports = {
  adminVisitorAnalyticsOverview,
  adminVisitorAnalyticsGetProfile,
  adminVisitorAnalyticsSetListStatus
};