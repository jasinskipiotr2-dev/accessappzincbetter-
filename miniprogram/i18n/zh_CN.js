// miniprogram/i18n/zh_CN.js
module.exports = {
  common: {
    settingsLanguage: "语言",
    settingsLogout: "退出登录",
    logoutTitle: "退出登录",
    logoutConfirm: "确定要退出登录吗？",
    logoutOk: "退出",
    logoutCancel: "取消"
  },

  login: {
    button: "登录",
    loggingIn: "正在登录..."
  },

  role: {
    topBarTitle: "选择身份",
    logistics: "物流",
    supplier: "供应商",
    visitor: "访客"
  },

  onboarding: {
    topBarTitle: "入场流程",

    stepBasicTitle: "填写基础资料",
    stepBasicDesc: "填写必填信息并提交。",
    stepSafetyTitle: "同意安全事项",
    stepSafetyDesc: "阅读条款、勾选同意并上传签名。",

    todo: "未完成",
    done: "已完成",

    submit: "提交审核",
    submitHint: "完成以上两项后才可提交审核。",
    submitted: "已提交",
    safetyNotReady: "安全同意书页面尚未完成"
  },

  basicForm: {
    topBarTitle: "填写基础资料",

    saved: "已保存",
    submit: "提交",

    logisticsCompany: "物流公司名称",
    cargoInfo: "货物信息",
    driverName: "司机姓名",
    phone: "手机号",
    plateProvince: "车牌省份简称",
    plateNumber: "车牌号码",
    plateNumberFull: "车牌号",
    loadType: "装货/卸货",
    load: "装货",
    unload: "卸货",
    vehicleWeight: "整车重量",
    cargoWeight: "货物重量",
    waybill: "货运单",
    uploadImage: "添加图片",
    uploadFile: "添加文件",
    waybillRequired: "请上传货运单",

    name: "姓名",
    company: "公司名称",
    purpose: "访问事宜",
    host: "邀请人/拜访对象",

    // reset
    reset: "重置本页内容",
    resetTitle: "重置",
    resetConfirm: "确定要清空本页所有内容吗？",
    resetOk: "重置",
    resetCancel: "取消",
    resetDone: "已重置",

    // Errors
    errGeneric: "请补全必填信息",
    errName: "请填写姓名",
    errPhone: "请填写手机号",
    errLogCompany: "请填写物流公司名称",
    errCargoInfo: "请填写货物信息",
    errDriverName: "请填写司机姓名",
    errPlateProvince: "请填写车牌省份简称",
    errPlateNumber: "请填写车牌号码",
    errLoadType: "请选择装货/卸货",
    errCompanyName: "请填写公司名称",
    errVisitPurpose: "请填写访问事宜",
    errInvitee: "请填写邀请人/拜访对象"
  },

  basicFormPH: {
    logisticsCompany: "例如：XX物流",
    cargoInfo: "请描述货物信息...",
    driverName: "请输入司机姓名",
    phone: "例如：138xxxx",
    plateProvince: "例如：粤/沪/京",
    plateNumber: "例如：B12345",
    vehicleWeight: "数字，例如：12000（kg）",
    cargoWeight: "数字，例如：8000（kg）",
    name: "请输入姓名",
    company: "请输入公司名称",
    purpose: "请描述访问事宜...",
    host: "请输入邀请人/拜访对象",
    plateNumberFull: "请输入车牌号"
  }
};
