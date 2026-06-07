// miniprogram/i18n/index.js
const eng = require("./eng");
const chs = require("./chs");
const cht = require("./cht");

const LANG_MAP = {
  eng,
  chs,
  cht
};

const LANG_OPTIONS = [
  { code: "eng", label: "English" },
  { code: "chs", label: "中文" },
  { code: "cht", label: "中文(繁體)" }
];

const NAMESPACE_MAP = {
  user_home: "userHome",
  basic_form: "basicForm",
  safety_agreement: "safetyAgreement",
  privacy_consent: "privacyConsent",

  admin_home: "adminHome",
  admin_event_center: "adminEventCenter",
  admin_event_detail: "adminEventDetail",
  admin_docs: "adminDocs",
  admin_entry_guide: "adminEntryGuide",
  admin_safety_rules: "adminSafetyRules",
  admin_privacy_docs: "adminPrivacyDocs",
  admin_manage: "adminManage",
  admin_invite: "adminInvite",
  admin_invite_accept: "adminInviteAccept",
  admin_visitor_analytics: "adminVisitorAnalytics",
  admin_visitor_analytics_detail: "adminVisitorAnalyticsDetail",
  admin_audit_analytics: "adminAuditAnalytics",
  admin_audit_analytics_detail: "adminAuditAnalyticsDetail"
};

function getLang() {
  return wx.getStorageSync("lang") || "";
}

function setLang(lang) {
  if (!LANG_MAP[lang]) return;

  wx.setStorageSync("lang", lang);
}

function detectSystemLang() {
  try {
    const sys = wx.getSystemInfoSync();
    const l = String(sys.language || "").toLowerCase();

    if (l === "zh_tw" || l === "zh-hant" || l.includes("hant")) return "cht";
    if (l === "zh_cn" || l === "zh-hans" || l === "zh" || l.startsWith("zh")) return "chs";

    return "eng";
  } catch (_) {
    return "eng";
  }
}

// Initialize language once in miniprogram/app.js onLaunch.
function initLang() {
  let lang = getLang();

  if (!lang || !LANG_MAP[lang]) {
    lang = detectSystemLang();
    setLang(lang);
  }

  return lang;
}

function getLangOptions() {
  return LANG_OPTIONS.slice();
}

// Content docs use the same language options as UI text.
function getContentLangOptions() {
  return getLangOptions();
}

function getSupportedLangCodes() {
  return getContentLangOptions().map((x) => x.code).filter(Boolean);
}

function langToLabel(lang) {
  const hit = LANG_OPTIONS.find((x) => x.code === lang);

  return hit ? hit.label : "English";
}

function t(keyPath) {
  const lang = getLang();
  const obj = LANG_MAP[lang] || LANG_MAP.eng;
  const keys = String(keyPath || "").split(".");

  let result = obj;

  for (const k of keys) {
    result = result ? result[k] : "";
  }

  return result || "";
}

