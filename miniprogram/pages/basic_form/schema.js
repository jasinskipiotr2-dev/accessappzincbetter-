// miniprogram/pages/basic_form/schema.js

const ROLE_SCHEMAS = {
  logistics: {
    fields: [
      // Common
      {
        key: "name",
        type: "text",
        required: true,
        labelKey: "name",
        placeholderKey: "namePh",
        errKey: "errName",
        maxLen: 80
      },
      {
        key: "phone",
        type: "text",
        required: true,
        labelKey: "phone",
        placeholderKey: "phonePh",
        errKey: "errPhone",
        maxLen: 40
      },

      // Logistics
      {
        key: "logCompany",
        type: "text",
        required: true,
        labelKey: "logCompany",
        placeholderKey: "logCompanyPh",
        errKey: "errLogCompany",
        maxLen: 120
      },
      {
        key: "cargoInfo",
        type: "textarea",
        required: true,
        labelKey: "cargoInfo",
        placeholderKey: "cargoInfoPh",
        errKey: "errCargoInfo",
        maxLen: 800
      },
      {
        key: "driverName",
        type: "text",
        required: true,
        labelKey: "driverName",
        placeholderKey: "driverNamePh",
        errKey: "errDriverName",
        maxLen: 80
      },
      {
        key: "plateProvince",
        type: "text",
        required: true,
        labelKey: "plateProvince",
        placeholderKey: "plateProvincePh",
        errKey: "errPlateProvince",
        maxLen: 10
      },
      {
        key: "plateNumber",
        type: "text",
        required: true,
        labelKey: "plateNumber",
        placeholderKey: "plateNumberPh",
        errKey: "errPlateNumber",
        maxLen: 20
      },
      {
        key: "loadType",
        type: "radio",
        required: true,
        labelKey: "loadType",
        placeholderKey: "",
        errKey: "errLoadType",
        options: [
          { value: "load", labelKey: "load" },
          { value: "unload", labelKey: "unload" }
        ]
      },
      {
        key: "vehicleWeight",
        type: "text",
        required: false,
        labelKey: "vehicleWeight",
        placeholderKey: "vehicleWeightPh",
        errKey: "",
        maxLen: 40
      },
      {
        key: "cargoWeight",
        type: "text",
        required: false,
        labelKey: "cargoWeight",
        placeholderKey: "cargoWeightPh",
        errKey: "",
        maxLen: 40
      }
    ],

    // ✅ 方案B：attachments 用物件（跟 exit_form 完全一致）
    attachments: [
      {
        key: "waybill",
        required: false,
        labelKey: "waybill",
        errKey: "errWaybill"
      }
    ]
  },

  supplier: {
    fields: [
      // Common
      {
        key: "name",
        type: "text",
        required: true,
        labelKey: "name",
        placeholderKey: "namePh",
        errKey: "errName",
        maxLen: 80
      },
      {
        key: "phone",
        type: "text",
        required: true,
        labelKey: "phone",
        placeholderKey: "phonePh",
        errKey: "errPhone",
        maxLen: 40
      },

      // Supplier
      {
        key: "companyName",
        type: "text",
        required: true,
        labelKey: "companyName",
        placeholderKey: "companyNamePh",
        errKey: "errCompanyName",
        maxLen: 120
      },
      {
        key: "visitPurpose",
        type: "textarea",
        required: true,
        labelKey: "visitPurpose",
        placeholderKey: "visitPurposePh",
        errKey: "errVisitPurpose",
        maxLen: 800
      },
      {
        key: "plate",
        type: "text",
        required: false,
        labelKey: "plate",
        placeholderKey: "platePh",
        errKey: "",
        maxLen: 20
      }
    ],
    attachments: []
  },

  visitor: {
    fields: [
      // Common
      {
        key: "name",
        type: "text",
        required: true,
        labelKey: "name",
        placeholderKey: "namePh",
        errKey: "errName",
        maxLen: 80
      },
      {
        key: "phone",
        type: "text",
        required: true,
        labelKey: "phone",
        placeholderKey: "phonePh",
        errKey: "errPhone",
        maxLen: 40
      },

      // Visitor
      {
        key: "invitee",
        type: "text",
        required: true,
        labelKey: "invitee",
        placeholderKey: "inviteePh",
        errKey: "errInvitee",
        maxLen: 120
      },
      {
        key: "visitPurpose",
        type: "textarea",
        required: true,
        labelKey: "visitPurpose",
        placeholderKey: "visitPurposePh",
        errKey: "errVisitPurpose",
        maxLen: 800
      }
    ],
    attachments: []
  }
};

function getSchema(role) {
  return ROLE_SCHEMAS[String(role || "")] || null;
}

module.exports = { getSchema };
