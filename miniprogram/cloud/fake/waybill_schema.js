// miniprogram/cloud/fake/waybill_schema.js

const WAYBILL_SCHEMA = {
  title: "出厂货物单",
  subtitle: "由系统根据出厂申请资料自动生成",
  metaLabels: {
    eventId: "事件编号",
    role: "身份",
    plate: "车牌",
    status: "状态",
    generatedAt: "生成时间"
  },
  sections: [
    {
      key: "tracking",
      title: "运单信息",
      fields: ["trackingNumber"]
    },
    {
      key: "shipping",
      title: "运输信息",
      fields: ["eta", "shippingFee", "hsCode", "specialMarks"]
    },
    {
      key: "sender",
      title: "发货方",
      fields: ["senderName", "senderPhone", "senderAddress"]
    },
    {
      key: "receiver",
      title: "收货方",
      fields: ["receiverName", "receiverPhone", "receiverAddress"]
    },
    {
      key: "cargo",
      title: "货物信息",
      fields: ["cargoDesc", "cargoQty", "cargoWeight", "cargoValue"]
    }
  ],
  labels: {
    trackingNumber: "运单号",

    eta: "预计到达",
    shippingFee: "运输费用",
    hsCode: "HS 编码",
    specialMarks: "特殊标记",

    senderName: "发货方名称",
    senderPhone: "发货方电话",
    senderAddress: "发货方地址",

    receiverName: "收货方名称",
    receiverPhone: "收货方电话",
    receiverAddress: "收货方地址",

    cargoDesc: "货物描述",
    cargoQty: "货物数量",
    cargoWeight: "货物重量",
    cargoValue: "货物价值"
  },
  attachmentsTitle: "附件清单",
  attachmentFallback: "无",
  senderSignature: "发货方签名：____________________________",
  receiverSignature: "收货方签名：____________________________",
  footerNote: "本文件由系统自动生成，仅用于出厂核验与记录留存。"
};

function getWaybillSchema() {
  return WAYBILL_SCHEMA;
}

module.exports = {
  getWaybillSchema
};