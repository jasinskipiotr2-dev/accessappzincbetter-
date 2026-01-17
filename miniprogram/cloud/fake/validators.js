// miniprogram/cloud/fake/validators.js
const { getSchema } = require("../../pages/basic_form/schema");

/**
 * basic_form：用 schema 驗證必填欄位（原樣搬過來）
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

export function validateExitForm(role, form) {
  if (role !== "logistics") throw new Error("Exit form not required for this role");

  const f = form || {};
  if (!String(f.waybillNo || "").trim()) throw new Error("Missing field: waybillNo");
  if (!String(f.cargoOutInfo || "").trim()) throw new Error("Missing field: cargoOutInfo");
  const arr = f.attachments || [];
  if (!Array.isArray(arr) || arr.length === 0) throw new Error("Missing attachment: attachments");
}
