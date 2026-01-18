// miniprogram/cloud/fake/validators.js
const { getSchema } = require("../../pages/basic_form/schema");
const { getExitSchema } = require("../../pages/exit_form/schema");

function safeTrim(v) {
  return String(v == null ? "" : v).trim();
}

/**
 * basic_form：✅ 改成 schema-driven（方案 B）
 * - 必填欄位由 schema.fields 決定
 * - 必填附件由 schema.attachments（objects）決定
 * - 相容舊版：schema.attachments 仍可能是 ["waybill"] 這種 string array（保底）
 */
export function validateBySchema(role, form) {
  const schema = getSchema(role);
  if (!schema) throw new Error("Invalid role");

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

  // required attachments (方案B：[{key, required, ...}])
  if (Array.isArray(schema.attachments) && schema.attachments.length > 0) {
    const first = schema.attachments[0];

    // ✅ 新版：attachments 是 object array
    if (first && typeof first === "object" && !Array.isArray(first)) {
      for (const a of schema.attachments) {
        if (!a || !a.key) continue;
        if (!a.required) continue;

        const arr = f[a.key];
        if (!Array.isArray(arr) || arr.length === 0) {
          throw new Error(`Missing attachment: ${a.key}`);
        }
      }
      return true;
    }

    // ✅ 舊版保底：attachments 是 string array (e.g. ["waybill"])
    if (typeof first === "string") {
      for (const key of schema.attachments) {
        if (!key) continue;
        const arr = f[key];
        if (!Array.isArray(arr) || arr.length === 0) {
          throw new Error(`Missing attachment: ${key}`);
        }
      }
      return true;
    }
  }

  return true;
}

/**
 * exit_form：✅ schema-driven（方案 B）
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
