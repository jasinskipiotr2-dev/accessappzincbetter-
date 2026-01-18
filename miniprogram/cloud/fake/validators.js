// miniprogram/cloud/fake/validators.js
const { getSchema } = require("../../pages/basic_form/schema");
const { getExitSchema } = require("../../pages/exit_form/schema");

function safeTrim(v) {
  return String(v == null ? "" : v).trim();
}

/**
 * basic_form：用 schema 驗證必填欄位
 */
export function validateBySchema(role, form) {
  const schema = getSchema(role);
  if (!schema) throw new Error("Invalid role");

  const f = form || {};
  for (const field of (schema.fields || [])) {
    if (!field.required) continue;
    const v = f[field.key];

    if (v === null || v === undefined || String(v).trim() === "") {
      throw new Error(`Missing field: ${field.key}`);
    }
  }

  if (Array.isArray(schema.attachments) && schema.attachments.includes("waybill")) {
    const arr = f.waybill || [];
    if (!Array.isArray(arr) || arr.length === 0) {
      throw new Error("Missing attachment: waybill");
    }
  }
}

/**
 * exit_form：✅ 改成 schema-driven（方案 B）
 * - 讀 pages/exit_form/schema.js
 * - 必填欄位與附件由 schema 決定
 */
export function validateExitForm(role, form) {
  if (role !== "logistics") throw new Error("Exit form not required for this role");

  const schema = getExitSchema(role);
  if (!schema) throw new Error("Exit schema not found");

  const f = form || {};

  // required fields
  for (const field of (schema.fields || [])) {
    if (!field || !field.key) continue;
    if (!field.required) continue;

    const v = safeTrim(f[field.key]);
    if (!v) {
      throw new Error(`Missing field: ${field.key}`);
    }
  }

  // required attachments blocks
  for (const a of (schema.attachments || [])) {
    if (!a || !a.key) continue;
    if (!a.required) continue;

    const arr = f[a.key];
    if (!Array.isArray(arr) || arr.length === 0) {
      throw new Error(`Missing attachment: ${a.key}`);
    }
  }

  return true;
}
