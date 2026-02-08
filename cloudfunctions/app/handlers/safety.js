// cloudfunctions/app/handlers/safety.js
const { db, now } = require("../bootstrap");
const { requireRole } = require("../validators");
const { assert } = require("../utils");
const { safeGetOneById } = require("../db");

async function safetyGetContent({ data }) {
  const lang = String(data.lang || "").trim() || "eng";
  const cfg = await safeGetOneById("safety_rules", "default");
  const text = cfg ? String(cfg[lang] || "").trim() : "";
  return { ok: true, text };
}

async function safetySubmit({ openid, data }) {
  const role = String(data.role || "").trim();
  requireRole(role);

  // ✅ 相容 fake 的 localTempPath，也支援未來的 cloud fileID
  const signatureLocalPath = String(data.signatureLocalPath || "").trim();
  const signatureFileId = String(data.signatureFileId || "").trim();

  assert(signatureLocalPath || signatureFileId, "Missing signature");

  const signature = signatureFileId
    ? { type: "cloudFileID", value: signatureFileId }
    : { type: "localTempPath", value: signatureLocalPath };

  const record = {
    created_at: now(),
    updated_at: now(),
    openid,
    role,
    agree: true,
    rulesText: String(data.rulesText || ""),
    signature
  };

  const r = await db.collection("safety_agreements").add({ data: record });
  return { ok: true, id: r._id };
}

async function safetyGet({ openid, data }) {
  const role = String(data.role || "").trim();
  const id = String(data.id || "").trim();
  requireRole(role);
  assert(id, "Missing id");

  const doc = await safeGetOneById("safety_agreements", id);
  if (!doc || doc.openid !== openid || doc.role !== role) throw new Error("Safety agreement not found");
  return { ok: true, safetyAgreement: doc };
}

module.exports = { safetyGetContent, safetySubmit, safetyGet };
