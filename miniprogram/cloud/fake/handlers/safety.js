// miniprogram/cloud/fake/handlers/safety.js
import { DB_CAP } from "../constants";
import { ensureAllowedRole, now } from "../utils";
import { genId } from "../db";

export async function safetyGetContent(ctx) {
  const { db, data } = ctx;

  db.safety_rules = db.safety_rules || { eng: "", chs: "", cht: "" };

  const lang = String((data && data.lang) || "").trim() || "eng";
  const text = String(db.safety_rules[lang] || "").trim();

  return { ok: true, text };
}

export async function safetySubmit(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;

  const payload = data || {};
  const role = ensureAllowedRole(payload.role);

  // ✅ align real: accept localTempPath OR cloud fileID
  const signatureLocalPath = String(payload.signatureLocalPath || "").trim();
  const signatureFileId = String(payload.signatureFileId || "").trim();
  if (!signatureLocalPath && !signatureFileId) throw new Error("Missing signature");

  const signature = signatureFileId
    ? { type: "cloudFileID", value: signatureFileId }
    : { type: "localTempPath", value: signatureLocalPath };

  db.safety_agreements = db.safety_agreements || [];

  const record = {
    _id: genId("sa"),
    created_at: now(),
    updated_at: now(),
    openid: requesterOpenid,
    role,
    agree: true,
    rulesText: String(payload.rulesText || ""),
    signature
  };

  db.safety_agreements.unshift(record);
  db.safety_agreements = db.safety_agreements.slice(0, DB_CAP.safety_agreements);

  setDb(db);
  return { ok: true, id: record._id };
}

export async function safetyGet(ctx) {
  const { db, data, requesterOpenid } = ctx;

  const role = ensureAllowedRole((data && data.role) || "");
  const id = String((data && data.id) || "").trim();
  if (!id) throw new Error("Missing id");

  const record = (db.safety_agreements || []).find(
    (x) => x && x._id === id && x.openid === requesterOpenid && x.role === role
  );
  if (!record) throw new Error("Safety agreement not found");

  return { ok: true, safetyAgreement: record };
}
