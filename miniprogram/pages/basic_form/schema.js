// miniprogram/pages/basic_form/schema.js
const ROLE_SCHEMAS = {
  logistics: {
    fields: [
      { key: "name", type: "text", required: true, labelKey: "basicForm.name" },
      { key: "phone", type: "phone", required: true, labelKey: "basicForm.phone" },

      { key: "logCompany", type: "text", required: true, labelKey: "basicForm.logisticsCompany" },
      { key: "cargoInfo", type: "textarea", required: true, labelKey: "basicForm.cargoInfo" },
      { key: "driverName", type: "text", required: true, labelKey: "basicForm.driverName" },

      { key: "plateProvince", type: "text", required: true, labelKey: "basicForm.plateProvince", maxLen: 3 },
      { key: "plateNumber", type: "text", required: true, labelKey: "basicForm.plateNumber", maxLen: 10 },

      {
        key: "loadType",
        type: "radio",
        required: true,
        labelKey: "basicForm.loadType",
        options: [
          { value: "load", labelKey: "basicForm.load" },
          { value: "unload", labelKey: "basicForm.unload" }
        ]
      },

      { key: "vehicleWeight", type: "number", required: false, labelKey: "basicForm.vehicleWeight" },
      { key: "cargoWeight", type: "number", required: false, labelKey: "basicForm.cargoWeight" },
    ],
    // ✅ 這裡用 "waybill" 對齊你目前 form.waybill
    attachments: ["waybill"]
  },

  supplier: {
    fields: [
      { key: "name", type: "text", required: true, labelKey: "basicForm.name" },
      { key: "phone", type: "phone", required: true, labelKey: "basicForm.phone" },
      { key: "companyName", type: "text", required: true, labelKey: "basicForm.company" },
      { key: "visitPurpose", type: "textarea", required: true, labelKey: "basicForm.purpose" },
      { key: "plate", type: "text", required: false, labelKey: "basicForm.plateNumberFull" }
    ],
    attachments: []
  },

  visitor: {
    fields: [
      { key: "name", type: "text", required: true, labelKey: "basicForm.name" },
      { key: "phone", type: "phone", required: true, labelKey: "basicForm.phone" },
      { key: "invitee", type: "text", required: true, labelKey: "basicForm.host" },
      { key: "visitPurpose", type: "textarea", required: true, labelKey: "basicForm.purpose" }
    ],
    attachments: []
  }
};

function getSchema(role) {
  return ROLE_SCHEMAS[role] || null;
}

module.exports = { getSchema };
