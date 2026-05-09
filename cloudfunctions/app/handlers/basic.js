// cloudfunctions/app/handlers/basic.js
const { db: cloudDb, safeGetOneById } = require("../db");
const { now, ensureAllowedRole } = require("../utils");
const { validateBySchema } = require("../validators");

function getStore(db) {
  return db || cloudDb;
}

async function basicSubmit(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const form = payload.form || {};

  validateBySchema(role, form);

  const ts = now();
  const record = {
    created_at: ts,
    updated_at: ts,
    openid: requesterOpenid,
    role,
    form
  };

  const r = await store.collection("basic_forms").add({
    data: record
  });

  return {
    ok: true,
    id: r._id
  };
}

async function basicGet(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const id = String(payload.id || "").trim();

  if (!id) throw new Error("Missing id");

  const doc = await safeGetOneById(db, "basic_forms", id);

  if (!doc || doc.openid !== requesterOpenid || doc.role !== role) {
    throw new Error("Basic form not found");
  }

  return {
    ok: true,
    basicForm: doc
  };
}

module.exports = {
  basicSubmit,
  basicGet
};