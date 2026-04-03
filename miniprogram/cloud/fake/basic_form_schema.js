// miniprogram/cloud/fake/basic_form_schema.js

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
        type: "phone",
        required: true,
        labelKey: "phone",
        placeholderKey: "phonePh",
        errKey: "errPhone",
        maxLen: 32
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

      // ✅ 車牌：單一欄位 plate（UI 用 type=plate 組 prefix + suffix）
      {
        key: "plate",
        type: "plate",
        required: true,
        labelKey: "plate",
        placeholderKey: "platePh",
        errKey: "errPlateNumber",
        maxLen: 20
      },

      // Load type
      {
        key: "loadType",
        type: "radio",
        required: true,
        labelKey: "loadType",
        errKey: "errLoadType",
        options: [
          { value: "load", labelKey: "load" },
          { value: "unload", labelKey: "unload" }
        ]
      },

      // Optional weights
      {
        key: "vehicleWeight",
        type: "number",
        required: false,
        labelKey: "vehicleWeight",
        placeholderKey: "vehicleWeightPh",
        maxLen: 20
      },
      {
        key: "cargoWeight",
        type: "number",
        required: false,
        labelKey: "cargoWeight",
        placeholderKey: "cargoWeightPh",
        maxLen: 20
      }
    ],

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
        type: "phone",
        required: true,
        labelKey: "phone",
        placeholderKey: "phonePh",
        errKey: "errPhone",
        maxLen: 32
      },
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

      // ✅ 車牌
      {
        key: "plate",
        type: "plate",
        required: true,
        labelKey: "plate",
        placeholderKey: "platePh",
        errKey: "errPlateNumber",
        maxLen: 20
      },

      // ✅ 邀請人/拜訪對象（你 schema 內是 required）
      {
        key: "invitee",
        type: "text",
        required: true,
        labelKey: "invitee",
        placeholderKey: "inviteePh",
        errKey: "errInvitee",
        maxLen: 120
      }
    ],
    attachments: []
  },

  visitor: {
    fields: [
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
        type: "phone",
        required: true,
        labelKey: "phone",
        placeholderKey: "phonePh",
        errKey: "errPhone",
        maxLen: 32
      },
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

      // ✅ 車牌（visitor 也必填）
      {
        key: "plate",
        type: "plate",
        required: true,
        labelKey: "plate",
        placeholderKey: "platePh",
        errKey: "errPlateNumber",
        maxLen: 20
      },

      {
        key: "invitee",
        type: "text",
        required: true,
        labelKey: "invitee",
        placeholderKey: "inviteePh",
        errKey: "errInvitee",
        maxLen: 120
      }
    ],
    attachments: []
  }
};

function getSchema(role) {
  const key = String(role || "").trim();
  return ROLE_SCHEMAS[key] || ROLE_SCHEMAS.logistics;
}

module.exports = {
  getSchema
};