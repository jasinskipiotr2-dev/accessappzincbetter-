// miniprogram/config/templates.js
//
// Purpose:
// - Central place to define document templates (e.g., waybill)
// - Keep schema alignment / PDF field mapping in ONE place
// - Used by both fake + real flows (front-end or cloud router can read it)
//
// Notes:
// - For now we maintain ONE waybill template only.
// - Default mapping rule: exit_form key == PDF AcroForm field name.
// - You can override any field via fieldMap.
// - Template source can be "cloudfunction_local" (bundled with cloudfunctions/app)
//   or "cloud_storage" (COS / cloud storage).
//
// Important:
// - This file runs in miniprogram runtime, so keep it plain JS (no node-only deps).

const TEMPLATE_TYPES = {
  WAYBILL: "waybill"
};

const TEMPLATE_SOURCES = {
  // Template file is packaged inside cloudfunctions/app and deployed together.
  // Example path in cloud function runtime: cloudfunctions/app/templates/waybill_template.pdf
  CLOUD_FUNCTION_LOCAL: "cloudfunction_local",

  // Template file stored in Cloud Storage (COS).
  // The cloud function should download it by fileID / cloudPath.
  CLOUD_STORAGE: "cloud_storage"
};

/**
 * One-and-only waybill template definition.
 *
 * id: stable identifier for future migration/versioning
 * version: semantic version for upgrade/migration
 *
 * source:
 * - cloudfunction_local: use localPath
 * - cloud_storage: use cloudPath or fileID (depending on your design later)
 *
 * mapping:
 * - fieldMap: exit_form.form.<key> -> PDF AcroForm field name
 *   Default: same as key
 */
const TEMPLATES = [
  {
    id: "waybill_v1",
    type: TEMPLATE_TYPES.WAYBILL,
    version: 1,

    // Which role(s) can use this template.
    // Your current exit_form is only for logistics, so keep it strict.
    roles: ["logistics"],

    // Where the template file lives (today: bundle in cloud function)
    source: TEMPLATE_SOURCES.CLOUD_FUNCTION_LOCAL,

    // Used when source === cloudfunction_local
    // This path is RELATIVE to cloudfunctions/app root.
    localPath: "templates/waybill_template.pdf",

    // Reserved for future:
    // Used when source === cloud_storage
    // Suggestion: store template at cloudPath like "templates/waybill/waybill_template.pdf"
    cloudPath: "",

    // Output naming (generated pdf file name pattern)
    // Cloud function can use this when creating the final pdf.
    output: {
      // Example: waybill_EVxxxx_20260120.pdf
      fileNamePrefix: "waybill",
      // If you want to store to cloud storage later:
      // cloudDir: "generated/waybill"
      cloudDir: "generated/waybill"
    },

    // PDF field mapping
    // If your LaTeX uses \TextField[name=trackingNumber] then it's same-key mapping.
    // If some PDF field names differ, override here: { trackingNumber: "TrackingNo" }
    fieldMap: {
      trackingNumber: "trackingNumber",

      senderName: "senderName",
      senderPhone: "senderPhone",
      senderAddress: "senderAddress",

      receiverName: "receiverName",
      receiverPhone: "receiverPhone",
      receiverAddress: "receiverAddress",

      cargoDesc: "cargoDesc",
      cargoQty: "cargoQty",
      cargoWeight: "cargoWeight",
      cargoValue: "cargoValue",

      shippingMethod: "shippingMethod",
      eta: "eta",
      shippingFee: "shippingFee",

      hsCode: "hsCode",
      specialMarks: "specialMarks"
    },

    // Attachment mapping (if you later want to print attachment list into pdf, etc.)
    // For now, exit_form attachments are array under form.attachments
    attachments: {
      key: "attachments" // corresponds to schema.attachments[0].key
    }
  }
];

/**
 * Helpers
 */
function normalizeStr(x) {
  return String(x == null ? "" : x).trim();
}

function getTemplateById(id) {
  const tid = normalizeStr(id);
  return TEMPLATES.find(t => t.id === tid) || null;
}

function listTemplatesByType(type) {
  const tp = normalizeStr(type);
  return TEMPLATES.filter(t => t.type === tp);
}

function getWaybillTemplateForRole(role) {
  const r = normalizeStr(role);
  return TEMPLATES.find(t => t.type === TEMPLATE_TYPES.WAYBILL && Array.isArray(t.roles) && t.roles.includes(r)) || null;
}

/**
 * Build "pdf field payload" from an exit form object.
 * - Input: exitForm.form (your exit_form submit payload)
 * - Output: { <pdfFieldName>: <stringValue>, ... }
 *
 * This is convenient for cloud function (real/fake) later.
 * You can run it in miniprogram too for preview/debug.
 */
function buildPdfFieldPayloadFromExitForm(template, exitForm) {
  const t = template || null;
  if (!t) return {};

  const form = (exitForm && exitForm.form && typeof exitForm === "object") 
    ? exitForm.form 
    : (exitForm || {});

  const out = {};
  const map = t.fieldMap || {};

  Object.keys(map).forEach(exitKey => {
    const pdfKey = map[exitKey];
    if (!pdfKey) return;
    const v = form[exitKey];

    // normalize value -> string (PDF form fields are usually strings)
    if (v === null || v === undefined) {
      out[pdfKey] = "";
      return;
    }
    if (Array.isArray(v)) {
      // arrays are attachments blocks; ignore here
      out[pdfKey] = "";
      return;
    }
    out[pdfKey] = String(v);
  });

  return out;
}

module.exports = {
  TEMPLATE_TYPES,
  TEMPLATE_SOURCES,
  TEMPLATES,

  getTemplateById,
  listTemplatesByType,
  getWaybillTemplateForRole,
  buildPdfFieldPayloadFromExitForm
};