function buildI18n(namespace) {
  const ns = NAMESPACE_MAP[namespace] || namespace;

  switch (ns) {
    case "common":
      return {
        settingsLanguage: t("common.settingsLanguage"),
        settingsAbout: t("common.settingsAbout"),
        settingsSwitchUser: t("common.settingsSwitchUser"),
        settingsSwitchAdmin: t("common.settingsSwitchAdmin"),
        settingsLogout: t("common.settingsLogout"),

        logoutTitle: t("common.logoutTitle"),
        logoutConfirm: t("common.logoutConfirm"),
        logoutOk: t("common.logoutOk"),
        logoutCancel: t("common.logoutCancel")
      };

    case "login":
      return {
        loginButton: t("login.button"),
        loggingIn: t("login.loggingIn") || "Logging in."
      };

    case "privacyConsent":
      return {
        topBarTitle: t("privacyConsent.topBarTitle"),

        loading: t("privacyConsent.loading"),
        loadFail: t("privacyConsent.loadFail"),
        noDocs: t("privacyConsent.noDocs"),
        noAttachment: t("privacyConsent.noAttachment"),

        termsLabel: t("privacyConsent.termsLabel"),
        privacyLabel: t("privacyConsent.privacyLabel"),
        versionLabel: t("privacyConsent.versionLabel"),
        cardHint: t("privacyConsent.cardHint"),
        currentStatus: t("privacyConsent.currentStatus"),
        rulesTitle: t("privacyConsent.rulesTitle"),

        openPdf: t("privacyConsent.openPdf"),
        openFail: t("privacyConsent.openFail"),
        readDone: t("privacyConsent.readDone"),
        readTodo: t("privacyConsent.readTodo"),
        readDoneShort: t("privacyConsent.readDoneShort"),
        readTodoShort: t("privacyConsent.readTodoShort"),

        agreeText: t("privacyConsent.agreeText"),
        agreeDisabled: t("privacyConsent.agreeDisabled"),
        mustReadBoth: t("privacyConsent.mustReadBoth"),
        mustAgree: t("privacyConsent.mustAgree"),

        submit: t("privacyConsent.submit"),
        submitting: t("privacyConsent.submitting"),
        submitted: t("privacyConsent.submitted"),
        submitFail: t("privacyConsent.submitFail")
      };

    case "userHome":
      return {
        topBarTitle: t("userHome.topBarTitle"),

        applyEntry: t("userHome.applyEntry"),
        applyHint: t("userHome.applyHint"),

        upcomingTitle: t("userHome.upcomingTitle"),
        emptyUpcomingTitle: t("userHome.emptyUpcomingTitle"),
        entryApprovedOverdueHint: t("userHome.entryApprovedOverdueHint"),

        todayLabel: t("userHome.todayLabel"),
        defaultEventTitle: t("userHome.defaultEventTitle"),
        defaultLogisticsTitle: t("userHome.defaultLogisticsTitle"),
        defaultSupplierTitle: t("userHome.defaultSupplierTitle"),
        defaultVisitorTitle: t("userHome.defaultVisitorTitle"),

        logistics: t("userHome.logistics"),
        supplier: t("userHome.supplier"),
        visitor: t("userHome.visitor"),
        roleLogistics: t("userHome.roleLogistics"),
        roleSupplier: t("userHome.roleSupplier"),
        roleVisitor: t("userHome.roleVisitor"),
        roleUnknown: t("userHome.roleUnknown"),

        emergencyTitle: t("userHome.emergencyTitle"),
        emergencyDesc: t("userHome.emergencyDesc"),
        emergencyPhone: t("userHome.emergencyPhone"),

        historyTitle: t("userHome.historyTitle"),
        historyDesc: t("userHome.historyDesc"),

        consentTitle: t("userHome.consentTitle"),
        consentVersionLabel: t("userHome.consentVersionLabel"),
        consentNotAgreed: t("userHome.consentNotAgreed"),
        consentUnavailable: t("userHome.consentUnavailable"),

        aboutTitle: t("userHome.aboutTitle"),
        aboutVersionLabel: t("userHome.aboutVersionLabel"),
        aboutDesc: t("userHome.aboutDesc"),

        inviteAcceptTitle: t("userHome.inviteAcceptTitle"),
        inviteCodeLabel: t("userHome.inviteCodeLabel"),
        inviteCodePlaceholder: t("userHome.inviteCodePlaceholder"),

        modalClose: t("userHome.modalClose"),
        modalCancel: t("userHome.modalCancel"),
        btnVerifyInvite: t("userHome.btnVerifyInvite"),

        loading: t("userHome.loading"),
        loadFail: t("userHome.loadFail"),
        itemSummaryFallback: t("userHome.itemSummaryFallback"),
        todoOpenDetail: t("userHome.todoOpenDetail"),

        statusEntryPending: t("userHome.statusEntryPending"),
        statusEntryApproved: t("userHome.statusEntryApproved"),
        statusExitPending: t("userHome.statusExitPending"),
        statusExitApproved: t("userHome.statusExitApproved"),
        statusEntryRejected: t("userHome.statusEntryRejected"),
        statusExitRejected: t("userHome.statusExitRejected"),
        statusCancelled: t("userHome.statusCancelled"),
        statusUnknown: t("userHome.statusUnknown"),

        toastMissingInviteCode: t("userHome.toastMissingInviteCode"),
        toastInviteInvalid: t("userHome.toastInviteInvalid"),
        toastInviteVerifyFailed: t("userHome.toastInviteVerifyFailed")
      };

    case "onboarding":
      return {
        topBarTitle: t("onboarding.topBarTitle"),

        applicationInfoTitle: t("onboarding.applicationInfoTitle"),
        entryDateLabel: t("onboarding.entryDateLabel"),
        roleLabel: t("onboarding.roleLabel"),
        roleLogistics: t("onboarding.roleLogistics"),
        roleSupplier: t("onboarding.roleSupplier"),
        roleVisitor: t("onboarding.roleVisitor"),
        applicationMetaLockedHint: t("onboarding.applicationMetaLockedHint"),
        switchRoleTitle: t("onboarding.switchRoleTitle"),
        switchRoleConfirm: t("onboarding.switchRoleConfirm"),

        weekSun: t("onboarding.weekSun"),
        weekMon: t("onboarding.weekMon"),
        weekTue: t("onboarding.weekTue"),
        weekWed: t("onboarding.weekWed"),
        weekThu: t("onboarding.weekThu"),
        weekFri: t("onboarding.weekFri"),
        weekSat: t("onboarding.weekSat"),

        monthJan: t("onboarding.monthJan"),
        monthFeb: t("onboarding.monthFeb"),
        monthMar: t("onboarding.monthMar"),
        monthApr: t("onboarding.monthApr"),
        monthMay: t("onboarding.monthMay"),
        monthJun: t("onboarding.monthJun"),
        monthJul: t("onboarding.monthJul"),
        monthAug: t("onboarding.monthAug"),
        monthSep: t("onboarding.monthSep"),
        monthOct: t("onboarding.monthOct"),
        monthNov: t("onboarding.monthNov"),
        monthDec: t("onboarding.monthDec"),

        stepBasicTitle: t("onboarding.stepBasicTitle"),
        stepBasicDesc: t("onboarding.stepBasicDesc"),
        stepSafetyTitle: t("onboarding.stepSafetyTitle"),
        stepSafetyDesc: t("onboarding.stepSafetyDesc"),
        safetyNotReady: t("onboarding.safetyNotReady"),

        todo: t("onboarding.todo"),
        done: t("onboarding.done"),

        submit: t("onboarding.submit"),
        resubmit: t("onboarding.resubmit"),
        submitHint: t("onboarding.submitHint"),
        submitted: t("onboarding.submitted"),
        resubmitted: t("onboarding.resubmitted"),
        errSubmitFail: t("onboarding.errSubmitFail"),

        cancelEntry: t("onboarding.cancelEntry"),
        cancelConfirmTitle: t("onboarding.cancelConfirmTitle"),
        cancelConfirmBody: t("onboarding.cancelConfirmBody"),
        confirm: t("onboarding.confirm"),
        cancel: t("onboarding.cancel"),
        cancelledToast: t("onboarding.cancelledToast")
      };

    case "basicForm":
      return {
        topBarTitle: t("basicForm.topBarTitle"),
        readonlyHint: t("basicForm.readonlyHint"),

        name: t("basicForm.name"),
        namePh: t("basicFormPH.name"),
        phone: t("basicForm.phone"),
        phonePh: t("basicFormPH.phone"),
        phoneInvalid: t("basicForm.phoneInvalid"),

        plate: t("basicForm.plateNumberFull"),
        platePh: t("basicFormPH.plateNumberFull"),
        plateSuffixPh: t("basicForm.plateSuffixPh"),
        plateHint: t("basicForm.plateHint"),

        logCompany: t("basicForm.logisticsCompany"),
        logCompanyPh: t("basicFormPH.logisticsCompany"),
        cargoInfo: t("basicForm.cargoInfo"),
        cargoInfoPh: t("basicFormPH.cargoInfo"),
        loadType: t("basicForm.loadType"),
        load: t("basicForm.load"),
        unload: t("basicForm.unload"),
        vehicleWeight: t("basicForm.vehicleWeight"),
        vehicleWeightPh: t("basicFormPH.vehicleWeight"),
        cargoWeight: t("basicForm.cargoWeight"),
        cargoWeightPh: t("basicFormPH.cargoWeight"),
        waybill: t("basicForm.waybill"),

        companyName: t("basicForm.company"),
        companyNamePh: t("basicFormPH.company"),
        visitPurpose: t("basicForm.purpose"),
        visitPurposePh: t("basicFormPH.purpose"),
        invitee: t("basicForm.host"),
        inviteePh: t("basicFormPH.host"),

        uploadPhoto: t("basicForm.uploadImage"),
        uploadFile: t("basicForm.uploadFile"),

        submit: t("basicForm.submit"),
        savedOk: t("basicForm.saved"),

        reset: t("basicForm.reset"),
        resetTitle: t("basicForm.resetTitle"),
        resetConfirm: t("basicForm.resetConfirm"),
        resetOk: t("basicForm.resetOk"),
        resetCancel: t("basicForm.resetCancel"),
        resetDone: t("basicForm.resetDone"),

        errGeneric: t("basicForm.errGeneric"),
        errName: t("basicForm.errName"),
        errPhone: t("basicForm.errPhone"),
        errPlateNumber: t("basicForm.errPlateNumber"),
        errLogCompany: t("basicForm.errLogCompany"),
        errCargoInfo: t("basicForm.errCargoInfo"),
        errLoadType: t("basicForm.errLoadType"),
        errWaybill: t("basicForm.waybillRequired"),
        errCompanyName: t("basicForm.errCompanyName"),
        errVisitPurpose: t("basicForm.errVisitPurpose"),
        errInvitee: t("basicForm.errInvitee")
      };

    case "safetyAgreement":
      return {
        topBarTitle: t("safetyAgreement.topBarTitle"),
        readonlyHint: t("safetyAgreement.readonlyHint"),

        rulesTitle: t("safetyAgreement.rulesTitle"),
        noDocsTip: t("safetyAgreement.noDocsTip"),

        openPdf: t("safetyAgreement.openPdf"),
        readTodo: t("safetyAgreement.readTodo"),
        readDone: t("safetyAgreement.readDone"),
        readTodoShort: t("safetyAgreement.readTodoShort"),
        readDoneShort: t("safetyAgreement.readDoneShort"),

        agreeText: t("safetyAgreement.agreeText"),
        agreeDisabled: t("safetyAgreement.agreeDisabled"),

        signatureTitle: t("safetyAgreement.signatureTitle"),
        signaturePlaceholder: t("safetyAgreement.signaturePlaceholder"),
        signatureLoading: t("safetyAgreement.signatureLoading"),
        signBtn: t("safetyAgreement.signBtn"),
        clearSignBtn: t("safetyAgreement.clearSignBtn"),

        signPadTitle: t("safetyAgreement.signPadTitle"),
        padClear: t("safetyAgreement.padClear"),
        padCancel: t("safetyAgreement.padCancel"),
        padSave: t("safetyAgreement.padSave"),
        signSaved: t("safetyAgreement.signSaved"),
        signSaveFail: t("safetyAgreement.signSaveFail"),

        submit: t("safetyAgreement.submit"),
        submitted: t("safetyAgreement.submitted"),

        errNeedRead: t("safetyAgreement.errNeedRead"),
        errNeedAgree: t("safetyAgreement.errNeedAgree"),
        errNeedSign: t("safetyAgreement.errNeedSign"),
        errSubmitFail: t("safetyAgreement.errSubmitFail"),
        errUploadFail: t("safetyAgreement.errUploadFail")
      };

    case "events":
      return {
        topBarTitle: t("events.topBarTitle"),

        loading: t("events.loading"),
        loadFail: t("events.loadFail"),
        emptyTitle: t("events.emptyTitle"),
        emptyDesc: t("events.emptyDesc"),
        noMore: t("events.noMore"),

        itemSummaryFallback: t("events.itemSummaryFallback"),
        todoOpenDetail: t("events.todoOpenDetail"),

        roleLogistics: t("events.roleLogistics"),
        roleSupplier: t("events.roleSupplier"),
        roleVisitor: t("events.roleVisitor"),
        roleUnknown: t("events.roleUnknown"),
        defaultEventTitle: t("events.defaultEventTitle"),
        defaultLogisticsTitle: t("events.defaultLogisticsTitle"),
        defaultSupplierTitle: t("events.defaultSupplierTitle"),
        defaultVisitorTitle: t("events.defaultVisitorTitle"),

        statusEntryPending: t("events.statusEntryPending"),
        statusEntryApproved: t("events.statusEntryApproved"),
        statusExitPending: t("events.statusExitPending"),
        statusExitApproved: t("events.statusExitApproved"),
        statusEntryRejected: t("events.statusEntryRejected"),
        statusExitRejected: t("events.statusExitRejected"),
        statusCancelled: t("events.statusCancelled"),
        statusUnknown: t("events.statusUnknown")
      };

    case "entryInfo":
      return {
        topBarTitle: t("entryInfo.topBarTitle"),

        loading: t("entryInfo.loading"),
        loadFail: t("entryInfo.loadFail"),
        notFoundTitle: t("entryInfo.notFoundTitle"),
        notFoundDesc: t("entryInfo.notFoundDesc"),

        approvedHeroText: t("entryInfo.approvedHeroText"),
        approvedTitle: t("entryInfo.approvedTitle"),
        approvedDesc: t("entryInfo.approvedDesc"),
        approvedDescCompact: t("entryInfo.approvedDescCompact"),
        approvedPendingDesc: t("entryInfo.approvedPendingDesc"),

        passKicker: t("entryInfo.passKicker"),
        passSubtitle: t("entryInfo.passSubtitle"),
        liveClockLabel: t("entryInfo.liveClockLabel"),
        passIdLabel: t("entryInfo.passIdLabel"),
        gateShowHint: t("entryInfo.gateShowHint"),

        statusLabel: t("entryInfo.statusLabel"),
        approvalTimeLabel: t("entryInfo.approvalTimeLabel"),
        liveClockHint: t("entryInfo.liveClockHint"),
        scrollForEntryInfo: t("entryInfo.scrollForEntryInfo"),

        entryGuideTitle: t("entryInfo.entryGuideTitle"),
        gateTitle: t("entryInfo.gateTitle"),
        gateFallback: t("entryInfo.gateFallback"),
        mapTitle: t("entryInfo.mapTitle"),
        noteTitle: t("entryInfo.noteTitle"),
        noteFallback: t("entryInfo.noteFallback"),

        applyExit: t("entryInfo.applyExit"),
        exitPendingHint: t("entryInfo.exitPendingHint"),

        openFail: t("entryInfo.openFail"),
        emailCopied: t("entryInfo.emailCopied"),
        fileLinkCopied: t("entryInfo.fileLinkCopied")
      };

    case "offboarding":
      return {
        topBarTitle: t("offboarding.topBarTitle"),

        loading: t("offboarding.loading"),
        notFoundTitle: t("offboarding.notFoundTitle"),
        notFoundDesc: t("offboarding.notFoundDesc"),

        stepExitFormTitle: t("offboarding.stepExitFormTitle"),
        stepExitFormDesc: t("offboarding.stepExitFormDesc"),
        stepNoNeedTitle: t("offboarding.stepNoNeedTitle"),
        stepNoNeedDesc: t("offboarding.stepNoNeedDesc"),
        noNeedToast: t("offboarding.noNeedToast"),

        todo: t("offboarding.todo"),
        done: t("offboarding.done"),

        submit: t("offboarding.submit"),
        resubmit: t("offboarding.resubmit"),
        submitted: t("offboarding.submitted"),
        pendingHint: t("offboarding.pendingHint"),
        pendingNoEditToast: t("offboarding.pendingNoEditToast"),
        submitHintNeedExitForm: t("offboarding.submitHintNeedExitForm"),
        submitHintGeneric: t("offboarding.submitHintGeneric"),

        cancelExit: t("offboarding.cancelExit"),
        cancelConfirmTitle: t("offboarding.cancelConfirmTitle"),
        cancelConfirmBody: t("offboarding.cancelConfirmBody"),
        cancelledToast: t("offboarding.cancelledToast"),

        confirm: t("common.confirm"),
        cancel: t("common.cancel")
      };

    case "exitForm":
      return {
        topBarTitle: t("exitForm.topBarTitle"),
        readonlyHint: t("exitForm.readonlyHint"),

        notAllowedTitle: t("exitForm.notAllowedTitle"),
        notAllowedDesc: t("exitForm.notAllowedDesc"),

        trackingNumber: t("exitForm.trackingNumber"),
        trackingNumberPh: t("exitForm.trackingNumberPh"),
        errTrackingNumber: t("exitForm.errTrackingNumber"),

        senderName: t("exitForm.senderName"),
        senderNamePh: t("exitForm.senderNamePh"),
        errSenderName: t("exitForm.errSenderName"),
        senderPhone: t("exitForm.senderPhone"),
        senderPhonePh: t("exitForm.senderPhonePh"),
        errSenderPhone: t("exitForm.errSenderPhone"),
        senderAddress: t("exitForm.senderAddress"),
        senderAddressPh: t("exitForm.senderAddressPh"),
        errSenderAddress: t("exitForm.errSenderAddress"),

        receiverName: t("exitForm.receiverName"),
        receiverNamePh: t("exitForm.receiverNamePh"),
        errReceiverName: t("exitForm.errReceiverName"),
        receiverPhone: t("exitForm.receiverPhone"),
        receiverPhonePh: t("exitForm.receiverPhonePh"),
        errReceiverPhone: t("exitForm.errReceiverPhone"),
        receiverAddress: t("exitForm.receiverAddress"),
        receiverAddressPh: t("exitForm.receiverAddressPh"),
        errReceiverAddress: t("exitForm.errReceiverAddress"),

        cargoDesc: t("exitForm.cargoDesc"),
        cargoDescPh: t("exitForm.cargoDescPh"),
        errCargoDesc: t("exitForm.errCargoDesc"),
        cargoQty: t("exitForm.cargoQty"),
        cargoQtyPh: t("exitForm.cargoQtyPh"),
        cargoWeight: t("exitForm.cargoWeight"),
        cargoWeightPh: t("exitForm.cargoWeightPh"),
        cargoValue: t("exitForm.cargoValue"),
        cargoValuePh: t("exitForm.cargoValuePh"),
        specialMarks: t("exitForm.specialMarks"),
        specialMarksPh: t("exitForm.specialMarksPh"),

        shippingMethod: t("exitForm.shippingMethod"),
        shippingMethodPh: t("exitForm.shippingMethodPh"),
        errShippingMethod: t("exitForm.errShippingMethod"),
        eta: t("exitForm.eta"),
        etaPh: t("exitForm.etaPh"),
        shippingFee: t("exitForm.shippingFee"),
        shippingFeePh: t("exitForm.shippingFeePh"),
        hsCode: t("exitForm.hsCode"),
        hsCodePh: t("exitForm.hsCodePh"),

        attachments: t("exitForm.attachments"),
        attachHint: t("exitForm.attachHint"),
        errAttachments: t("exitForm.errAttachments"),
        errAttachmentsMax: t("exitForm.errAttachmentsMax"),
        previewNotSupported: t("exitForm.previewNotSupported"),

        uploadPhoto: t("exitForm.uploadPhoto"),
        uploadFile: t("exitForm.uploadFile"),
        submit: t("exitForm.submit"),
        savedOk: t("exitForm.savedOk"),

        reset: t("exitForm.reset"),
        resetTitle: t("exitForm.resetTitle"),
        resetConfirm: t("exitForm.resetConfirm"),
        resetOk: t("exitForm.resetOk"),
        resetCancel: t("exitForm.resetCancel"),
        resetDone: t("exitForm.resetDone"),

        phoneInvalid: t("exitForm.phoneInvalid")
      };

    case "exitInfo":
      return {
        topBarTitle: t("exitInfo.topBarTitle"),

        loading: t("exitInfo.loading"),
        loadFail: t("exitInfo.loadFail"),

        exitPermitBadge: t("exitInfo.exitPermitBadge"),
        exitPendingBadge: t("exitInfo.exitPendingBadge"),
        exitPermitTitle: t("exitInfo.exitPermitTitle"),
        exitPendingTitle: t("exitInfo.exitPendingTitle"),
        exitPermitDesc: t("exitInfo.exitPermitDesc"),
        exitPendingDesc: t("exitInfo.exitPendingDesc"),

        summaryTitle: t("exitInfo.summaryTitle"),
        eventId: t("exitInfo.eventId"),
        entryApprovedAt: t("exitInfo.entryApprovedAt"),
        exitApprovedAt: t("exitInfo.exitApprovedAt"),
        visitReasonLabel: t("exitInfo.visitReasonLabel"),
        adminRecord: t("exitInfo.adminRecord"),

        exitFormTitle: t("exitInfo.exitFormTitle"),
        exitFormLoading: t("exitInfo.exitFormLoading"),
        waybillNo: t("exitInfo.waybillNo"),
        cargoOutInfo: t("exitInfo.cargoOutInfo"),

        trackingNumber: t("exitInfo.trackingNumber"),
        receiverName: t("exitInfo.receiverName"),
        receiverPhone: t("exitInfo.receiverPhone"),
        receiverAddress: t("exitInfo.receiverAddress"),
        cargoDesc: t("exitInfo.cargoDesc"),
        cargoQty: t("exitInfo.cargoQty"),
        cargoWeight: t("exitInfo.cargoWeight"),
        specialMarks: t("exitInfo.specialMarks"),

        waybillTitle: t("exitInfo.waybillTitle"),
        downloadPdf: t("exitInfo.downloadPdf"),

        exportTitle: t("exitInfo.exportTitle"),
        exportPdf: t("exitInfo.exportPdf"),
        pdfNotReadyHint: t("exitInfo.pdfNotReadyHint"),

        generating: t("exitInfo.generating"),
        retrying: t("exitInfo.retrying"),
        openFail: t("exitInfo.openFail"),
        callFail: t("exitInfo.callFail"),
        demoPdfTodo: t("exitInfo.demoPdfTodo")
      };

    case "adminHome":
      return {
        topBarTitle: t("adminHome.topBarTitle"),

        levelLabel: t("adminHome.levelLabel"),
        roleSuper: t("adminHome.roleSuper"),
        roleSenior: t("adminHome.roleSenior"),
        roleAdmin: t("adminHome.roleAdmin"),

        reviewTitle: t("adminHome.reviewTitle"),
        reviewDesc: t("adminHome.reviewDesc"),
        visitorTitle: t("adminHome.visitorTitle"),
        visitorDesc: t("adminHome.visitorDesc"),
        docsTitle: t("adminHome.docsTitle"),
        docsDesc: t("adminHome.docsDesc"),
        auditTitle: t("adminHome.auditTitle"),
        auditDesc: t("adminHome.auditDesc"),
        manageTitle: t("adminHome.manageTitle"),
        manageDesc: t("adminHome.manageDesc"),

        toastNoPermission: t("adminHome.toastNoPermission"),
        toastComingSoon: t("adminHome.toastComingSoon")
      };

    case "adminEventCenter":
      return {
        topBarTitle: t("adminEventCenter.topBarTitle"),

        loading: t("adminEventCenter.loading"),
        loadFail: t("adminEventCenter.loadFail"),
        emptyTitle: t("adminEventCenter.emptyTitle"),
        emptyDesc: t("adminEventCenter.emptyDesc"),
        noMore: t("adminEventCenter.noMore"),

        tabPending: t("adminEventCenter.tabPending"),
        tabApproved: t("adminEventCenter.tabApproved"),
        tabRejected: t("adminEventCenter.tabRejected"),
        tabCancelled: t("adminEventCenter.tabCancelled"),

        roleLogistics: t("adminEventCenter.roleLogistics"),
        roleSupplier: t("adminEventCenter.roleSupplier"),
        roleVisitor: t("adminEventCenter.roleVisitor"),
        roleUnknown: t("adminEventCenter.roleUnknown"),

        searchPlaceholder: t("adminEventCenter.searchPlaceholder"),
        startDate: t("adminEventCenter.startDate"),
        endDate: t("adminEventCenter.endDate"),
        dateTo: t("adminEventCenter.dateTo"),
        apply: t("adminEventCenter.apply"),
        clear: t("adminEventCenter.clear"),
        invalidDate: t("adminEventCenter.invalidDate"),
        filterOn: t("adminEventCenter.filterOn"),

        plannedEntryDateLabel: t("adminEventCenter.plannedEntryDateLabel"),
        submittedAtLabel: t("adminEventCenter.submittedAtLabel"),
        overdueExitHint: t("adminEventCenter.overdueExitHint"),

        unknownName: t("adminEventCenter.unknownName"),
        unknownPlate: t("adminEventCenter.unknownPlate"),
        unknownDate: t("adminEventCenter.unknownDate"),
        top: t("adminEventCenter.top"),
        todoOpenDetail: t("adminEventCenter.todoOpenDetail"),
        badgeBlack: t("adminEventCenter.badgeBlack"),
        badgeWhite: t("adminEventCenter.badgeWhite")
      };

    case "adminEventDetail":
      return {
        topBarTitle: t("adminEventDetail.topBarTitle"),

        loading: t("adminEventDetail.loading"),
        loadFail: t("adminEventDetail.loadFail"),
        notFoundTitle: t("adminEventDetail.notFoundTitle"),
        notFoundDesc: t("adminEventDetail.notFoundDesc"),

        summaryTitle: t("adminEventDetail.summaryTitle"),
        role: t("adminEventDetail.role"),
        name: t("adminEventDetail.name"),
        plate: t("adminEventDetail.plate"),
        plannedEntryDate: t("adminEventDetail.plannedEntryDate"),
        unknownDate: t("adminEventDetail.unknownDate"),
        submittedAt: t("adminEventDetail.submittedAt"),
        updatedAt: t("adminEventDetail.updatedAt"),
        eventId: t("adminEventDetail.eventId"),
        overdueExitHint: t("adminEventDetail.overdueExitHint"),
        autoCancelledHint: t("adminEventDetail.autoCancelledHint"),

        basicTitle: t("adminEventDetail.basicTitle"),
        noBasic: t("adminEventDetail.noBasic"),
        basicFormId: t("adminEventDetail.basicFormId"),
        attachments: t("adminEventDetail.attachments"),
        attachmentHint: t("adminEventDetail.attachmentHint"),

        safetyTitle: t("adminEventDetail.safetyTitle"),
        noSafety: t("adminEventDetail.noSafety"),
        safetyId: t("adminEventDetail.safetyId"),
        agreed: t("adminEventDetail.agreed"),
        yes: t("adminEventDetail.yes"),
        no: t("adminEventDetail.no"),
        rulesText: t("adminEventDetail.rulesText"),
        signature: t("adminEventDetail.signature"),
        signatureHint: t("adminEventDetail.signatureHint"),

        exitReviewTitle: t("adminEventDetail.exitReviewTitle"),
        exitNoForm: t("adminEventDetail.exitNoForm"),
        exitFormId: t("adminEventDetail.exitFormId"),
        exitAttachments: t("adminEventDetail.exitAttachments"),
        exitAdminFillHint: t("adminEventDetail.exitAdminFillHint"),

        exitNoteTitle: t("adminEventDetail.exitNoteTitle"),
        exitNoteHint: t("adminEventDetail.exitNoteHint"),
        exitNoteRequiredHint: t("adminEventDetail.exitNoteRequiredHint"),
        exitNotePlaceholder: t("adminEventDetail.exitNotePlaceholder"),
        exitNoteRequired: t("adminEventDetail.exitNoteRequired"),
        exitNoteSave: t("adminEventDetail.exitNoteSave"),
        exitNoteSaving: t("adminEventDetail.exitNoteSaving"),

        waybillTitle: t("adminEventDetail.waybillTitle"),
        waybillHint: t("adminEventDetail.waybillHint"),
        waybillCloudPath: t("adminEventDetail.waybillCloudPath"),
        waybillNotReady: t("adminEventDetail.waybillNotReady"),
        waybillUnavailable: t("adminEventDetail.waybillUnavailable"),
        openWaybill: t("adminEventDetail.openWaybill"),
        openFile: t("adminEventDetail.openFile"),
        opening: t("adminEventDetail.opening"),
        generating: t("adminEventDetail.generating"),
        retrying: t("adminEventDetail.retrying"),
        openFail: t("adminEventDetail.openFail"),

        adminTitle: t("adminEventDetail.adminTitle"),
        openid: t("adminEventDetail.openid"),
        status: t("adminEventDetail.status"),
        cancelReason: t("adminEventDetail.cancelReason"),
        cancelReasonExpiredEntryPending: t("adminEventDetail.cancelReasonExpiredEntryPending"),
        reviewedBy: t("adminEventDetail.reviewedBy"),
        reviewNote: t("adminEventDetail.reviewNote"),
        violationCount: t("adminEventDetail.violationCount"),
        hasRecord: t("adminEventDetail.hasRecord"),

        historyTitle: t("adminEventDetail.historyTitle"),
        totalByUser: t("adminEventDetail.totalByUser"),
        totalByPlate: t("adminEventDetail.totalByPlate"),
        rejectedCount: t("adminEventDetail.rejectedCount"),
        noAuditTrail: t("adminEventDetail.noAuditTrail"),
        auditItemFallback: t("adminEventDetail.auditItemFallback"),

        approveEntry: t("adminEventDetail.approveEntry"),
        rejectEntry: t("adminEventDetail.rejectEntry"),
        approveExit: t("adminEventDetail.approveExit"),
        rejectExit: t("adminEventDetail.rejectExit"),
        confirmApproveEntryTitle: t("adminEventDetail.confirmApproveEntryTitle"),
        confirmApproveEntryBody: t("adminEventDetail.confirmApproveEntryBody"),
        confirmRejectEntryTitle: t("adminEventDetail.confirmRejectEntryTitle"),
        confirmRejectEntryBody: t("adminEventDetail.confirmRejectEntryBody"),
        confirmApproveExitTitle: t("adminEventDetail.confirmApproveExitTitle"),
        confirmApproveExitBody: t("adminEventDetail.confirmApproveExitBody"),
        confirmRejectExitTitle: t("adminEventDetail.confirmRejectExitTitle"),
        confirmRejectExitBody: t("adminEventDetail.confirmRejectExitBody"),
        confirm: t("adminEventDetail.confirm"),
        back: t("adminEventDetail.back"),

        processing: t("adminEventDetail.processing"),
        noReviewAction: t("adminEventDetail.noReviewAction"),
        toastSuccess: t("adminEventDetail.toastSuccess"),
        toastFail: t("adminEventDetail.toastFail"),

        unknownName: t("adminEventDetail.unknownName"),
        unknownPlate: t("adminEventDetail.unknownPlate"),
        badgeBlack: t("adminEventDetail.badgeBlack"),
        badgeWhite: t("adminEventDetail.badgeWhite")
      };

    case "adminDocs":
      return {
        topBarTitle: t("adminDocs.topBarTitle"),

        safetyRulesTitle: t("adminDocs.safetyRulesTitle"),
        safetyRulesDesc: t("adminDocs.safetyRulesDesc"),

        entryGuideTitle: t("adminDocs.entryGuideTitle"),
        entryGuideDesc: t("adminDocs.entryGuideDesc"),

        privacyDocsTitle: t("adminDocs.privacyDocsTitle"),
        privacyDocsDesc: t("adminDocs.privacyDocsDesc")
      };

    case "adminEntryGuide":
      return {
        topBarTitle: t("adminEntryGuide.topBarTitle"),

        loading: t("adminEntryGuide.loading"),
        loadFail: t("adminEntryGuide.loadFail"),

        roleLabel: t("adminEntryGuide.roleLabel"),
        roleLogistics: t("adminEntryGuide.roleLogistics"),
        roleSupplier: t("adminEntryGuide.roleSupplier"),
        roleVisitor: t("adminEntryGuide.roleVisitor"),

        langChecklistTitle: t("adminEntryGuide.langChecklistTitle"),
        defaultShort: t("adminEntryGuide.defaultShort"),
        statusEdited: t("adminEntryGuide.statusEdited"),
        statusNotEdited: t("adminEntryGuide.statusNotEdited"),
        langMoreTitle: t("adminEntryGuide.langMoreTitle"),
        setAsDefault: t("adminEntryGuide.setAsDefault"),

        blockLabel: t("adminEntryGuide.blockLabel"),
        blockTitleOptional: t("adminEntryGuide.blockTitleOptional"),
        blockTitleOptionalPh: t("adminEntryGuide.blockTitleOptionalPh"),
        markdownHint: t("adminEntryGuide.markdownHint"),
        previewLabel: t("adminEntryGuide.previewLabel"),

        itemText: t("adminEntryGuide.itemText"),
        itemImage: t("adminEntryGuide.itemImage"),
        itemFile: t("adminEntryGuide.itemFile"),
        textItemPh: t("adminEntryGuide.textItemPh"),
        fileName: t("adminEntryGuide.fileName"),
        fileNamePh: t("adminEntryGuide.fileNamePh"),

        addBlock: t("adminEntryGuide.addBlock"),
        addItem: t("adminEntryGuide.addItem"),
        uploadImage: t("adminEntryGuide.uploadImage"),
        uploadFile: t("adminEntryGuide.uploadFile"),
        reuploadImage: t("adminEntryGuide.reuploadImage"),
        reuploadFile: t("adminEntryGuide.reuploadFile"),
        moveUp: t("adminEntryGuide.moveUp"),
        moveDown: t("adminEntryGuide.moveDown"),
        remove: t("adminEntryGuide.remove"),

        cancel: t("adminEntryGuide.cancel"),
        save: t("adminEntryGuide.save"),
        reset: t("adminEntryGuide.reset"),
        publish: t("adminEntryGuide.publish"),
        published: t("adminEntryGuide.published"),
        saved: t("adminEntryGuide.saved"),

        pickImageFail: t("adminEntryGuide.pickImageFail"),
        pickFileFail: t("adminEntryGuide.pickFileFail"),
        openImageFail: t("adminEntryGuide.openImageFail"),
        openFileFail: t("adminEntryGuide.openFileFail"),
        emailCopied: t("adminEntryGuide.emailCopied"),
        linkCopied: t("adminEntryGuide.linkCopied")
      };

    case "adminSafetyRules":
      return {
        topBarTitle: t("adminSafetyRules.topBarTitle"),

        loading: t("adminSafetyRules.loading"),
        empty: t("adminSafetyRules.empty"),
        emptyPublish: t("adminSafetyRules.emptyPublish"),
        emptyDocs: t("adminSafetyRules.emptyDocs"),

        roleLabel: t("adminSafetyRules.roleLabel"),
        roleLogistics: t("adminSafetyRules.roleLogistics"),
        roleSupplier: t("adminSafetyRules.roleSupplier"),
        roleVisitor: t("adminSafetyRules.roleVisitor"),

        publishLabel: t("adminSafetyRules.publishLabel"),
        docsLabel: t("adminSafetyRules.docsLabel"),
        versionsLabel: t("adminSafetyRules.versionsLabel"),
        showArchived: t("adminSafetyRules.showArchived"),
        archived: t("adminSafetyRules.archived"),

        addDoc: t("adminSafetyRules.addDoc"),
        title: t("adminSafetyRules.title"),
        titlePh: t("adminSafetyRules.titlePh"),
        createBtn: t("adminSafetyRules.createBtn"),
        adjustOrder: t("adminSafetyRules.adjustOrder"),
        manage: t("adminSafetyRules.manage"),
        withdraw: t("adminSafetyRules.withdraw"),
        versions: t("adminSafetyRules.versions"),

        addVersion: t("adminSafetyRules.addVersion"),
        newVersion: t("adminSafetyRules.newVersion"),
        versionNamePh: t("adminSafetyRules.versionNamePh"),
        versionNamePh2: t("adminSafetyRules.versionNamePh2"),
        renameVersion: t("adminSafetyRules.renameVersion"),
        chooseVersion: t("adminSafetyRules.chooseVersion"),
        selected: t("adminSafetyRules.selected"),
        useThis: t("adminSafetyRules.useThis"),

        uploadByLang: t("adminSafetyRules.uploadByLang"),
        pickPdf: t("adminSafetyRules.pickPdf"),
        pickedFiles: t("adminSafetyRules.pickedFiles"),
        editVersionFiles: t("adminSafetyRules.editVersionFiles"),
        filesByLang: t("adminSafetyRules.filesByLang"),
        docTitle: t("adminSafetyRules.docTitle"),
        defaultLang: t("adminSafetyRules.defaultLang"),
        default: t("adminSafetyRules.default"),
        firstAsDefaultHint: t("adminSafetyRules.firstAsDefaultHint"),
        addVerHint: t("adminSafetyRules.addVerHint"),
        onlyOneFileHint: t("adminSafetyRules.onlyOneFileHint"),

        chooseLang: t("adminSafetyRules.chooseLang"),
        choose: t("adminSafetyRules.choose"),

        preview: t("adminSafetyRules.preview"),
        replace: t("adminSafetyRules.replace"),
        upload: t("adminSafetyRules.upload"),
        setDefault: t("adminSafetyRules.setDefault"),
        editTitle: t("adminSafetyRules.editTitle"),
        archive: t("adminSafetyRules.archive"),
        unarchive: t("adminSafetyRules.unarchive"),
        delete: t("adminSafetyRules.delete"),

        reset: t("adminSafetyRules.reset"),
        publish: t("adminSafetyRules.publish"),
        apply: t("adminSafetyRules.apply"),
        applied: t("adminSafetyRules.applied"),
        dirtyHint: t("adminSafetyRules.dirtyHint"),
        save: t("adminSafetyRules.save"),
        cancel: t("adminSafetyRules.cancel"),
        done: t("adminSafetyRules.done"),
        close: t("adminSafetyRules.close"),

        cantArchiveAppliedDoc: t("adminSafetyRules.cantArchiveAppliedDoc"),
        cantArchiveSelectedVersion: t("adminSafetyRules.cantArchiveSelectedVersion"),
        confirmTitle: t("adminSafetyRules.confirmTitle"),
        confirmDeletePdfPrefix: t("adminSafetyRules.confirmDeletePdfPrefix"),

        toastLoadFail: t("adminSafetyRules.toastLoadFail"),
        toastPublished: t("adminSafetyRules.toastPublished"),
        toastPublishFail: t("adminSafetyRules.toastPublishFail"),
        toastNoPdf: t("adminSafetyRules.toastNoPdf"),
        toastOpenFail: t("adminSafetyRules.toastOpenFail"),
        toastNoVersion: t("adminSafetyRules.toastNoVersion"),
        toastMissingTitle: t("adminSafetyRules.toastMissingTitle"),
        toastMissingPdfOrTitle: t("adminSafetyRules.toastMissingPdfOrTitle"),
        toastFileTooLarge: t("adminSafetyRules.toastFileTooLarge"),
        toastChooseFail: t("adminSafetyRules.toastChooseFail"),
        toastCreated: t("adminSafetyRules.toastCreated"),
        toastCreateFail: t("adminSafetyRules.toastCreateFail"),
        toastSaved: t("adminSafetyRules.toastSaved"),
        toastSaveFail: t("adminSafetyRules.toastSaveFail"),
        toastUpdated: t("adminSafetyRules.toastUpdated"),
        toastDeleted: t("adminSafetyRules.toastDeleted"),
        toastArchived: t("adminSafetyRules.toastArchived"),
        toastUnarchived: t("adminSafetyRules.toastUnarchived"),
        toastOpFail: t("adminSafetyRules.toastOpFail")
      };

    case "adminPrivacyDocs":
      return {
        topBarTitle: t("adminPrivacyDocs.topBarTitle"),

        loadFail: t("adminPrivacyDocs.loadFail"),
        empty: t("adminPrivacyDocs.empty"),
        noVersion: t("adminPrivacyDocs.noVersion"),
        noAttachment: t("adminPrivacyDocs.noAttachment"),

        termsDoc: t("adminPrivacyDocs.termsDoc"),
        privacyDoc: t("adminPrivacyDocs.privacyDoc"),
        versionLabel: t("adminPrivacyDocs.versionLabel"),
        editItemLabel: t("adminPrivacyDocs.editItemLabel"),

        publishedBadge: t("adminPrivacyDocs.publishedBadge"),
        currentPublishedBadge: t("adminPrivacyDocs.currentPublishedBadge"),
        historyPublishedBadge: t("adminPrivacyDocs.historyPublishedBadge"),
        archivedBadge: t("adminPrivacyDocs.archivedBadge"),

        defaultLang: t("adminPrivacyDocs.defaultLang"),
        defaultShort: t("adminPrivacyDocs.defaultShort"),
        setDefault: t("adminPrivacyDocs.setDefault"),

        createVersion: t("adminPrivacyDocs.createVersion"),
        uploadPdf: t("adminPrivacyDocs.uploadPdf"),
        previewPdf: t("adminPrivacyDocs.previewPdf"),
        deleteFile: t("adminPrivacyDocs.deleteFile"),

        publish: t("adminPrivacyDocs.publish"),
        published: t("adminPrivacyDocs.published"),
        save: t("adminPrivacyDocs.save"),
        saved: t("adminPrivacyDocs.saved"),
        created: t("adminPrivacyDocs.created"),

        more: t("adminPrivacyDocs.more"),
        showArchived: t("adminPrivacyDocs.showArchived"),
        showMore: t("adminPrivacyDocs.showMore"),
        showLess: t("adminPrivacyDocs.showLess"),
        archive: t("adminPrivacyDocs.archive"),
        archived: t("adminPrivacyDocs.archived"),
        unarchive: t("adminPrivacyDocs.unarchive"),
        unarchived: t("adminPrivacyDocs.unarchived"),
        delete: t("adminPrivacyDocs.delete"),
        deleted: t("adminPrivacyDocs.deleted"),
        reorder: t("adminPrivacyDocs.reorder"),
        done: t("adminPrivacyDocs.done"),
        cancel: t("adminPrivacyDocs.cancel"),

        deleteConfirmTitle: t("adminPrivacyDocs.deleteConfirmTitle"),
        deleteVersionConfirm: t("adminPrivacyDocs.deleteVersionConfirm"),

        publishFail: t("adminPrivacyDocs.publishFail"),
        openFail: t("adminPrivacyDocs.openFail"),
        pickFail: t("adminPrivacyDocs.pickFail"),
        pickSuccess: t("adminPrivacyDocs.pickSuccess"),
        saveFail: t("adminPrivacyDocs.saveFail"),
        createFail: t("adminPrivacyDocs.createFail"),
        archiveFail: t("adminPrivacyDocs.archiveFail"),
        deleteFail: t("adminPrivacyDocs.deleteFail")
      };

    case "adminManage":
      return {
        topBarTitle: t("adminManage.topBarTitle"),

        loading: t("adminManage.loading"),
        emptyText: t("adminManage.emptyText"),

        permissionSectionTitle: t("adminManage.permissionSectionTitle"),
        myAdminProfileTitle: t("adminManage.myAdminProfileTitle"),
        hintEditable: t("adminManage.hintEditable"),

        labelAdminName: t("adminManage.labelAdminName"),
        labelAdminNameSelf: t("adminManage.labelAdminNameSelf"),
        adminNamePlaceholder: t("adminManage.adminNamePlaceholder"),
        labelRole: t("adminManage.labelRole"),
        labelManaged: t("adminManage.labelManaged"),
        labelCreatedBy: t("adminManage.labelCreatedBy"),

        roleSuperAdmin: t("adminManage.roleSuperAdmin"),
        roleSeniorAdmin: t("adminManage.roleSeniorAdmin"),
        roleAdmin: t("adminManage.roleAdmin"),
        roleLogistics: t("adminManage.roleLogistics"),
        roleSupplier: t("adminManage.roleSupplier"),
        roleVisitor: t("adminManage.roleVisitor"),

        invitePanelTitle: t("adminManage.invitePanelTitle"),
        invitePanelSubtitle: t("adminManage.invitePanelSubtitle"),
        inviteHistoryTitle: t("adminManage.inviteHistoryTitle"),
        inviteEmptyText: t("adminManage.inviteEmptyText"),
        inviteModalTitle: t("adminManage.inviteModalTitle"),
        inviteRole: t("adminManage.inviteRole"),
        inviteManaged: t("adminManage.inviteManaged"),
        invitePickerPlaceholder: t("adminManage.invitePickerPlaceholder"),
        inviteExpireDaysLabel: t("adminManage.inviteExpireDaysLabel"),
        inviteExpireDaysPlaceholder: t("adminManage.inviteExpireDaysPlaceholder"),
        inviteExpireDaysHint: t("adminManage.inviteExpireDaysHint"),
        inviteGenerate: t("adminManage.inviteGenerate"),
        inviteGeneratedHint: t("adminManage.inviteGeneratedHint"),
        inviteTargetRoleLabel: t("adminManage.inviteTargetRoleLabel"),
        inviteManagedLabel: t("adminManage.inviteManagedLabel"),
        inviteStatusLabel: t("adminManage.inviteStatusLabel"),
        inviteCreatedLabel: t("adminManage.inviteCreatedLabel"),
        inviteExpiresLabel: t("adminManage.inviteExpiresLabel"),
        inviteCodeLabel: t("adminManage.inviteCodeLabel"),
        inviteLinkLabel: t("adminManage.inviteLinkLabel"),
        inviteLinkUnavailable: t("adminManage.inviteLinkUnavailable"),
        inviteAcceptedByLabel: t("adminManage.inviteAcceptedByLabel"),
        inviteAcceptedAtLabel: t("adminManage.inviteAcceptedAtLabel"),

        modalTitle: t("adminManage.modalTitle"),
        modalRole: t("adminManage.modalRole"),
        modalManaged: t("adminManage.modalManaged"),
        modalCancel: t("adminManage.modalCancel"),
        modalSave: t("adminManage.modalSave"),

        btnInvite: t("adminManage.btnInvite"),
        btnEdit: t("adminManage.btnEdit"),
        btnEditSelfName: t("adminManage.btnEditSelfName"),
        btnDelete: t("adminManage.btnDelete"),
        btnRemovePermission: t("adminManage.btnRemovePermission"),
        btnCopyCode: t("adminManage.btnCopyCode"),
        btnCopyLink: t("adminManage.btnCopyLink"),
        btnShare: t("adminManage.btnShare"),
        btnRevokeInvite: t("adminManage.btnRevokeInvite"),

        confirmTitle: t("adminManage.confirmTitle"),
        confirmDeleteBodyPrefix: t("adminManage.confirmDeleteBodyPrefix"),
        confirmRemoveSelfPermission: t("adminManage.confirmRemoveSelfPermission"),
        confirmRemovePermissionBodyPrefix: t("adminManage.confirmRemovePermissionBodyPrefix"),
        confirmRevokeInvite: t("adminManage.confirmRevokeInvite"),

        statusPending: t("adminManage.statusPending"),
        statusActivated: t("adminManage.statusActivated"),
        statusAccepted: t("adminManage.statusAccepted"),
        statusExpired: t("adminManage.statusExpired"),

        shareInviteTitle: t("adminManage.shareInviteTitle"),

        toastLoadFailed: t("adminManage.toastLoadFailed"),
        toastSaved: t("adminManage.toastSaved"),
        toastSaveFailed: t("adminManage.toastSaveFailed"),
        toastDeleted: t("adminManage.toastDeleted"),
        toastDeleteFailed: t("adminManage.toastDeleteFailed"),
        toastPermissionRemoved: t("adminManage.toastPermissionRemoved"),
        toastRemovePermissionFailed: t("adminManage.toastRemovePermissionFailed"),
        toastMissingOpenid: t("adminManage.toastMissingOpenid"),
        toastSelectAtLeastOne: t("adminManage.toastSelectAtLeastOne"),
        toastPermissionDenied: t("adminManage.toastPermissionDenied"),
        toastSelectAtLeastOneRole: t("adminManage.toastSelectAtLeastOneRole"),
        toastInviteGenerated: t("adminManage.toastInviteGenerated"),
        toastGenerateFailed: t("adminManage.toastGenerateFailed"),
        toastCopied: t("adminManage.toastCopied"),
        toastLoadInviteFailed: t("adminManage.toastLoadInviteFailed"),
        toastNoInviteCode: t("adminManage.toastNoInviteCode"),
        toastNoExternalLink: t("adminManage.toastNoExternalLink"),
        toastInviteRevoked: t("adminManage.toastInviteRevoked"),
        toastInviteActionFailed: t("adminManage.toastInviteActionFailed"),
        toastInvalidExpireDays: t("adminManage.toastInvalidExpireDays")
      };

    case "adminInviteAccept":
      return {
        topBarTitle: t("adminInviteAccept.topBarTitle"),

        invalidText: t("adminInviteAccept.invalidText"),
        loadingText: t("adminInviteAccept.loadingText"),

        fromLabel: t("adminInviteAccept.fromLabel"),
        roleLabel: t("adminInviteAccept.roleLabel"),
        managedLabel: t("adminInviteAccept.managedLabel"),
        roleLogistics: t("adminInviteAccept.roleLogistics"),
        roleSupplier: t("adminInviteAccept.roleSupplier"),
        roleVisitor: t("adminInviteAccept.roleVisitor"),

        adminNameLabel: t("adminInviteAccept.adminNameLabel"),
        adminNamePlaceholder: t("adminInviteAccept.adminNamePlaceholder"),
        adminNameHint: t("adminInviteAccept.adminNameHint"),

        btnAccept: t("adminInviteAccept.btnAccept"),
        btnReject: t("adminInviteAccept.btnReject"),
        btnGoHome: t("adminInviteAccept.btnGoHome"),

        toastAccepted: t("adminInviteAccept.toastAccepted"),
        toastRejected: t("adminInviteAccept.toastRejected"),
        toastLoadFailed: t("adminInviteAccept.toastLoadFailed"),
        toastFailed: t("adminInviteAccept.toastFailed")
      };

    case "adminVisitorAnalytics":
      return {
        topBarTitle: t("adminVisitorAnalytics.topBarTitle"),

        loading: t("adminVisitorAnalytics.loading"),
        loadFail: t("adminVisitorAnalytics.loadFail"),
        empty: t("adminVisitorAnalytics.empty"),
        loadingMore: t("adminVisitorAnalytics.loadingMore"),
        loadMore: t("adminVisitorAnalytics.loadMore"),
        noMore: t("adminVisitorAnalytics.noMore"),

        filtersTitle: t("adminVisitorAnalytics.filtersTitle"),
        filtersHint: t("adminVisitorAnalytics.filtersHint"),
        reset: t("adminVisitorAnalytics.reset"),
        range: t("adminVisitorAnalytics.range"),
        rangeToday: t("adminVisitorAnalytics.rangeToday"),
        range7d: t("adminVisitorAnalytics.range7d"),
        range30d: t("adminVisitorAnalytics.range30d"),
        rangeAll: t("adminVisitorAnalytics.rangeAll"),
        role: t("adminVisitorAnalytics.role"),
        roleVisitor: t("adminVisitorAnalytics.roleVisitor"),
        roleSupplier: t("adminVisitorAnalytics.roleSupplier"),
        roleLogistics: t("adminVisitorAnalytics.roleLogistics"),
        roleAll: t("adminVisitorAnalytics.roleAll"),
        status: t("adminVisitorAnalytics.status"),
        statusAll: t("adminVisitorAnalytics.statusAll"),
        statusApproved: t("adminVisitorAnalytics.statusApproved"),
        statusRejected: t("adminVisitorAnalytics.statusRejected"),
        statusPending: t("adminVisitorAnalytics.statusPending"),
        keywordPh: t("adminVisitorAnalytics.keywordPh"),
        search: t("adminVisitorAnalytics.search"),

        kpiTotal: t("adminVisitorAnalytics.kpiTotal"),
        kpiApproved: t("adminVisitorAnalytics.kpiApproved"),
        kpiRejected: t("adminVisitorAnalytics.kpiRejected"),
        kpiAlerts: t("adminVisitorAnalytics.kpiAlerts"),

        listTitle: t("adminVisitorAnalytics.listTitle"),
        listSub: t("adminVisitorAnalytics.listSub"),
        personKey: t("adminVisitorAnalytics.personKey"),
        phone: t("adminVisitorAnalytics.phone"),
        plate: t("adminVisitorAnalytics.plate"),
        count: t("adminVisitorAnalytics.count"),
        approvedCount: t("adminVisitorAnalytics.approvedCount"),
        rejectedCount: t("adminVisitorAnalytics.rejectedCount"),
        listStatus: t("adminVisitorAnalytics.listStatus"),

        badgeBlack: t("adminVisitorAnalytics.badgeBlack"),
        badgeWhite: t("adminVisitorAnalytics.badgeWhite"),
        unknownName: t("adminVisitorAnalytics.unknownName"),
        unknownPhone: t("adminVisitorAnalytics.unknownPhone"),
        unknownPlate: t("adminVisitorAnalytics.unknownPlate"),
        never: t("adminVisitorAnalytics.never")
      };

    case "adminVisitorAnalyticsDetail":
      return {
        topBarTitle: t("adminVisitorAnalyticsDetail.topBarTitle"),

        loading: t("adminVisitorAnalyticsDetail.loading"),
        notFound: t("adminVisitorAnalyticsDetail.notFound"),
        loadingMore: t("adminVisitorAnalyticsDetail.loadingMore"),
        loadMore: t("adminVisitorAnalyticsDetail.loadMore"),
        noMore: t("adminVisitorAnalyticsDetail.noMore"),

        personKey: t("adminVisitorAnalyticsDetail.personKey"),
        phone: t("adminVisitorAnalyticsDetail.phone"),
        eventName: t("adminVisitorAnalyticsDetail.eventName"),
        plate: t("adminVisitorAnalyticsDetail.plate"),
        lastSeen: t("adminVisitorAnalyticsDetail.lastSeen"),
        listStatus: t("adminVisitorAnalyticsDetail.listStatus"),
        role: t("adminVisitorAnalyticsDetail.role"),
        actionCount: t("adminVisitorAnalyticsDetail.actionCount"),
        lastAction: t("adminVisitorAnalyticsDetail.lastAction"),

        setWhite: t("adminVisitorAnalyticsDetail.setWhite"),
        setBlack: t("adminVisitorAnalyticsDetail.setBlack"),
        clearList: t("adminVisitorAnalyticsDetail.clearList"),
        reasonTitle: t("adminVisitorAnalyticsDetail.reasonTitle"),
        reasonPh: t("adminVisitorAnalyticsDetail.reasonPh"),
        processing: t("adminVisitorAnalyticsDetail.processing"),
        toastSuccess: t("adminVisitorAnalyticsDetail.toastSuccess"),
        toastFail: t("adminVisitorAnalyticsDetail.toastFail"),

        alreadyBlack: t("adminVisitorAnalyticsDetail.alreadyBlack"),
        alreadyWhite: t("adminVisitorAnalyticsDetail.alreadyWhite"),
        alreadyClear: t("adminVisitorAnalyticsDetail.alreadyClear"),

        historyTitle: t("adminVisitorAnalyticsDetail.historyTitle"),
        totalByUser: t("adminVisitorAnalyticsDetail.totalByUser"),
        totalByPlate: t("adminVisitorAnalyticsDetail.totalByPlate"),
        rejectedCount: t("adminVisitorAnalyticsDetail.rejectedCount"),
        noAuditTrail: t("adminVisitorAnalyticsDetail.noAuditTrail"),

        eventsTitle: t("adminVisitorAnalyticsDetail.eventsTitle"),
        noEvents: t("adminVisitorAnalyticsDetail.noEvents"),
        eventId: t("adminVisitorAnalyticsDetail.eventId"),

        showMore: t("adminVisitorAnalyticsDetail.showMore"),
        showLess: t("adminVisitorAnalyticsDetail.showLess"),

        badgeBlack: t("adminVisitorAnalyticsDetail.badgeBlack"),
        badgeWhite: t("adminVisitorAnalyticsDetail.badgeWhite"),
        unknownName: t("adminVisitorAnalyticsDetail.unknownName"),
        unknownPhone: t("adminVisitorAnalyticsDetail.unknownPhone"),
        unknownPlate: t("adminVisitorAnalyticsDetail.unknownPlate"),
        never: t("adminVisitorAnalyticsDetail.never")
      };

    case "adminAuditAnalytics":
      return {
        topBarTitle: t("adminAuditAnalytics.topBarTitle"),

        loading: t("adminAuditAnalytics.loading"),
        loadFailed: t("adminAuditAnalytics.loadFailed"),
        loadingMore: t("adminAuditAnalytics.loadingMore"),
        loadMoreHint: t("adminAuditAnalytics.loadMoreHint"),
        noMore: t("adminAuditAnalytics.noMore"),
        noData: t("adminAuditAnalytics.noData"),

        filtersTitle: t("adminAuditAnalytics.filtersTitle"),
        reset: t("adminAuditAnalytics.reset"),
        range: t("adminAuditAnalytics.range"),
        rangeAll: t("adminAuditAnalytics.rangeAll"),
        rangeToday: t("adminAuditAnalytics.rangeToday"),
        range7d: t("adminAuditAnalytics.range7d"),
        range30d: t("adminAuditAnalytics.range30d"),
        adminRole: t("adminAuditAnalytics.adminRole"),
        scene: t("adminAuditAnalytics.scene"),
        sceneEntry: t("adminAuditAnalytics.sceneEntry"),
        sceneExit: t("adminAuditAnalytics.sceneExit"),
        decision: t("adminAuditAnalytics.decision"),
        decisionApprove: t("adminAuditAnalytics.decisionApprove"),
        decisionReject: t("adminAuditAnalytics.decisionReject"),
        filterAll: t("adminAuditAnalytics.filterAll"),
        search: t("adminAuditAnalytics.search"),
        keywordPh: t("adminAuditAnalytics.keywordPh"),

        kpiTotalReviews: t("adminAuditAnalytics.kpiTotalReviews"),
        kpiActiveAdmins: t("adminAuditAnalytics.kpiActiveAdmins"),
        kpiEntryApproved: t("adminAuditAnalytics.kpiEntryApproved"),
        kpiEntryRejected: t("adminAuditAnalytics.kpiEntryRejected"),
        kpiExitApproved: t("adminAuditAnalytics.kpiExitApproved"),
        kpiExitRejected: t("adminAuditAnalytics.kpiExitRejected"),

        listTitle: t("adminAuditAnalytics.listTitle"),
        roleSuper: t("adminAuditAnalytics.roleSuper"),
        roleSenior: t("adminAuditAnalytics.roleSenior"),
        roleAdmin: t("adminAuditAnalytics.roleAdmin"),
        roleLogistics: t("adminAuditAnalytics.roleLogistics"),
        roleSupplier: t("adminAuditAnalytics.roleSupplier"),
        roleVisitor: t("adminAuditAnalytics.roleVisitor"),
        wechatId: t("adminAuditAnalytics.wechatId"),
        openid: t("adminAuditAnalytics.openid"),
        managedRoles: t("adminAuditAnalytics.managedRoles"),
        allManagedRoles: t("adminAuditAnalytics.allManagedRoles"),
        totalReviews: t("adminAuditAnalytics.totalReviews"),
        approvedCount: t("adminAuditAnalytics.approvedCount"),
        rejectedCount: t("adminAuditAnalytics.rejectedCount"),
        entryApprovedShort: t("adminAuditAnalytics.entryApprovedShort"),
        entryRejectedShort: t("adminAuditAnalytics.entryRejectedShort"),
        exitApprovedShort: t("adminAuditAnalytics.exitApprovedShort"),
        exitRejectedShort: t("adminAuditAnalytics.exitRejectedShort"),
        rejectRate: t("adminAuditAnalytics.rejectRate"),
        detail: t("adminAuditAnalytics.detail")
      };

    case "adminAuditAnalyticsDetail":
      return {
        topBarTitle: t("adminAuditAnalyticsDetail.topBarTitle"),

        loading: t("adminAuditAnalyticsDetail.loading"),
        loadFailed: t("adminAuditAnalyticsDetail.loadFailed"),
        notFound: t("adminAuditAnalyticsDetail.notFound"),
        loadingMore: t("adminAuditAnalyticsDetail.loadingMore"),
        loadMoreHint: t("adminAuditAnalyticsDetail.loadMoreHint"),
        noMore: t("adminAuditAnalyticsDetail.noMore"),
        noData: t("adminAuditAnalyticsDetail.noData"),

        filtersTitle: t("adminAuditAnalyticsDetail.filtersTitle"),
        reset: t("adminAuditAnalyticsDetail.reset"),
        range: t("adminAuditAnalyticsDetail.range"),
        rangeAll: t("adminAuditAnalyticsDetail.rangeAll"),
        rangeToday: t("adminAuditAnalyticsDetail.rangeToday"),
        range7d: t("adminAuditAnalyticsDetail.range7d"),
        range30d: t("adminAuditAnalyticsDetail.range30d"),
        scene: t("adminAuditAnalyticsDetail.scene"),
        sceneEntry: t("adminAuditAnalyticsDetail.sceneEntry"),
        sceneExit: t("adminAuditAnalyticsDetail.sceneExit"),
        decision: t("adminAuditAnalyticsDetail.decision"),
        decisionApprove: t("adminAuditAnalyticsDetail.decisionApprove"),
        decisionReject: t("adminAuditAnalyticsDetail.decisionReject"),
        filterAll: t("adminAuditAnalyticsDetail.filterAll"),
        search: t("adminAuditAnalyticsDetail.search"),
        keywordPh: t("adminAuditAnalyticsDetail.keywordPh"),

        kpiTotalReviews: t("adminAuditAnalyticsDetail.kpiTotalReviews"),
        kpiApproved: t("adminAuditAnalyticsDetail.kpiApproved"),
        kpiRejected: t("adminAuditAnalyticsDetail.kpiRejected"),
        kpiEntryApproved: t("adminAuditAnalyticsDetail.kpiEntryApproved"),
        kpiEntryRejected: t("adminAuditAnalyticsDetail.kpiEntryRejected"),
        kpiExitApproved: t("adminAuditAnalyticsDetail.kpiExitApproved"),
        kpiExitRejected: t("adminAuditAnalyticsDetail.kpiExitRejected"),

        recordsTitle: t("adminAuditAnalyticsDetail.recordsTitle"),
        roleSuper: t("adminAuditAnalyticsDetail.roleSuper"),
        roleSenior: t("adminAuditAnalyticsDetail.roleSenior"),
        roleAdmin: t("adminAuditAnalyticsDetail.roleAdmin"),
        roleLogistics: t("adminAuditAnalyticsDetail.roleLogistics"),
        roleSupplier: t("adminAuditAnalyticsDetail.roleSupplier"),
        roleVisitor: t("adminAuditAnalyticsDetail.roleVisitor"),
        allManagedRoles: t("adminAuditAnalyticsDetail.allManagedRoles"),
        wechatId: t("adminAuditAnalyticsDetail.wechatId"),
        openid: t("adminAuditAnalyticsDetail.openid"),
        managedRoles: t("adminAuditAnalyticsDetail.managedRoles"),
        lastAction: t("adminAuditAnalyticsDetail.lastAction"),
        targetRole: t("adminAuditAnalyticsDetail.targetRole"),
        personName: t("adminAuditAnalyticsDetail.personName"),
        plate: t("adminAuditAnalyticsDetail.plate"),
        eventId: t("adminAuditAnalyticsDetail.eventId"),
        unknown: t("adminAuditAnalyticsDetail.unknown")
      };

    default:
      return {};
  }
}

module.exports = {
  t,
  setLang,
  getLang,
  initLang,
  detectSystemLang,
  getLangOptions,
  getContentLangOptions,
  getSupportedLangCodes,
  langToLabel,
  buildI18n
};