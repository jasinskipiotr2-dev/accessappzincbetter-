// miniprogram/cloud/fake/handlers/basic.js
import { DB_CAP } from "../constants";
import { ensureAllowedRole, now } from "../utils";
import { validateBySchema } from "../validators";
import { genId } from "../db";

export async function basicSubmit(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);
  const form = payload.form || {};

  validateBySchema(role, form);

  db.basic_forms = db.basic_forms || [];

  const record = {
    _id: genId("bf"),
    created_at: now(),
    updated_at: now(),
    openid: requesterOpenid,
    role,
    form
  };

  db.basic_forms.unshift(record);
  db.basic_forms = db.basic_forms.slice(0, DB_CAP.basic_forms);

  setDb(db);
  return { ok: true, id: record._id };
}

export async function basicGet(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  if (!id) throw new Error("Missing id");

  const record = (db.basic_forms || []).find(x => x._id === id && x.openid === requesterOpenid && x.role === role);
  if (!record) throw new Error("Basic form not found");

  return { ok: true, basicForm: record };
}
