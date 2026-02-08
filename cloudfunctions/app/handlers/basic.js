// cloudfunctions/app/handlers/basic.js
const { db, now } = require("../bootstrap");
const { requireRole } = require("../validators");
const { assert } = require("../utils");
const { safeGetOneById } = require("../db");

async function basicSubmit({ openid, data }) {
  const role = String(data.role || "").trim();
  requireRole(role);

  const form = data.form || {};
  assert(typeof form === "object", "Invalid form");

  const record = {
    created_at: now(),
    updated_at: now(),
    openid,
    role,
    form
  };

  const r = await db.collection("basic_forms").add({ data: record });
  return { ok: true, id: r._id };
}

async function basicGet({ openid, data }) {
  const role = String(data.role || "").trim();
  const id = String(data.id || "").trim();
  requireRole(role);
  assert(id, "Missing id");

  const doc = await safeGetOneById("basic_forms", id);
  if (!doc || doc.openid !== openid || doc.role !== role) throw new Error("Basic form not found");
  return { ok: true, basicForm: doc };
}

module.exports = { basicSubmit, basicGet };
