// miniprogram/i18n/chs.js
module.exports = {
  common: {
    settingsLanguage: "语言",
    settingsAbout: "关于",
    settingsSwitchUser: "用户端",
    settingsSwitchAdmin: "管理端",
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

  privacyConsent: {
    topBarTitle: "服务协议与隐私政策",
    loading: "加载中...",
    loadFail: "文件加载失败",
    noDocs: "尚未发布文件",
    noAttachment: "暂无 PDF",
    openPdf: "打开 PDF",
    openFail: "打开 PDF 失败",
    readDone: "已完成全部阅读",
    readTodo: "请先阅读全部文件",
    readDoneShort: "已阅读",
    readTodoShort: "未阅读",
    mustReadBoth: "请先阅读全部 PDF",
    mustAgree: "请先勾选同意",
    submit: "同意并继续",
    submitting: "提交中...",
    submitted: "已同意",
    submitFail: "提交失败",
    termsLabel: "用户服务协议",
    privacyLabel: "隐私政策",
    versionLabel: "版本",
    cardHint: "点击打开 PDF",
    currentStatus: "状态",
    rulesTitle: "文件",
    agreeText: "我已阅读并同意《用户服务协议》及《隐私政策》",
    agreeDisabled: "请先阅读全部文件后再勾选"
  },

  userHome: {
    topBarTitle: "选择身份",
  
    logistics: "物流",
    supplier: "供应商",
    visitor: "访客",
  
    emergencyTitle: "紧急联系人",
    emergencyDesc: "点击拨打",
    emergencyPhone: "18695630504",
  
    consentTitle: "服务协议与隐私政策",
    consentVersionLabel: "版本",
    consentNotAgreed: "尚未同意",
    consentUnavailable: "无法取得",
  
    aboutTitle: "关于",
    aboutVersionLabel: "版本",
    aboutDesc: "入厂访问与审批管理系统",
  
    inviteAcceptTitle: "管理员邀请",
    inviteCodeLabel: "邀请码",
    inviteCodePlaceholder: "请输入管理员邀请码",
  
    modalClose: "关闭",
    modalCancel: "取消",
    btnVerifyInvite: "验证邀请码",
  
    toastMissingInviteCode: "请输入邀请码",
    toastInviteInvalid: "邀请码无效或已过期",
    toastInviteVerifyFailed: "验证邀请码失败"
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
    resubmit: "修改后重新提交",
    submitHint: "完成以上两项后才可提交审核。",
    submitted: "已提交",
    resubmitted: "已提交",

    errSubmitFail: "提交失败",

    cancelEntry: "取消入场",
    cancelConfirmTitle: "确认取消",
    cancelConfirmBody: "取消后将无法恢复，确定要取消入场申请吗？",
    confirm: "确定",
    cancel: "返回",
    cancelledToast: "已取消",

    safetyNotReady: "安全同意书页面尚未完成"
  },

  basicForm: {
    topBarTitle: "填写基础资料",
  
    saved: "已保存",
    submit: "提交",
  
    logisticsCompany: "物流公司名称",
    cargoInfo: "货物信息",
    phone: "手机号",
    plateNumberFull: "车牌号",
    phoneInvalid: "手机号必须是11位",
    plateSuffixPh: "车牌号码（不含前缀），例如 12345",
    plateHint: "已选择：{{prefix}}",
  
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
    errPlateNumber: "请填写车牌号",
    errLoadType: "请选择装货/卸货",
    errCompanyName: "请填写公司名称",
    errVisitPurpose: "请填写访问事宜",
    errInvitee: "请填写邀请人/拜访对象",
  
    readonlyHint: "已送出审核，审核期间不可修改。仅在被拒绝后才可重新编辑。"
  },
  
  basicFormPH: {
    logisticsCompany: "例如：XX物流",
    cargoInfo: "请描述货物信息...",
    phone: "例如：138xxxxxxxx",
    plateNumberFull: "请输入车牌号",
    vehicleWeight: "数字，例如：12000（kg）",
    cargoWeight: "数字，例如：8000（kg）",
    name: "请输入姓名",
    company: "请输入公司名称",
    purpose: "请描述访问事宜...",
    host: "请输入邀请人/拜访对象"
  },

  safetyAgreement: {
    topBarTitle: "同意安全事项",
  
    rulesTitle: "安全事项",
  
    openPdf: "打开 PDF",
    readTodo: "请滑到最底部后继续",
    readDone: "已阅读全部内容",
    readTodoShort: "未阅读",
    readDoneShort: "已阅读",
  
    agreeText: "我同意以上安全事项",
    agreeDisabled: "请先滑到最底部后才能勾选同意",
    noDocsTip: "当前没有发布安全文件，请直接签名。",
  
    signatureTitle: "签名",
    signaturePlaceholder: "点击签名",
    signBtn: "签名",
    clearSignBtn: "清除",
  
    submit: "提交",
  
    signPadTitle: "请手写签名",
    padClear: "清除",
    padCancel: "取消",
    padSave: "保存",
  
    signSaved: "已保存",
    signSaveFail: "保存失败",
  
    errNeedRead: "请先滑到最底部",
    errNeedAgree: "请勾选同意",
    errNeedSign: "请签名后再提交",
    errSubmitFail: "提交失败",
    errUploadFail: "上传失败",
  
    submitted: "已提交",

    readonlyHint: "已送出审核，审核期间不可修改。仅在被拒绝后才可重新提交。",
    signatureLoading: "签名载入中..."
  },

  events: {
    topBarTitle: "入场记录",
  
    loading: "加载中...",
    noMore: "没有更多记录",
    emptyTitle: "暂无记录",
    emptyDesc: "点击右下角“+”创建新的入场事件",
  
    itemSummaryFallback: "点击查看详情",
    todoOpenDetail: "当前状态暂不支持操作",
    loadFail: "加载记录失败",
  
    statusEntryPending: "入厂审核中",
    statusEntryApproved: "入厂核准",
    statusExitPending: "出厂审核中",
    statusExitApproved: "出厂核准",
    statusEntryRejected: "入厂拒绝",
    statusExitRejected: "出厂拒绝",
    statusCancelled: "已取消",
    statusUnknown: "未知状态"
  },

  adminHome: {
    topBarTitle: "管理后台",

    levelLabel: "权限等级",
    roleSuper: "超级管理员",
    roleSenior: "高级管理员",
    roleAdmin: "管理员",

    reviewTitle: "出入审核",
    reviewDesc: "审核并放行出入厂申请。",

    visitorTitle: "访客统计",
    visitorDesc: "查看访客状况、历史事件与黑名单。",

    docsTitle: "文档管理",
    docsDesc: "更新安全规则与内部表单。",

    auditTitle: "审核稽核",
    auditDesc: "查看审核记录与历史轨迹。",

    manageTitle: "管理权限",
    manageDesc: "管理管理员账号与权限配置。",

    toastNoPermission: "无权限",
    toastComingSoon: "功能开发中"
  },

  adminEventCenter: {
    topBarTitle: "出入审核",
    tabPending: "待审核",
    tabApproved: "通过",
    tabRejected: "拒绝",
    tabCancelled: "取消",
  
    roleLogistics: "物流",
    roleSupplier: "供应商",
    roleVisitor: "访客",
    roleUnknown: "未知",
  
    unknownName: "未知姓名",
    unknownPlate: "无车牌",
  
    loading: "加载中...",
    emptyTitle: "暂无记录",
    emptyDesc: "此标签页没有事件。",
    noMore: "没有更多了",
    loadFail: "加载失败",
  
    top: "Top",
    todoOpenDetail: "详情页（待做）",
  
    searchPlaceholder: "搜索：姓名 / 手机 / 车牌 / 事件ID",
    startDate: "开始日期",
    endDate: "结束日期",
    dateTo: "至",
    apply: "筛选",
    clear: "清除",
    invalidDate: "日期范围不正确",
    filterOn: "已启用筛选",

    badgeBlack: "黑名单",
    badgeWhite: "白名单"
  },

  adminEventDetail: {
    topBarTitle: "事件详情",
    loading: "加载中...",
    loadFail: "加载失败",

    notFoundTitle: "未找到",
    notFoundDesc: "该事件不存在，或你无权限访问。",

    // Summary card
    summaryTitle: "概览",
    role: "身份",
    name: "姓名",
    plate: "车牌号",
    submittedAt: "提交时间",
    updatedAt: "更新时间",
    eventId: "事件ID",

    // Sections
    basicTitle: "基本表单",
    safetyTitle: "安全协议",
    adminTitle: "管理信息",
    historyTitle: "历史记录",

    // Basic form
    noBasic: "暂无基本表单数据",
    attachments: "附件",
    attachmentHint: "演示模式下，附件仅显示文件名。",
    basicFormId: "基本表单ID",

    // Safety
    noSafety: "暂无安全协议数据",
    agreed: "已同意",
    yes: "是",
    no: "否",
    safetyId: "安全协议ID",
    rulesText: "规则内容",
    signature: "签名",
    signatureHint: "演示模式下，签名以本地临时路径存储。",

    // ✅ Exit review (only in exit flow)
    exitReviewTitle: "出厂审核",
    exitNoForm: "暂无出厂表单数据",
    exitAttachments: "附件",
    exitFormId: "出厂表单ID",
    exitAdminFillHint: "供应商/访客：建议管理员记录本次事由/活动内容。",

    // ✅ Exit note editor
    exitNoteTitle: "管理员记录",
    exitNoteHint: "供应商/访客必填；物流可选。",
    exitNotePlaceholder: "例如：维修项、会议主题、来访摘要…",
    exitNoteRequired: "请先填写记录",
    exitNoteSave: "保存",
    exitNoteSaving: "保存中...",

    // ✅ 货运单（管理员）
    waybillTitle: "货运单",
    openWaybill: "打开货运单",
    openFile: "打开文件",
    opening: "打开中...",
    waybillHint: "打开已生成的货运单 PDF。",
    waybillCloudPath: "云端路径",
    waybillNotReady: "PDF 尚未准备好。",
    generating: "生成中...",
    retrying: "重试中...",
    openFail: "打开失败",
    waybillUnavailable: "只有物流身份才提供货运单。",

    // Admin meta
    openid: "OpenID",
    status: "状态",
    reviewedBy: "审核人",
    reviewNote: "审核备注",
    violationCount: "违规次数",
    hasRecord: "有记录",

    // History
    totalByUser: "该用户累计次数",
    totalByPlate: "该车牌累计次数",
    rejectedCount: "拒绝次数",
    noAuditTrail: "暂无稽核记录",

    // Fallbacks
    auditItemFallback: "状态已更新",
    unknownName: "未知",
    unknownPlate: "无车牌",

    approveEntry: "批准入厂",
    rejectEntry: "驳回入厂",
    approveExit: "批准出厂",
    rejectExit: "驳回出厂",

    confirmApproveEntryTitle: "批准入厂",
    confirmApproveEntryBody: "确认批准该入厂申请？",
    confirmRejectEntryTitle: "驳回入厂",
    confirmRejectEntryBody: "确认驳回该入厂申请？",
    confirmApproveExitTitle: "批准出厂",
    confirmApproveExitBody: "确认批准该出厂申请？",
    confirmRejectExitTitle: "驳回出厂",
    confirmRejectExitBody: "确认驳回该出厂申请？",

    processing: "处理中...",
    noReviewAction: "该事件当前状态不可审核。",

    toastSuccess: "完成",
    toastFail: "操作失败",

    confirm: "确认",
    back: "返回",

    badgeBlack: "黑名单",
    badgeWhite: "白名单"
  },

  entryInfo: {
    topBarTitle: "入场信息",
    loading: "加载中…",
    loadFail: "加载失败",
    notFoundTitle: "未找到",
    notFoundDesc: "该事件不存在或无权限查看。",
  
    gateTitle: "指定门禁",
    gateFallback: "管理员尚未发布。",
    mapTitle: "地图",
    noteTitle: "说明",
    noteFallback: "暂无说明。",
  
    applyExit: "申请出厂",
    exitPendingHint: "已提交出厂申请，等待审核。",
  
    approvedHeroText: "已核准",
    approvedTitle: "入场已核准",
    approvedDesc: "请在门口出示此页面，下方时间会每秒实时更新。",
    approvedPendingDesc: "请以此页面显示的最新状态为准。",
  
    statusLabel: "状态",
    approvalTimeLabel: "提交时间",
    scrollForEntryInfo: "向下滑动查看入场指引",
    entryGuideTitle: "入场指引",
  
    liveClockHint: "当前时间每秒实时更新",
    openFail: "打开失败",
    emailCopied: "邮箱已复制",
    fileLinkCopied: "链接已复制"
  },

  offboarding: {
    topBarTitle: "出厂申请",
    loading: "加载中…",
    notFoundTitle: "未找到",
    notFoundDesc: "该事件不存在或无权限查看。",
    todo: "未完成",
    done: "已完成",
    stepExitFormTitle: "货运单 / 出厂表",
    stepExitFormDesc: "填写出厂所需的货运单信息。",
    stepNoNeedTitle: "无需填写",
    stepNoNeedDesc: "该身份无需填写出厂表单。",
    noNeedToast: "无需填写",
    submit: "提交审核",
    resubmit: "修改并重新提交",
    submitted: "已提交",
    pendingHint: "已提交，等待管理员审核。",
    pendingNoEditToast: "审核中，暂不允许修改。",
    submitHintNeedExitForm: "请先完成货运单填写。",
    submitHintGeneric: "信息不完整。",
    cancelExit: "取消出厂",
    cancelConfirmTitle: "确认",
    cancelConfirmBody: "取消出厂申请并回到入场核准状态？",
    cancelledToast: "已取消"
  },

  exitForm: {
    topBarTitle: "货运单填写",
    notAllowedTitle: "不可用",
    notAllowedDesc: "该身份无需填写此表单。",
  
    trackingNumber: "追踪号码",
    trackingNumberPh: "请输入追踪号码",
    errTrackingNumber: "请填写追踪号码",
  
    senderName: "寄件人姓名",
    senderNamePh: "请输入寄件人姓名",
    errSenderName: "请填写寄件人姓名",
  
    senderPhone: "寄件人电话",
    senderPhonePh: "请输入寄件人电话",
    errSenderPhone: "请填写寄件人电话",
  
    senderAddress: "寄件人地址",
    senderAddressPh: "请输入寄件人地址",
    errSenderAddress: "请填写寄件人地址",
  
    receiverName: "收件人姓名",
    receiverNamePh: "请输入收件人姓名",
    errReceiverName: "请填写收件人姓名",
  
    receiverPhone: "收件人电话",
    receiverPhonePh: "请输入收件人电话",
    errReceiverPhone: "请填写收件人电话",
  
    receiverAddress: "收件人地址",
    receiverAddressPh: "请输入收件人地址",
    errReceiverAddress: "请填写收件人地址",
  
    cargoDesc: "货物描述",
    cargoDescPh: "请描述物品内容、数量、重量、价值等",
    errCargoDesc: "请填写货物描述",
  
    cargoQty: "数量",
    cargoQtyPh: "请输入数量（可选）",
  
    cargoWeight: "重量",
    cargoWeightPh: "请输入重量（可选）",
  
    cargoValue: "申报价值",
    cargoValuePh: "请输入价值（可选）",
  
    shippingMethod: "运送方式",
    shippingMethodPh: "陆运 / 空运",
    errShippingMethod: "请填写运送方式",
  
    eta: "预计送达时间",
    etaPh: "请输入预计送达时间（可选）",
  
    shippingFee: "运费",
    shippingFeePh: "请输入运费（可选）",
  
    hsCode: "货物代码（HS Code）",
    hsCodePh: "请输入 HS Code（可选）",
  
    specialMarks: "特殊标示",
    specialMarksPh: "如易碎、温控等（可选）",
  
    attachments: "附件",
    uploadPhoto: "上传照片",
    uploadFile: "上传文件",
    errAttachments: "请至少上传一份附件",
    phoneInvalid: "手机号必须为11位数字",
    errAttachmentsMax: "最多只能上传5个附件",
    attachHint: "请上传1–5个文件，点击文件可预览。",
    previewNotSupported: "暂不支持预览",
  
    submit: "保存",
    reset: "重置",
    savedOk: "已保存",
  
    resetTitle: "重置",
    resetConfirm: "确认重置本页所有内容？",
    resetOk: "重置",
    resetCancel: "取消",
    resetDone: "已重置",

    readonlyHint: "已提交审核，暂时无法修改。"
  },  

  exitInfo: {
    topBarTitle: "出厂信息",
    loading: "加载中…",
    loadFail: "加载失败。",

    summaryTitle: "摘要",
    eventId: "事件编号",
    entryApprovedAt: "入厂核准时间",
    exitApprovedAt: "出厂核准时间",
    visitReasonLabel: "访问事由",
    adminRecord: "管理员记录",

    exitFormTitle: "出厂表单",
    exitFormLoading: "正在加载出厂表单…",
    waybillNo: "物流单号",
    cargoOutInfo: "出厂货物信息",

    waybillTitle: "货运单",
    downloadPdf: "下载 PDF",

    exportTitle: "导出",
    exportPdf: "下载 PDF",
    pdfNotReadyHint: "PDF 尚未生成。",

    openFail: "打开失败",
    demoPdfTodo: "PDF 下载（待完成）",
    generating: "生成中…",
    retrying: "重试中…",
    callFail: "拨号失败",

    exitPermitBadge: "出厂许可",
    exitPendingBadge: "出厂状态",
    exitPermitTitle: "出厂已核准",
    exitPendingTitle: "出厂审核中",
    exitPermitDesc: "你可以依现场指示离场。",
    exitPendingDesc: "请先等待核准后再离场。",

    trackingNumber: "物流单号",
    receiverName: "收件人姓名",
    receiverPhone: "收件人电话",
    receiverAddress: "收件人地址",

    cargoDesc: "货物信息",
    cargoQty: "货物数量",
    cargoWeight: "货物重量",
    specialMarks: "特殊标记"
  },

  adminInviteAccept: {
    topBarTitle: "管理员邀请",

    invalidText: "邀请不存在、已过期，或当前不可使用。",
    btnGoHome: "返回首页",

    loadingText: "正在加载邀请...",

    fromLabel: "邀请人",
    roleLabel: "角色",
    managedLabel: "管理范围",

    btnAccept: "接受",
    btnReject: "拒绝",

    roleLogistics: "物流",
    roleSupplier: "供应商",
    roleVisitor: "访客",

    adminNameLabel: "管理员名称",
    adminNamePlaceholder: "请输入管理端显示名称",
    adminNameHint: "该名称会显示在权限管理与审核记录中。",

    toastAccepted: "已接受",
    toastRejected: "已拒绝",
    toastLoadFailed: "加载失败",
    toastFailed: "操作失败"
  },

  adminManage: {
    topBarTitle: "权限管理",
  
    invitePanelTitle: "邀请管理员",
    invitePanelSubtitle: "建立新的管理员邀请，并查看目前仍有效或已接受的邀请记录。",
    inviteHistoryTitle: "邀请记录",
    inviteEmptyText: "目前没有可显示的邀请记录",
  
    inviteModalTitle: "邀请管理员",
    inviteRole: "邀请身份",
    inviteManaged: "负责管理身份",
    invitePickerPlaceholder: "请选择",
    inviteExpireDaysLabel: "有效天数",
    inviteExpireDaysPlaceholder: "请输入天数",
    inviteExpireDaysHint: "可设置 1 至 30 天，默认 1 天。",
    inviteGenerate: "生成邀请",
    inviteGeneratedHint: "可直接使用分享按钮送出邀请，也可以复制邀请码。",
  
    inviteTargetRoleLabel: "邀请身份",
    inviteManagedLabel: "管理范围",
    inviteStatusLabel: "状态",
    inviteCreatedLabel: "创建时间",
    inviteExpiresLabel: "到期时间",
    inviteCodeLabel: "邀请码",
    inviteLinkLabel: "邀请链接",
    inviteLinkUnavailable: "目前没有可直接复制的外部链接，请使用分享按钮。",
    inviteAcceptedByLabel: "接受者",
    inviteAcceptedAtLabel: "接受时间",
  
    permissionSectionTitle: "权限管理",
    myAdminProfileTitle: "我的管理员资料",
    hintEditable: "可管理的管理员会优先显示，其他管理员仅可查看。",
    emptyText: "暂无管理员",
  
    labelAdminName: "管理员名称",
    labelAdminNameSelf: "管理员名称（你）",
    adminNamePlaceholder: "请输入管理端显示名称",
    labelRole: "角色",
    labelManaged: "管理范围",
    labelCreatedBy: "创建者",
  
    modalTitle: "编辑管理员",
    modalRole: "角色",
    modalManaged: "负责管理身份",
    modalCancel: "取消",
    modalSave: "保存",
  
    btnInvite: "邀请管理员",
    btnEdit: "编辑",
    btnEditSelfName: "修改名称",
    btnDelete: "删除",
    btnRemovePermission: "移除权限",
    btnCopyCode: "复制邀请码",
    btnCopyLink: "复制链接",
    btnShare: "分享",
    btnRevokeInvite: "撤回邀请",
  
    roleSuperAdmin: "超级管理员",
    roleSeniorAdmin: "高级管理员",
    roleAdmin: "管理员",
    roleLogistics: "物流",
    roleSupplier: "供应商",
    roleVisitor: "访客",
  
    confirmTitle: "确认",
    confirmDeleteBodyPrefix: "删除管理员：",
    confirmRemoveSelfPermission: "确定要移除你自己的管理员权限吗？移除后将返回用户端。",
    confirmRemovePermissionBodyPrefix: "移除管理员权限：",
    confirmRevokeInvite: "确定要撤回此邀请吗？",
  
    toastLoadFailed: "加载失败",
    toastSaved: "已保存",
    toastSaveFailed: "保存失败",
    toastDeleted: "已删除",
    toastDeleteFailed: "删除失败",
    toastPermissionRemoved: "权限已移除",
    toastRemovePermissionFailed: "移除权限失败",
    toastMissingOpenid: "缺少 openid",
    toastSelectAtLeastOne: "请至少选择一个管理身份",
    toastPermissionDenied: "无权限",
  
    toastSelectAtLeastOneRole: "请至少选择一个身份",
    toastInviteGenerated: "邀请已生成",
    toastGenerateFailed: "生成失败",
    toastCopied: "已复制",
    toastLoadInviteFailed: "加载邀请记录失败",
    toastNoInviteCode: "没有邀请码",
    toastNoExternalLink: "目前没有可复制的外部链接",
    toastInviteRevoked: "邀请已撤回",
    toastInviteActionFailed: "邀请操作失败",
    toastInvalidExpireDays: "有效天数必须为 1 至 30 天",
  
    shareInviteTitle: "管理员邀请",
  
    loading: "加载中...",
    statusPending: "待开启",
    statusActivated: "待回复",
    statusAccepted: "已接受",
    statusExpired: "已过期"
  },

  adminDocs: {
    topBarTitle: "文件管理",
    safetyRulesTitle: "安全守则",
    safetyRulesDesc: "管理已发布的安全守则文件",
    entryGuideTitle: "进厂指南",
    entryGuideDesc: "按角色与语言管理进厂指南",
    privacyDocsTitle: "服务协议与隐私政策",
    privacyDocsDesc: "管理用户服务协议与隐私政策"
  },

  adminEntryGuide: {
    topBarTitle: "入场指引",
    loading: "加载中…",
    loadFail: "加载失败。",

    roleLabel: "身份",
    roleLogistics: "物流",
    roleSupplier: "供应商",
    roleVisitor: "访客",

    langChecklistTitle: "语言检查列",
    defaultShort: "默认",
    statusEdited: "已修改",
    statusNotEdited: "未修改",
    langMoreTitle: "语言设置",
    setAsDefault: "设为默认",

    blockLabel: "区块",
    blockTitleOptional: "区块标题（选填）",
    blockTitleOptionalPh: "可填写便于管理的内部标题",

    markdownHint: "支持 Markdown，例如：# 标题、**粗体**、- 列表、[链接](https://...)。对齐：:::center / :::right / :::justify / :::left",
    previewLabel: "预览",

    itemText: "文字",
    itemImage: "图片",
    itemFile: "文件",

    moveUp: "上移",
    moveDown: "下移",
    remove: "删除",

    addItem: "新增项目",
    uploadImage: "上传图片",
    uploadFile: "上传文件",
    reuploadImage: "重新上传图片",
    reuploadFile: "重新上传文件",
    fileName: "文件名称",
    fileNamePh: "请输入文件名称",
    textItemPh: "请输入文字内容",

    addBlock: "新增区块",
    cancel: "取消",
    save: "保存",
    reset: "重置",
    publish: "发布",
    published: "已发布",
    saved: "已保存",

    pickImageFail: "图片上传失败",
    pickFileFail: "文件上传失败",
    openImageFail: "图片打开失败",
    openFileFail: "打开文件失败",
    emailCopied: "邮箱已复制",
    linkCopied: "链接已复制"
  },

  adminSafetyRules: {
    topBarTitle: "安全规则",

    roleLabel: "身份",
    roleLogistics: "物流",
    roleSupplier: "供应商",
    roleVisitor: "访客",

    publishLabel: "已发布文件",
    docsLabel: "文件库",
    versionsLabel: "版本",

    loading: "加载中...",
    empty: "空",
    emptyPublish: "空",
    emptyDocs: "暂无文件",

    showArchived: "显示封存",
    archived: "已封存",

    preview: "预览",
    reset: "重置",
    publish: "发布",
    dirtyHint: "你有未发布的变更。",

    apply: "套用",
    applied: "已套用",

    addDoc: "新增文件库",

    title: "标题",
    titlePh: "标题",
    createBtn: "新增文件库",
    save: "保存",
    cancel: "取消",
    done: "完成",
    close: "关闭",

    adjustOrder: "调整顺序",

    manage: "管理",
    withdraw: "撤回",
    versions: "版本",

    addVersion: "新增版本",
    newVersion: "新增版本（PDF）",
    versionNamePh: "版本名称（可选）",
    versionNamePh2: "版本名称",

    uploadByLang: "按语言上传 PDF",
    pickPdf: "选择 PDF",
    pickedFiles: "已选择文件",
    defaultLang: "默认语言",
    firstAsDefaultHint: "第一个上传的文件会成为默认语言。",
    addVerHint: "请至少选择一个 PDF，并填写已上传语言的标题。",

    editVersionFiles: "编辑版本文件",
    docTitle: "文件标题",
    filesByLang: "各语言文件",
    default: "默认",
    onlyOneFileHint: "只剩一种语言文件，无法删除。你可以改为封存该版本。",

    renameVersion: "重命名版本",
    chooseVersion: "选择版本",
    selected: "已选",
    useThis: "使用",

    chooseLang: "选择语言",
    choose: "选择",

    editTitle: "修改标题",
    archive: "封存",
    unarchive: "取消封存",
    delete: "删除",
    replace: "替换",
    upload: "上传",
    setDefault: "设为默认",

    cantArchiveAppliedDoc: "已发布区正在套用，无法封存。",
    cantArchiveSelectedVersion: "无法封存当前已发布选用的版本。",

    confirmTitle: "确认",
    confirmDeletePdfPrefix: "删除",

    toastLoadFail: "加载失败",
    toastPublished: "已发布",
    toastPublishFail: "发布失败",
    toastNoPdf: "没有可用的 PDF",
    toastOpenFail: "打开失败",
    toastNoVersion: "没有可用版本",
    toastMissingTitle: "缺少标题",
    toastMissingPdfOrTitle: "缺少 PDF 或标题",
    toastFileTooLarge: "文件过大（>10MB）",
    toastChooseFail: "选择失败",
    toastCreated: "已新增",
    toastCreateFail: "新增失败",
    toastSaved: "已保存",
    toastSaveFail: "保存失败",
    toastUpdated: "已更新",
    toastDeleted: "已删除",
    toastArchived: "已封存",
    toastUnarchived: "已取消封存",
    toastOpFail: "操作失败"
  },

  adminVisitorAnalytics: {
    topBarTitle: "访客统计",
    filtersTitle: "筛选",
    filtersHint: "可用姓名 车牌 person key 搜索",
    reset: "重置",

    range: "区间",
    rangeToday: "今天",
    range7d: "近7天",
    range30d: "近30天",
    rangeAll: "不限",

    role: "身份",
    roleVisitor: "访客",
    roleSupplier: "供应商",
    roleLogistics: "物流",
    roleAll: "全部",

    status: "状态",
    statusAll: "全部",
    statusApproved: "已允许",
    statusRejected: "已拒绝",
    statusPending: "待处理",

    keywordPh: "姓名 车牌 key",
    search: "搜索",

    kpiTotal: "事件数",
    kpiApproved: "允许",
    kpiRejected: "拒绝",
    kpiAlerts: "警示",

    listTitle: "人员列表",
    listSub: "数量",
    loading: "载入中",
    empty: "没有资料",

    personKey: "人员键",
    phone: "电话",
    plate: "车牌",
    count: "次数",
    approvedCount: "允许",
    rejectedCount: "拒绝",

    listStatus: "名单",
    badgeBlack: "黑名单",
    badgeWhite: "白名单",

    unknownName: "未知",
    unknownPhone: "-",
    unknownPlate: "无车牌",
    never: "-",
    loadFail: "载入失败",
    loadMore: "载入更多",
    loadingMore: "载入中",
    noMore: "没有更多"
  },

  adminVisitorAnalyticsDetail: {
    topBarTitle: "访客详情",
    loading: "载入中",
    notFound: "查无资料",

    personKey: "人员键",
    phone: "电话",
    eventName: "登记姓名",
    plate: "车牌",
    lastSeen: "最近出现",
    listStatus: "名单",

    setWhite: "加入白名单",
    setBlack: "加入黑名单",
    clearList: "清除",
    reasonTitle: "原因",
    reasonPh: "可选",
    processing: "处理中",
    toastSuccess: "完成",
    toastFail: "失败",

    badgeBlack: "黑名单",
    badgeWhite: "白名单",
    alreadyBlack: "已是黑名单",
    alreadyWhite: "已是白名单",
    alreadyClear: "已无名单标记",

    role: "身份",

    actionCount: "操作次数",
    lastAction: "最近操作",
    showMore: "显示更多",
    showLess: "显示较少",
  
    loadingMore: "载入中",
    loadMore: "载入更多",
    noMore: "没有更多",

    historyTitle: "历史",
    totalByUser: "按人员次数",
    totalByPlate: "按车牌次数",
    rejectedCount: "拒绝次数",
    noAuditTrail: "没有稽核纪录",

    eventsTitle: "近期事件",
    noEvents: "没有事件",
    eventId: "事件ID",

    unknownName: "未知",
    unknownPhone: "-",
    unknownPlate: "无车牌",
    never: "-"
  },

  adminAuditAnalytics: {
    topBarTitle: "审核稽核",
    filtersTitle: "筛选条件",
    reset: "重置",
    range: "时间范围",
    rangeAll: "全部",
    rangeToday: "今天",
    range7d: "近 7 天",
    range30d: "近 30 天",
    adminRole: "管理员身份",
    scene: "审核场景",
    sceneEntry: "入厂",
    sceneExit: "出厂",
    decision: "审核动作",
    decisionApprove: "批准",
    decisionReject: "拒绝",
    filterAll: "全部",
    search: "搜索",
    keywordPh: "搜索管理员名称 / wechatId / openid",
    loading: "加载中...",
    loadFailed: "加载失败",
    loadingMore: "加载更多中...",
    loadMoreHint: "下滑加载更多",
    noMore: "没有更多数据",
    noData: "暂无数据",
    listTitle: "管理员审核统计",
    kpiTotalReviews: "总审核数",
    kpiActiveAdmins: "活跃审核员",
    kpiEntryApproved: "入厂批准",
    kpiEntryRejected: "入厂拒绝",
    kpiExitApproved: "出厂批准",
    kpiExitRejected: "出厂拒绝",
    roleSuper: "超级管理员",
    roleSenior: "资深管理员",
    roleAdmin: "普通管理员",
    roleLogistics: "物流",
    roleSupplier: "供应商",
    roleVisitor: "访客",
    wechatId: "Wechat ID",
    openid: "OpenID",
    managedRoles: "可管理角色",
    allManagedRoles: "全部",
    totalReviews: "总数",
    approvedCount: "批准",
    rejectedCount: "拒绝",
    entryApprovedShort: "入厂批准",
    entryRejectedShort: "入厂拒绝",
    exitApprovedShort: "出厂批准",
    exitRejectedShort: "出厂拒绝",
    rejectRate: "拒绝率",
    detail: "明细"
  },

  adminAuditAnalyticsDetail: {
    topBarTitle: "稽核明细",
    loading: "加载中...",
    loadFailed: "加载失败",
    notFound: "找不到该管理员",
    filtersTitle: "筛选条件",
    reset: "重置",
    range: "时间范围",
    rangeAll: "全部",
    rangeToday: "今天",
    range7d: "近 7 天",
    range30d: "近 30 天",
    scene: "审核场景",
    sceneEntry: "入厂",
    sceneExit: "出厂",
    decision: "审核动作",
    decisionApprove: "批准",
    decisionReject: "拒绝",
    filterAll: "全部",
    search: "搜索",
    keywordPh: "搜索事件 ID / 人名 / 车牌",
    noData: "暂无数据",
    noMore: "没有更多数据",
    loadingMore: "加载更多中...",
    loadMoreHint: "下滑加载更多",
    recordsTitle: "稽核记录",
    kpiTotalReviews: "总审核数",
    kpiApproved: "批准数",
    kpiRejected: "拒绝数",
    kpiEntryApproved: "入厂批准",
    kpiEntryRejected: "入厂拒绝",
    kpiExitApproved: "出厂批准",
    kpiExitRejected: "出厂拒绝",
    roleSuper: "超级管理员",
    roleSenior: "资深管理员",
    roleAdmin: "普通管理员",
    roleLogistics: "物流",
    roleSupplier: "供应商",
    roleVisitor: "访客",
    allManagedRoles: "全部",
    wechatId: "Wechat ID",
    openid: "OpenID",
    managedRoles: "可管理角色",
    lastAction: "最后操作时间",
    targetRole: "对象角色",
    personName: "人员名称",
    plate: "车牌",
    eventId: "事件 ID",
    unknown: "未知"
  },

  adminPrivacyDocs: {
    topBarTitle: "协议与隐私文件",
    termsDoc: "服务协议",
    privacyDoc: "隐私政策",
    createVersion: "新建版本",
    versionLabel: "版本号",
    editItemLabel: "编辑项目",
    publishedBadge: "已发布",
    archivedBadge: "已封存",
    publish: "发布",
    published: "已发布",
    publishFail: "发布失败",
    defaultLang: "默认语言",
    defaultShort: "默认",
    setDefault: "设为默认",
    uploadPdf: "上传 PDF",
    previewPdf: "预览",
    noAttachment: "暂无附件",
    openFail: "打开文件失败",
    pickFail: "选择文件失败",
    pickSuccess: "已加入暂存",
    save: "保存",
    saved: "已保存",
    saveFail: "保存失败",
    created: "版本已建立",
    createFail: "建立失败",
    loadFail: "加载失败",
    noVersion: "尚未选择版本",
    more: "更多",
    showArchived: "显示封存",
    showMore: "显示更多",
    showLess: "显示较少",
    archive: "封存",
    archived: "已封存",
    archiveFail: "封存失败",
    unarchive: "取消封存",
    unarchived: "已取消封存",
    delete: "删除",
    deleted: "已删除",
    deleteFail: "删除失败",
    deleteFile: "删除文件",
    empty: "空",
    deleteConfirmTitle: "确认删除",
    deleteVersionConfirm: "确定要删除这个版本吗？",
    cancel: "取消",
    currentPublishedBadge: "当前发布",
    historyPublishedBadge: "已发布",
    reorder: "调整顺序",
    done: "完成"
  }
};
