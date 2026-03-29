// cloudfunctions/app/handlers/basic.js
import { db } from "../bootstrap";
import { safeGetOneById } from "../db";
import { now } from "../utils";
import { requireRole, validateBySchema } from "../validators";

export async function basicSubmit({ openid, data }) {
  const payload = data || {};
  const role = String(payload.role || "").trim();
  requireRole(role);

  const form = payload.form || {};
  validateBySchema(role, form);

  const ts = now();
  const record = {
    created_at: ts,
    updated_at: ts,
    openid,
    role,
    form
  };

  const r = await db.collection("basic_forms").add({ data: record });
  return { ok: true, id: r._id };
}

export async function basicGet({ openid, data }) {
  const payload = data || {};
  const role = String(payload.role || "").trim();
  const id = String(payload.id || "").trim();

  requireRole(role);
  if (!id) throw new Error("Missing id");

  const doc = await safeGetOneById("basic_forms", id);
  if (!doc || doc.openid !== openid || doc.role !== role) {
    throw new Error("Basic form not found");
  }

  return { ok: true, basicForm: doc };
}