// miniprogram/pages/basic_form/schema.js
const ROLE_SCHEMAS = {
  logistics: {
    titleKey: "basicForm.titleLogistics",
    fields: [
      { key: "logisticsCompany", type: "text", required: true, labelKey: "basicForm.logisticsCompany" },
      { key: "cargoInfo", type: "textarea", required: true, labelKey: "basicForm.cargoInfo" },
      { key: "driverName", type: "text", required: true, labelKey: "basicForm.driverName" },
      { key: "phone", type: "phone", required: true, labelKey: "basicForm.phone" },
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
      // 貨運單：圖片或檔案（不放在 fields 渲染，用專用區塊）
    ],
    attachments: ["waybillFiles"]
  },

  supplier: {
    titleKey: "basicForm.titleSupplier",
    fields: [
      { key: "name", type: "text", required: true, labelKey: "basicForm.name" },
      { key: "phone", type: "phone", required: true, labelKey: "basicForm.phone" },
      { key: "company", type: "text", required: true, labelKey: "basicForm.company" },
      { key: "purpose", type: "textarea", required: true, labelKey: "basicForm.purpose" },
      { key: "plateNumberFull", type: "text", required: false, labelKey: "basicForm.plateNumberFull" }
    ],
    attachments: []
  },

  visitor: {
    titleKey: "basicForm.titleVisitor",
    fields: [
      { key: "name", type: "text", required: true, labelKey: "basicForm.name" },
      { key: "phone", type: "phone", required: true, labelKey: "basicForm.phone" },
      { key: "host", type: "text", required: true, labelKey: "basicForm.host" },
      { key: "purpose", type: "textarea", required: true, labelKey: "basicForm.purpose" }
    ],
    attachments: []
  }
};

function getSchema(role) {
  return ROLE_SCHEMAS[role] || null;
}

module.exports = {
  getSchema
};
