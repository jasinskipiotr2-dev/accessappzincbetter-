// miniprogram/i18n/cht.js
module.exports = {
  common: {
    settingsLanguage: "語言",
    settingsAbout: "關於",
    settingsSwitchUser: "用戶端",
    settingsSwitchAdmin: "管理端",
    settingsLogout: "登出",
    logoutTitle: "登出",
    logoutConfirm: "確定要登出嗎？",
    logoutOk: "登出",
    logoutCancel: "取消"
  },

  login: {
    button: "登入",
    loggingIn: "登入中..."
  },

  privacyConsent: {
    topBarTitle: "服務協議與隱私政策",
    loading: "載入中...",
    loadFail: "文件載入失敗",
    noDocs: "尚未發布文件",
    noAttachment: "暫無 PDF",
    openPdf: "開啟 PDF",
    openFail: "開啟 PDF 失敗",
    readDone: "已完成全部閱讀",
    readTodo: "請先閱讀全部文件",
    readDoneShort: "已閱讀",
    readTodoShort: "未閱讀",
    mustReadBoth: "請先閱讀全部 PDF",
    mustAgree: "請先勾選同意",
    submit: "同意並繼續",
    submitting: "提交中...",
    submitted: "已同意",
    submitFail: "提交失敗",
    termsLabel: "用戶服務協議",
    privacyLabel: "隱私政策",
    versionLabel: "版本",
    cardHint: "點擊開啟 PDF",
    currentStatus: "狀態",
    rulesTitle: "文件",
    agreeText: "我已閱讀並同意《用戶服務協議》及《隱私政策》",
    agreeDisabled: "請先閱讀全部文件後再勾選"
  },

  userHome: {
    topBarTitle: "選擇身分",
  
    logistics: "物流",
    supplier: "供應商",
    visitor: "訪客",
  
    emergencyTitle: "緊急聯絡人",
    emergencyDesc: "點擊撥打",
    emergencyPhone: "18695630504",
  
    consentTitle: "服務協議與隱私政策",
    consentVersionLabel: "版本",
    consentNotAgreed: "尚未同意",
    consentUnavailable: "無法取得",
  
    aboutTitle: "關於",
    aboutVersionLabel: "版本",
    aboutDesc: "入廠訪問與審批管理系統",
  
    inviteAcceptTitle: "管理員邀請",
    inviteCodeLabel: "邀請碼",
    inviteCodePlaceholder: "請輸入管理員邀請碼",
  
    modalClose: "關閉",
    modalCancel: "取消",
    btnVerifyInvite: "驗證邀請碼",
  
    toastMissingInviteCode: "請輸入邀請碼",
    toastInviteInvalid: "邀請碼無效或已過期",
    toastInviteVerifyFailed: "驗證邀請碼失敗"
  },

  onboarding: {
    topBarTitle: "入場流程",

    stepBasicTitle: "填寫基本資料",
    stepBasicDesc: "填寫必填資訊並提交。",
    stepSafetyTitle: "同意安全事項",
    stepSafetyDesc: "閱讀條款、勾選同意並上傳簽名。",

    todo: "未完成",
    done: "已完成",

    submit: "提交審核",
    resubmit: "修改後重新提交",
    submitHint: "完成以上兩項後才可提交審核。",
    submitted: "已提交",
    resubmitted: "已提交",

    errSubmitFail: "提交失敗",

    cancelEntry: "取消入場",
    cancelConfirmTitle: "確認取消",
    cancelConfirmBody: "取消後將無法恢復，確定要取消入場申請嗎？",
    confirm: "確定",
    cancel: "返回",
    cancelledToast: "已取消",

    safetyNotReady: "安全同意書頁面尚未完成"
  },

  basicForm: {
    topBarTitle: "填寫基本資料",
  
    saved: "已儲存",
    submit: "提交",
  
    logisticsCompany: "物流公司名稱",
    cargoInfo: "貨物資訊",
    phone: "手機號",
    plateNumberFull: "車牌號",
    phoneInvalid: "手機號必須是11碼",
    plateSuffixPh: "車牌號碼（不含前綴），例如 12345",
    plateHint: "已選擇：{{prefix}}",
  
    loadType: "裝貨/卸貨",
    load: "裝貨",
    unload: "卸貨",
    vehicleWeight: "整車重量",
    cargoWeight: "貨物重量",
    waybill: "貨運單",
    uploadImage: "新增圖片",
    uploadFile: "新增檔案",
    waybillRequired: "請上傳貨運單",
  
    name: "姓名",
    company: "公司名稱",
    purpose: "訪問事由",
    host: "邀請人/拜訪對象",
  
    // reset
    reset: "重置本頁內容",
    resetTitle: "重置",
    resetConfirm: "確定要清空本頁所有內容嗎？",
    resetOk: "重置",
    resetCancel: "取消",
    resetDone: "已重置",
  
    // Errors
    errGeneric: "請補全必填資訊",
    errName: "請填寫姓名",
    errPhone: "請填寫手機號",
    errLogCompany: "請填寫物流公司名稱",
    errCargoInfo: "請填寫貨物資訊",
    errPlateNumber: "請填寫車牌號",
    errLoadType: "請選擇裝貨/卸貨",
    errCompanyName: "請填寫公司名稱",
    errVisitPurpose: "請填寫訪問事由",
    errInvitee: "請填寫邀請人/拜訪對象",
  
    readonlyHint: "已送出審核，審核期間不可修改。僅在被拒絕後才可重新編輯。"
  },
  
  basicFormPH: {
    logisticsCompany: "例如：XX物流",
    cargoInfo: "請描述貨物資訊...",
    phone: "例如：138xxxxxxxx",
    plateNumberFull: "請輸入車牌號",
    vehicleWeight: "數字，例如：12000（kg）",
    cargoWeight: "數字，例如：8000（kg）",
    name: "請輸入姓名",
    company: "請輸入公司名稱",
    purpose: "請描述訪問事由...",
    host: "請輸入邀請人/拜訪對象"
  },

  safetyAgreement: {
    topBarTitle: "同意安全事項",
  
    rulesTitle: "安全事項",
  
    openPdf: "開啟 PDF",
    readTodo: "請滑到最底部後繼續",
    readDone: "已閱讀全部內容",
    readTodoShort: "未閱讀",
    readDoneShort: "已閱讀",
  
    agreeText: "我同意以上安全事項",
    agreeDisabled: "請先滑到最底部後才能勾選同意",
    noDocsTip: "目前沒有發布安全文件，請直接簽名。",
  
    signatureTitle: "簽名",
    signaturePlaceholder: "點擊簽名",
    signBtn: "簽名",
    clearSignBtn: "清除",
  
    submit: "提交",
  
    signPadTitle: "請手寫簽名",
    padClear: "清除",
    padCancel: "取消",
    padSave: "儲存",
  
    signSaved: "已儲存",
    signSaveFail: "儲存失敗",
  
    errNeedRead: "請先滑到最底部",
    errNeedAgree: "請勾選同意",
    errNeedSign: "請簽名後再提交",
    errSubmitFail: "提交失敗",
    errUploadFail: "上傳失敗",
  
    submitted: "已提交",

    readonlyHint: "已送出審核，審核期間不可修改。僅在被拒絕後才可重新提交。",
    signatureLoading: "簽名載入中..."
  },

  events: {
    topBarTitle: "入場紀錄",
  
    loading: "載入中...",
    noMore: "沒有更多紀錄",
    emptyTitle: "目前沒有紀錄",
    emptyDesc: "點擊右下角「+」建立新的入場事件",
  
    itemSummaryFallback: "點擊查看詳情",
    todoOpenDetail: "目前狀態暫不支援操作",
    loadFail: "載入紀錄失敗",
  
    statusEntryPending: "入廠審核中",
    statusEntryApproved: "入廠核准",
    statusExitPending: "出廠審核中",
    statusExitApproved: "出廠核准",
    statusEntryRejected: "入廠拒絕",
    statusExitRejected: "出廠拒絕",
    statusCancelled: "已取消",
    statusUnknown: "未知狀態"
  },

  adminHome: {
    topBarTitle: "管理後台",

    levelLabel: "權限等級",
    roleSuper: "超級管理員",
    roleSenior: "資深管理員",
    roleAdmin: "管理員",

    reviewTitle: "出入審核",
    reviewDesc: "審核並放行出入廠申請。",

    visitorTitle: "訪客統計",
    visitorDesc: "查看訪客狀況、歷史事件與封鎖名單。",

    docsTitle: "文檔管理",
    docsDesc: "更新安全規範與內部表單。",

    auditTitle: "審核稽核",
    auditDesc: "調閱稽核紀錄與審核歷程。",

    manageTitle: "管理權限",
    manageDesc: "管理管理員帳號與權限配置。",

    toastNoPermission: "權限不足",
    toastComingSoon: "功能開發中"
  },

  adminEventCenter: {
    topBarTitle: "出入審核",
    tabPending: "待審核",
    tabApproved: "通過",
    tabRejected: "拒絕",
    tabCancelled: "取消",
  
    roleLogistics: "物流",
    roleSupplier: "供應商",
    roleVisitor: "訪客",
    roleUnknown: "未知",
  
    unknownName: "未知姓名",
    unknownPlate: "無車牌",
  
    loading: "載入中...",
    emptyTitle: "目前沒有紀錄",
    emptyDesc: "此標籤頁沒有事件。",
    noMore: "沒有更多了",
    loadFail: "載入失敗",
  
    top: "Top",
    todoOpenDetail: "詳情頁（待做）",
  
    searchPlaceholder: "搜尋：姓名 / 手機 / 車牌 / 事件ID",
    startDate: "開始日期",
    endDate: "結束日期",
    dateTo: "至",
    apply: "篩選",
    clear: "清除",
    invalidDate: "日期範圍不正確",
    filterOn: "已啟用篩選",

    badgeBlack: "黑名單",
    badgeWhite: "白名單"
  },

  adminEventDetail: {
    topBarTitle: "事件詳情",
    loading: "載入中...",
    loadFail: "載入失敗",

    notFoundTitle: "未找到",
    notFoundDesc: "此事件不存在，或你沒有權限存取。",

    // Summary card
    summaryTitle: "概覽",
    role: "身分",
    name: "姓名",
    plate: "車牌號",
    submittedAt: "送出時間",
    updatedAt: "更新時間",
    eventId: "事件ID",

    // Sections
    basicTitle: "基本表單",
    safetyTitle: "安全協議",
    adminTitle: "管理資訊",
    historyTitle: "歷史紀錄",

    // Basic form
    noBasic: "暫無基本表單資料",
    attachments: "附件",
    attachmentHint: "示範模式下，附件僅顯示檔名。",
    basicFormId: "基本表單ID",

    // Safety
    noSafety: "暫無安全協議資料",
    agreed: "已同意",
    yes: "是",
    no: "否",
    safetyId: "安全協議ID",
    rulesText: "規則內容",
    signature: "簽名",
    signatureHint: "示範模式下，簽名以本機暫存路徑儲存。",

    // ✅ Exit review (only in exit flow)
    exitReviewTitle: "出廠審核",
    exitNoForm: "暫無出廠表單資料",
    exitAttachments: "附件",
    exitFormId: "出廠表單ID",
    exitAdminFillHint: "供應商/訪客：建議管理員記錄本次事由/活動內容。",

    // ✅ Exit note editor
    exitNoteTitle: "管理員記錄",
    exitNoteHint: "供應商/訪客必填；物流可選。",
    exitNotePlaceholder: "例如：維修項、會議主題、來訪摘要…",
    exitNoteRequired: "請先填寫記錄",
    exitNoteSave: "儲存",
    exitNoteSaving: "儲存中...",

    // ✅ 貨運單（管理員）
    waybillTitle: "貨運單",
    openWaybill: "開啟貨運單",
    openFile: "打開文件",
    opening: "開啟中...",
    waybillHint: "開啟已產生的貨運單 PDF。",
    waybillCloudPath: "雲端路徑",
    waybillNotReady: "PDF 尚未準備好。",
    generating: "產生中...",
    retrying: "重試中...",
    openFail: "開啟失敗",
    waybillUnavailable: "只有物流身分才提供貨運單。",

    // Admin meta
    openid: "OpenID",
    status: "狀態",
    reviewedBy: "審核人",
    reviewNote: "審核備註",
    violationCount: "違規次數",
    hasRecord: "有紀錄",

    // History
    totalByUser: "該使用者累計次數",
    totalByPlate: "該車牌累計次數",
    rejectedCount: "拒絕次數",
    noAuditTrail: "暫無稽核紀錄",

    // Fallbacks
    auditItemFallback: "狀態已更新",
    unknownName: "未知",
    unknownPlate: "無車牌",

    approveEntry: "核准入廠",
    rejectEntry: "駁回入廠",
    approveExit: "核准出廠",
    rejectExit: "駁回出廠",

    confirmApproveEntryTitle: "核准入廠",
    confirmApproveEntryBody: "確定核准此入廠申請？",
    confirmRejectEntryTitle: "駁回入廠",
    confirmRejectEntryBody: "確定駁回此入廠申請？",
    confirmApproveExitTitle: "核准出廠",
    confirmApproveExitBody: "確定核准此出廠申請？",
    confirmRejectExitTitle: "駁回出廠",
    confirmRejectExitBody: "確定駁回此出廠申請？",

    processing: "處理中...",
    noReviewAction: "此事件目前狀態不可審核。",

    toastSuccess: "完成",
    toastFail: "操作失敗",

    confirm: "確認",
    back: "返回",

    badgeBlack: "黑名單",
    badgeWhite: "白名單"
  },

  entryInfo: {
    topBarTitle: "入廠資訊",
    loading: "載入中…",
    loadFail: "載入失敗",
    notFoundTitle: "找不到",
    notFoundDesc: "此事件不存在或你沒有權限查看。",
  
    gateTitle: "指定門禁",
    gateFallback: "管理員尚未發布。",
    mapTitle: "地圖",
    noteTitle: "說明",
    noteFallback: "暫無說明。",
  
    applyExit: "申請出廠",
    exitPendingHint: "已提交出廠申請，等待審核。",
  
    approvedHeroText: "已核准",
    approvedTitle: "入廠已核准",
    approvedDesc: "請在門口出示此頁面，下方時間會每秒即時更新。",
    approvedPendingDesc: "請以此頁面顯示的最新狀態為準。",
  
    statusLabel: "狀態",
    approvalTimeLabel: "提交時間",
    scrollForEntryInfo: "向下滑動查看入廠指引",
    entryGuideTitle: "入廠指引",
  
    liveClockHint: "目前時間每秒即時更新",
    openFail: "開啟失敗",
    emailCopied: "信箱已複製",
    fileLinkCopied: "連結已複製"
  },

  offboarding: {
    topBarTitle: "出廠申請",
    loading: "載入中…",
    notFoundTitle: "找不到",
    notFoundDesc: "此事件不存在或你沒有權限查看。",
    todo: "未完成",
    done: "已完成",
    stepExitFormTitle: "貨運單 / 出廠表",
    stepExitFormDesc: "填寫出廠所需的貨運單資訊。",
    stepNoNeedTitle: "無需填寫",
    stepNoNeedDesc: "此身分無需填寫出廠表單。",
    noNeedToast: "無需填寫",
    submit: "提交審核",
    resubmit: "修改及重新提交",
    submitted: "已提交",
    pendingHint: "已提交，等待管理員審核。",
    pendingNoEditToast: "審核中，暫不允許修改。",
    submitHintNeedExitForm: "請先完成貨運單填寫。",
    submitHintGeneric: "資料不完整。",
    cancelExit: "取消出廠",
    cancelConfirmTitle: "確認",
    cancelConfirmBody: "取消出廠申請並回到入廠核准狀態？",
    cancelledToast: "已取消"
  },

  exitForm: {
    topBarTitle: "貨運單填寫",
    notAllowedTitle: "不可用",
    notAllowedDesc: "此身分無需填寫此表單。",
  
    trackingNumber: "追蹤號碼",
    trackingNumberPh: "請輸入追蹤號碼",
    errTrackingNumber: "請填寫追蹤號碼",
  
    senderName: "寄件人姓名",
    senderNamePh: "請輸入寄件人姓名",
    errSenderName: "請填寫寄件人姓名",
  
    senderPhone: "寄件人電話",
    senderPhonePh: "請輸入寄件人電話",
    errSenderPhone: "請填寫寄件人電話",
  
    senderAddress: "寄件人地址",
    senderAddressPh: "請輸入寄件人地址",
    errSenderAddress: "請填寫寄件人地址",
  
    receiverName: "收件人姓名",
    receiverNamePh: "請輸入收件人姓名",
    errReceiverName: "請填寫收件人姓名",
  
    receiverPhone: "收件人電話",
    receiverPhonePh: "請輸入收件人電話",
    errReceiverPhone: "請填寫收件人電話",
  
    receiverAddress: "收件人地址",
    receiverAddressPh: "請輸入收件人地址",
    errReceiverAddress: "請填寫收件人地址",
  
    cargoDesc: "貨物描述",
    cargoDescPh: "請描述物品內容、數量、重量、價值等",
    errCargoDesc: "請填寫貨物描述",
  
    cargoQty: "數量",
    cargoQtyPh: "請輸入數量（可選）",
  
    cargoWeight: "重量",
    cargoWeightPh: "請輸入重量（可選）",
  
    cargoValue: "申報價值",
    cargoValuePh: "請輸入價值（可選）",
  
    shippingMethod: "運送方式",
    shippingMethodPh: "陸運 / 空運",
    errShippingMethod: "請填寫運送方式",
  
    eta: "預計送達時間",
    etaPh: "請輸入預計送達時間（可選）",
  
    shippingFee: "運費",
    shippingFeePh: "請輸入運費（可選）",
  
    hsCode: "貨物代碼（HS Code）",
    hsCodePh: "請輸入 HS Code（可選）",
  
    specialMarks: "特殊標示",
    specialMarksPh: "如易碎、溫控等（可選）",
  
    attachments: "附件",
    uploadPhoto: "上傳照片",
    uploadFile: "上傳檔案",
    errAttachments: "請至少上傳一份附件",
    phoneInvalid: "手機號必須為11位數字",
    errAttachmentsMax: "最多只能上傳5個附件",
    attachHint: "請上傳1–5個檔案，點擊檔案可預覽。",
    previewNotSupported: "暫不支援預覽",
  
    submit: "保存",
    reset: "重置",
    savedOk: "已保存",
  
    resetTitle: "重置",
    resetConfirm: "確認重置本頁所有內容？",
    resetOk: "重置",
    resetCancel: "取消",
    resetDone: "已重置",

    readonlyHint: "已提交審核，暫時無法修改。"
  },  

  exitInfo: {
    topBarTitle: "出廠資訊",
    loading: "載入中…",
    loadFail: "載入失敗。",

    summaryTitle: "摘要",
    eventId: "事件編號",
    entryApprovedAt: "入廠核准時間",
    exitApprovedAt: "出廠核准時間",
    visitReasonLabel: "訪問事由",
    adminRecord: "管理員紀錄",

    exitFormTitle: "出廠表單",
    exitFormLoading: "正在載入出廠表單…",
    waybillNo: "物流單號",
    cargoOutInfo: "出廠貨物資訊",

    waybillTitle: "貨運單",
    downloadPdf: "下載 PDF",

    exportTitle: "匯出",
    exportPdf: "下載 PDF",
    pdfNotReadyHint: "PDF 尚未產生。",

    openFail: "開啟失敗",
    demoPdfTodo: "PDF 下載（待完成）",
    generating: "產生中…",
    retrying: "重試中…",
    callFail: "撥號失敗",

    exitPermitBadge: "出廠許可",
    exitPendingBadge: "出廠狀態",
    exitPermitTitle: "出廠已核准",
    exitPendingTitle: "出廠審核中",
    exitPermitDesc: "你可以依現場指示離場。",
    exitPendingDesc: "請先等待核准後再離場。",

    trackingNumber: "物流單號",
    receiverName: "收件人姓名",
    receiverPhone: "收件人電話",
    receiverAddress: "收件人地址",

    cargoDesc: "貨物資訊",
    cargoQty: "貨物數量",
    cargoWeight: "貨物重量",
    specialMarks: "特殊標記"
  },

  adminInviteAccept: {
    topBarTitle: "管理員邀請",

    invalidText: "邀請不存在、已過期，或目前不可使用。",
    btnGoHome: "回首頁",

    loadingText: "正在載入邀請...",

    fromLabel: "邀請人",
    roleLabel: "角色",
    managedLabel: "管理範圍",

    btnAccept: "接受",
    btnReject: "拒絕",

    roleLogistics: "物流",
    roleSupplier: "供應商",
    roleVisitor: "訪客",

    adminNameLabel: "管理員名稱",
    adminNamePlaceholder: "請輸入管理端顯示名稱",
    adminNameHint: "此名稱會顯示在權限管理與審核紀錄中。",

    toastAccepted: "已接受",
    toastRejected: "已拒絕",
    toastLoadFailed: "載入失敗",
    toastFailed: "操作失敗"
  },

  adminManage: {
    topBarTitle: "權限管理",
  
    invitePanelTitle: "邀請管理員",
    invitePanelSubtitle: "建立新的管理員邀請，並查看目前仍有效或已接受的邀請紀錄。",
    inviteHistoryTitle: "邀請紀錄",
    inviteEmptyText: "目前沒有可顯示的邀請紀錄",
  
    inviteModalTitle: "邀請管理員",
    inviteRole: "邀請身分",
    inviteManaged: "負責管理身分",
    invitePickerPlaceholder: "請選擇",
    inviteExpireDaysLabel: "有效天數",
    inviteExpireDaysPlaceholder: "請輸入天數",
    inviteExpireDaysHint: "可設定 1 至 30 天，預設 1 天。",
    inviteGenerate: "產生邀請",
    inviteGeneratedHint: "可直接使用分享按鈕送出邀請，也可以複製邀請碼。",
  
    inviteTargetRoleLabel: "邀請身分",
    inviteManagedLabel: "管理範圍",
    inviteStatusLabel: "狀態",
    inviteCreatedLabel: "建立時間",
    inviteExpiresLabel: "到期時間",
    inviteCodeLabel: "邀請碼",
    inviteLinkLabel: "邀請連結",
    inviteLinkUnavailable: "目前沒有可直接複製的外部連結，請使用分享按鈕。",
    inviteAcceptedByLabel: "接受者",
    inviteAcceptedAtLabel: "接受時間",
  
    permissionSectionTitle: "權限管理",
    myAdminProfileTitle: "我的管理員資料",
    hintEditable: "可管理的管理員會優先顯示，其他管理員僅可查看。",
    emptyText: "沒有管理員",
  
    labelAdminName: "管理員名稱",
    labelAdminNameSelf: "管理員名稱（你）",
    adminNamePlaceholder: "請輸入管理端顯示名稱",
    labelRole: "角色",
    labelManaged: "管理範圍",
    labelCreatedBy: "建立者",
  
    modalTitle: "編輯管理員",
    modalRole: "角色",
    modalManaged: "負責管理身分",
    modalCancel: "取消",
    modalSave: "儲存",
  
    btnInvite: "邀請管理員",
    btnEdit: "編輯",
    btnEditSelfName: "修改名稱",
    btnDelete: "刪除",
    btnRemovePermission: "移除權限",
    btnCopyCode: "複製邀請碼",
    btnCopyLink: "複製連結",
    btnShare: "分享",
    btnRevokeInvite: "撤回邀請",
  
    roleSuperAdmin: "超級管理員",
    roleSeniorAdmin: "高級管理員",
    roleAdmin: "管理員",
    roleLogistics: "物流",
    roleSupplier: "供應商",
    roleVisitor: "訪客",
  
    confirmTitle: "確認",
    confirmDeleteBodyPrefix: "刪除管理員：",
    confirmRemoveSelfPermission: "確定要移除你自己的管理員權限嗎？移除後將返回使用者端。",
    confirmRemovePermissionBodyPrefix: "移除管理員權限：",
    confirmRevokeInvite: "確定要撤回此邀請嗎？",
  
    toastLoadFailed: "載入失敗",
    toastSaved: "已儲存",
    toastSaveFailed: "儲存失敗",
    toastDeleted: "已刪除",
    toastDeleteFailed: "刪除失敗",
    toastPermissionRemoved: "權限已移除",
    toastRemovePermissionFailed: "移除權限失敗",
    toastMissingOpenid: "缺少 openid",
    toastSelectAtLeastOne: "請至少選擇一個管理身分",
    toastPermissionDenied: "無權限",
  
    toastSelectAtLeastOneRole: "請至少選擇一個身分",
    toastInviteGenerated: "邀請已產生",
    toastGenerateFailed: "產生失敗",
    toastCopied: "已複製",
    toastLoadInviteFailed: "載入邀請紀錄失敗",
    toastNoInviteCode: "沒有邀請碼",
    toastNoExternalLink: "目前沒有可複製的外部連結",
    toastInviteRevoked: "邀請已撤回",
    toastInviteActionFailed: "邀請操作失敗",
    toastInvalidExpireDays: "有效天數必須為 1 至 30 天",
  
    shareInviteTitle: "管理員邀請",
  
    loading: "載入中...",
    statusPending: "待開啟",
    statusActivated: "待回覆",
    statusAccepted: "已接受",
    statusExpired: "已過期"
  },

  adminDocs: {
    topBarTitle: "文件管理",
    safetyRulesTitle: "安全守則",
    safetyRulesDesc: "管理已發布的安全守則文件",
    entryGuideTitle: "進廠指南",
    entryGuideDesc: "依角色與語言管理進廠指南",
    privacyDocsTitle: "服務協議與隱私政策",
    privacyDocsDesc: "管理用戶服務協議與隱私政策"
  },

  adminEntryGuide: {
    topBarTitle: "入場指引",
    loading: "載入中…",
    loadFail: "載入失敗。",

    roleLabel: "身份",
    roleLogistics: "物流",
    roleSupplier: "供應商",
    roleVisitor: "訪客",

    langChecklistTitle: "語言檢查列",
    defaultShort: "默認",
    statusEdited: "已修改",
    statusNotEdited: "未修改",
    langMoreTitle: "語言設定",
    setAsDefault: "設為默認",

    blockLabel: "區塊",
    blockTitleOptional: "區塊標題（選填）",
    blockTitleOptionalPh: "可填寫便於管理的內部標題",

    markdownHint: "支援 Markdown，例如：# 標題、**粗體**、- 清單、[連結](https://...)。對齊：:::center / :::right / :::justify / :::left",
    previewLabel: "預覽",

    itemText: "文字",
    itemImage: "圖片",
    itemFile: "文件",

    moveUp: "上移",
    moveDown: "下移",
    remove: "刪除",

    addItem: "新增項目",
    uploadImage: "上傳圖片",
    uploadFile: "上傳檔案",
    reuploadImage: "重新上傳圖片",
    reuploadFile: "重新上傳檔案",
    fileName: "檔案名稱",
    fileNamePh: "請輸入檔案名稱",
    textItemPh: "請輸入文字內容",

    addBlock: "新增區塊",
    cancel: "取消",
    save: "保存",
    reset: "重置",
    publish: "發布",
    published: "已發布",
    saved: "已保存",

    pickImageFail: "圖片上傳失敗",
    pickFileFail: "檔案上傳失敗",
    openImageFail: "圖片開啟失敗",
    openFileFail: "開啟檔案失敗",
    emailCopied: "信箱已複製",
    linkCopied: "連結已複製"
  },

  adminSafetyRules: {
    topBarTitle: "安全規則",

    roleLabel: "身份",
    roleLogistics: "物流",
    roleSupplier: "供應商",
    roleVisitor: "訪客",

    publishLabel: "已發布文件",
    docsLabel: "文件庫",
    versionsLabel: "版本",

    loading: "載入中...",
    empty: "空",
    emptyPublish: "空",
    emptyDocs: "暫無文件",

    showArchived: "顯示封存",
    archived: "已封存",

    preview: "預覽",
    reset: "重置",
    publish: "發布",
    dirtyHint: "你有未發布的變更。",

    apply: "套用",
    applied: "已套用",

    addDoc: "新增文件庫",

    title: "標題",
    titlePh: "標題",
    createBtn: "新增文件庫",
    save: "儲存",
    cancel: "取消",
    done: "完成",
    close: "關閉",

    adjustOrder: "調整順序",

    manage: "管理",
    withdraw: "撤回",
    versions: "版本",

    addVersion: "新增版本",
    newVersion: "新增版本（PDF）",
    versionNamePh: "版本名稱（可選）",
    versionNamePh2: "版本名稱",

    uploadByLang: "依語言上傳 PDF",
    pickPdf: "選擇 PDF",
    pickedFiles: "已選擇檔案",
    defaultLang: "預設語言",
    firstAsDefaultHint: "第一個上傳的檔案會成為預設語言。",
    addVerHint: "請至少選擇一個 PDF，並填寫已上傳語言的標題。",

    editVersionFiles: "編輯版本檔案",
    docTitle: "文件標題",
    filesByLang: "各語言檔案",
    default: "預設",
    onlyOneFileHint: "只剩一種語言檔案，無法刪除。你可以改為封存該版本。",

    renameVersion: "重新命名版本",
    chooseVersion: "選擇版本",
    selected: "已選",
    useThis: "使用",

    chooseLang: "選擇語言",
    choose: "選擇",

    editTitle: "修改標題",
    archive: "封存",
    unarchive: "取消封存",
    delete: "刪除",
    replace: "替換",
    upload: "上傳",
    setDefault: "設為預設",

    cantArchiveAppliedDoc: "已發布區正在套用，無法封存。",
    cantArchiveSelectedVersion: "無法封存目前已發布選用的版本。",

    confirmTitle: "確認",
    confirmDeletePdfPrefix: "刪除",

    toastLoadFail: "載入失敗",
    toastPublished: "已發布",
    toastPublishFail: "發布失敗",
    toastNoPdf: "沒有可用的 PDF",
    toastOpenFail: "開啟失敗",
    toastNoVersion: "沒有可用版本",
    toastMissingTitle: "缺少標題",
    toastMissingPdfOrTitle: "缺少 PDF 或標題",
    toastFileTooLarge: "檔案過大（>10MB）",
    toastChooseFail: "選擇失敗",
    toastCreated: "已新增",
    toastCreateFail: "新增失敗",
    toastSaved: "已儲存",
    toastSaveFail: "儲存失敗",
    toastUpdated: "已更新",
    toastDeleted: "已刪除",
    toastArchived: "已封存",
    toastUnarchived: "已取消封存",
    toastOpFail: "操作失敗"
  },

  adminVisitorAnalytics: {
    topBarTitle: "訪客統計",
    filtersTitle: "篩選",
    filtersHint: "可用姓名 車牌 person key 搜尋",
    reset: "重置",

    range: "區間",
    rangeToday: "今天",
    range7d: "近7天",
    range30d: "近30天",
    rangeAll: "不限",

    role: "身分",
    roleVisitor: "訪客",
    roleSupplier: "供應商",
    roleLogistics: "物流",
    roleAll: "全部",

    status: "狀態",
    statusAll: "全部",
    statusApproved: "已允許",
    statusRejected: "已拒絕",
    statusPending: "待處理",

    keywordPh: "姓名 車牌 key",
    search: "搜尋",

    kpiTotal: "事件數",
    kpiApproved: "允許",
    kpiRejected: "拒絕",
    kpiAlerts: "警示",

    listTitle: "人員列表",
    listSub: "數量",
    loading: "載入中",
    empty: "沒有資料",

    personKey: "人員鍵",
    phone: "電話",
    plate: "車牌",
    count: "次數",
    approvedCount: "允許",
    rejectedCount: "拒絕",

    listStatus: "名單",
    badgeBlack: "黑名單",
    badgeWhite: "白名單",

    unknownName: "未知",
    unknownPhone: "-",
    unknownPlate: "無車牌",
    never: "-",
    loadFail: "載入失敗",
    loadMore: "載入更多",
    loadingMore: "載入中",
    noMore: "沒有更多"
  },

  adminVisitorAnalyticsDetail: {
    topBarTitle: "訪客詳情",
    loading: "載入中",
    notFound: "查無資料",

    personKey: "人員鍵",
    phone: "電話",
    eventName: "登記姓名",
    plate: "車牌",
    lastSeen: "最近出現",
    listStatus: "名單",

    setWhite: "加入白名單",
    setBlack: "加入黑名單",
    clearList: "清除",
    reasonTitle: "原因",
    reasonPh: "可選",
    processing: "處理中",
    toastSuccess: "完成",
    toastFail: "失敗",

    badgeBlack: "黑名單",
    badgeWhite: "白名單",
    alreadyBlack: "已是黑名單",
    alreadyWhite: "已是白名單",
    alreadyClear: "已無名單標記",

    role: "身分",

    actionCount: "操作次數",
    lastAction: "最近操作",
    showMore: "顯示更多",
    showLess: "顯示較少",
  
    loadingMore: "載入中",
    loadMore: "載入更多",
    noMore: "沒有更多",

    historyTitle: "歷史",
    totalByUser: "按人次數",
    totalByPlate: "按車牌次數",
    rejectedCount: "拒絕次數",
    noAuditTrail: "沒有稽核紀錄",

    eventsTitle: "近期事件",
    noEvents: "沒有事件",
    eventId: "事件ID",

    unknownName: "未知",
    unknownPhone: "-",
    unknownPlate: "無車牌",
    never: "-"
  },

  adminAuditAnalytics: {
    topBarTitle: "審核稽核",
    filtersTitle: "篩選條件",
    reset: "重設",
    range: "時間範圍",
    rangeAll: "全部",
    rangeToday: "今天",
    range7d: "近 7 天",
    range30d: "近 30 天",
    adminRole: "管理員身分",
    scene: "審核場景",
    sceneEntry: "入廠",
    sceneExit: "出廠",
    decision: "審核動作",
    decisionApprove: "核准",
    decisionReject: "拒絕",
    filterAll: "全部",
    search: "搜尋",
    keywordPh: "搜尋管理員名稱 / wechatId / openid",
    loading: "載入中...",
    loadFailed: "載入失敗",
    loadingMore: "載入更多中...",
    loadMoreHint: "往下滑載入更多",
    noMore: "沒有更多資料",
    noData: "目前沒有資料",
    listTitle: "管理員審核統計",
    kpiTotalReviews: "總審核數",
    kpiActiveAdmins: "活躍審核員",
    kpiEntryApproved: "入廠核准",
    kpiEntryRejected: "入廠拒絕",
    kpiExitApproved: "出廠核准",
    kpiExitRejected: "出廠拒絕",
    roleSuper: "超級管理員",
    roleSenior: "資深管理員",
    roleAdmin: "一般管理員",
    roleLogistics: "物流",
    roleSupplier: "供應商",
    roleVisitor: "訪客",
    wechatId: "Wechat ID",
    openid: "OpenID",
    managedRoles: "可管理角色",
    allManagedRoles: "全部",
    totalReviews: "總數",
    approvedCount: "核准",
    rejectedCount: "拒絕",
    entryApprovedShort: "入廠核准",
    entryRejectedShort: "入廠拒絕",
    exitApprovedShort: "出廠核准",
    exitRejectedShort: "出廠拒絕",
    rejectRate: "拒絕率",
    detail: "明細"
  },

  adminAuditAnalyticsDetail: {
    topBarTitle: "稽核明細",
    loading: "載入中...",
    loadFailed: "載入失敗",
    notFound: "找不到此管理員",
    filtersTitle: "篩選條件",
    reset: "重設",
    range: "時間範圍",
    rangeAll: "全部",
    rangeToday: "今天",
    range7d: "近 7 天",
    range30d: "近 30 天",
    scene: "審核場景",
    sceneEntry: "入廠",
    sceneExit: "出廠",
    decision: "審核動作",
    decisionApprove: "核准",
    decisionReject: "拒絕",
    filterAll: "全部",
    search: "搜尋",
    keywordPh: "搜尋事件 ID / 人名 / 車牌",
    noData: "目前沒有資料",
    noMore: "沒有更多資料",
    loadingMore: "載入更多中...",
    loadMoreHint: "往下滑載入更多",
    recordsTitle: "稽核紀錄",
    kpiTotalReviews: "總審核數",
    kpiApproved: "核准數",
    kpiRejected: "拒絕數",
    kpiEntryApproved: "入廠核准",
    kpiEntryRejected: "入廠拒絕",
    kpiExitApproved: "出廠核准",
    kpiExitRejected: "出廠拒絕",
    roleSuper: "超級管理員",
    roleSenior: "資深管理員",
    roleAdmin: "一般管理員",
    roleLogistics: "物流",
    roleSupplier: "供應商",
    roleVisitor: "訪客",
    allManagedRoles: "全部",
    wechatId: "Wechat ID",
    openid: "OpenID",
    managedRoles: "可管理角色",
    lastAction: "最後操作時間",
    targetRole: "對象角色",
    personName: "人員名稱",
    plate: "車牌",
    eventId: "事件 ID",
    unknown: "未知"
  },

  adminPrivacyDocs: {
    topBarTitle: "協議與隱私文件",
    termsDoc: "服務協議",
    privacyDoc: "隱私政策",
    createVersion: "新增版本",
    versionLabel: "版本號",
    editItemLabel: "編輯項目",
    publishedBadge: "已發布",
    archivedBadge: "已封存",
    publish: "發布",
    published: "已發布",
    publishFail: "發布失敗",
    defaultLang: "預設語言",
    defaultShort: "默認",
    setDefault: "設為默認",
    uploadPdf: "上傳 PDF",
    previewPdf: "預覽",
    noAttachment: "暫無附件",
    openFail: "開啟文件失敗",
    pickFail: "選擇文件失敗",
    pickSuccess: "已加入暫存",
    save: "儲存",
    saved: "已儲存",
    saveFail: "儲存失敗",
    created: "版本已建立",
    createFail: "建立失敗",
    loadFail: "載入失敗",
    noVersion: "尚未選擇版本",
    more: "更多",
    showArchived: "顯示封存",
    showMore: "顯示更多",
    showLess: "顯示較少",
    archive: "封存",
    archived: "已封存",
    archiveFail: "封存失敗",
    unarchive: "取消封存",
    unarchived: "已取消封存",
    delete: "刪除",
    deleted: "已刪除",
    deleteFail: "刪除失敗",
    deleteFile: "刪除檔案",
    empty: "空",
    deleteConfirmTitle: "確認刪除",
    deleteVersionConfirm: "確定要刪除這個版本嗎？",
    cancel: "取消",
    currentPublishedBadge: "目前發布",
    historyPublishedBadge: "已發布",
    reorder: "調整順序",
    done: "完成"
  }
};
