// miniprogram/pages/exit_form/schema.js

const EXIT_FORM_SCHEMAS = {
  logistics: {
    fields: [
      // Tracking Number
      {
        key: "trackingNumber",
        type: "text",
        required: true,
        labelKey: "trackingNumber",
        placeholderKey: "trackingNumberPh",
        errKey: "errTrackingNumber",
        maxLen: 80
      },

      // Sender info
      {
        key: "senderName",
        type: "text",
        required: true,
        labelKey: "senderName",
        placeholderKey: "senderNamePh",
        errKey: "errSenderName",
        maxLen: 80
      },
      {
        key: "senderPhone",
        type: "text",
        required: true,
        labelKey: "senderPhone",
        placeholderKey: "senderPhonePh",
        errKey: "errSenderPhone",
        maxLen: 40
      },
      {
        key: "senderAddress",
        type: "textarea",
        required: true,
        labelKey: "senderAddress",
        placeholderKey: "senderAddressPh",
        errKey: "errSenderAddress",
        maxLen: 300
      },

      // Receiver info
      {
        key: "receiverName",
        type: "text",
        required: true,
        labelKey: "receiverName",
        placeholderKey: "receiverNamePh",
        errKey: "errReceiverName",
        maxLen: 80
      },
      {
        key: "receiverPhone",
        type: "text",
        required: true,
        labelKey: "receiverPhone",
        placeholderKey: "receiverPhonePh",
        errKey: "errReceiverPhone",
        maxLen: 40
      },
      {
        key: "receiverAddress",
        type: "textarea",
        required: true,
        labelKey: "receiverAddress",
        placeholderKey: "receiverAddressPh",
        errKey: "errReceiverAddress",
        maxLen: 300
      },

      // Cargo description
      {
        key: "cargoDesc",
        type: "textarea",
        required: true,
        labelKey: "cargoDesc",
        placeholderKey: "cargoDescPh",
        errKey: "errCargoDesc",
        maxLen: 800
      },
      {
        key: "cargoQty",
        type: "text",
        required: false,
        labelKey: "cargoQty",
        placeholderKey: "cargoQtyPh",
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
      },
      {
        key: "cargoValue",
        type: "text",
        required: false,
        labelKey: "cargoValue",
        placeholderKey: "cargoValuePh",
        errKey: "",
        maxLen: 40
      },

      // Shipping info
      {
        key: "shippingMethod",
        type: "text",
        required: true,
        labelKey: "shippingMethod",
        placeholderKey: "shippingMethodPh",
        errKey: "errShippingMethod",
        maxLen: 40
      },
      {
        key: "eta",
        type: "text",
        required: false,
        labelKey: "eta",
        placeholderKey: "etaPh",
        errKey: "",
        maxLen: 80
      },
      {
        key: "shippingFee",
        type: "text",
        required: false,
        labelKey: "shippingFee",
        placeholderKey: "shippingFeePh",
        errKey: "",
        maxLen: 40
      },

      // HS Code
      {
        key: "hsCode",
        type: "text",
        required: false,
        labelKey: "hsCode",
        placeholderKey: "hsCodePh",
        errKey: "",
        maxLen: 40
      },

      // Special marks
      {
        key: "specialMarks",
        type: "textarea",
        required: false,
        labelKey: "specialMarks",
        placeholderKey: "specialMarksPh",
        errKey: "",
        maxLen: 300
      }
    ],

    attachments: [
      {
        key: "attachments",
        required: true,
        labelKey: "attachments",
        errKey: "errAttachments"
      }
    ]
  }
};

function getExitSchema(role) {
  return EXIT_FORM_SCHEMAS[String(role || "")] || null;
}

module.exports = { getExitSchema };
