// miniprogram/cloud/fake/handlers/basic.js
import { DB_CAP } from "../constants";
import { genId } from "../db";
import { now, ensureAllowedRole } from "../utils";
import { validateBySchema } from "../validators";

function getStore(db) {
  return db;
}

export async function basicSubmit(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const form = payload.form || {};

  validateBySchema(role, form);

  store.basic_forms = store.basic_forms || [];

  const ts = now();
  const record = {
    _id: genId("bf"),
    created_at: ts,
    updated_at: ts,
    openid: requesterOpenid,
    role,
    form
  };

  store.basic_forms.unshift(record);
  store.basic_forms = store.basic_forms.slice(0, DB_CAP.basic_forms);

  setDb(store);
  return { ok: true, id: record._id };
}

export async function basicGet(ctx) {
  const { db, data, requesterOpenid } = ctx;
  const store = getStore(db);

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const id = String(payload.id || "").trim();
  if (!id) throw new Error("Missing id");

  const record = (store.basic_forms || []).find(
    (x) =>
      x &&
      x._id === id &&
      x.openid === requesterOpenid &&
      x.role === role
  );

  if (!record) throw new Error("Basic form not found");

  return { ok: true, basicForm: record };
}