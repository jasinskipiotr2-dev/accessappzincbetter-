// miniprogram/i18n/index.js
const eng = require("./eng");
const chs = require("./chs");
const cht = require("./cht");

const LANG_MAP = { eng, chs, cht };

const LANG_OPTIONS = [
  { code: "eng", label: "English" },
  { code: "chs", label: "中文" },
  { code: "cht", label: "中文(繁體)" }
];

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
    const l = (sys.language || "").toLowerCase();
    if (l === "zh_tw" || l === "zh-hant" || l.includes("hant")) return "cht";
    if (l === "zh_cn" || l === "zh-hans" || l === "zh" || l.startsWith("zh")) return "chs";
    return "eng";
  } catch (e) {
    return "eng";
  }
}

// only call in miniprogram/app.js onLaunch
function initLang() {
  let lang = getLang();
  if (!lang) {
    lang = detectSystemLang();
    setLang(lang);
  } else if (!LANG_MAP[lang]) {
    // ✅ 若 storage 被污染，回復成系統預設
    lang = detectSystemLang();
    setLang(lang);
  }
  return lang;
}

function getLangOptions() {
  return LANG_OPTIONS.slice();
}

// ✅ 內容語言（PDF/titleByLang）用同一份 options，未來若你想分開也只改這裡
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
  for (const k of keys) result = result ? result[k] : "";
  return result || "";
}

function buildI18n(namespace) {
  const ns =
    namespace === "user_home" ? "userHome" :
    namespace === "basic_form" ? "basicForm" :
    namespace === "safety_agreement" ? "safetyAgreement" :
    namespace === "admin_home" ? "adminHome" :
    namespace === "admin_event_center" ? "adminEventCenter" :
    namespace === "admin_event_detail" ? "adminEventDetail" :
    namespace === "admin_invite" ? "adminInvite" :
    namespace === "admin_invite_accept" ? "adminInviteAccept" :
    namespace === "admin_manage" ? "adminManage" :
    namespace === "admin_docs" ? "adminDocs" :
    namespace === "admin_safety_rules" ? "adminSafetyRules" :
    namespace === "admin_visitor_analytics" ? "adminVisitorAnalytics" :
    namespace === "admin_visitor_analytics_detail" ? "adminVisitorAnalyticsDetail" :
    namespace === "admin_audit_analytics" ? "adminAuditAnalytics" :
    namespace === "admin_audit_analytics_detail" ? "adminAuditAnalyticsDetail" :
    namespace === "admin_entry_guide" ? "adminEntryGuide" :
    namespace === "privacy_consent" ? "privacyConsent" :
    namespace === "admin_privacy_docs" ? "adminPrivacyDocs" :
    namespace;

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
        openPdf: t("privacyConsent.openPdf"),
        openFail: t("privacyConsent.openFail"),
        readDone: t("privacyConsent.readDone"),
        readTodo: t("privacyConsent.readTodo"),
        readDoneShort: t("privacyConsent.readDoneShort"),
        readTodoShort: t("privacyConsent.readTodoShort"),
        mustReadBoth: t("privacyConsent.mustReadBoth"),
        mustAgree: t("privacyConsent.mustAgree"),
        submit: t("privacyConsent.submit"),
        submitting: t("privacyConsent.submitting"),
        submitted: t("privacyConsent.submitted"),
        submitFail: t("privacyConsent.submitFail"),
        termsLabel: t("privacyConsent.termsLabel"),
        privacyLabel: t("privacyConsent.privacyLabel"),
        versionLabel: t("privacyConsent.versionLabel"),
        cardHint: t("privacyConsent.cardHint"),
        currentStatus: t("privacyConsent.currentStatus"),
        rulesTitle: t("privacyConsent.rulesTitle"),
        agreeText: t("privacyConsent.agreeText"),
        agreeDisabled: t("privacyConsent.agreeDisabled")
      };

    case "userHome":
      return {
        topBarTitle: t("userHome.topBarTitle"),
    
        logistics: t("userHome.logistics"),
        supplier: t("userHome.supplier"),
        visitor: t("userHome.visitor"),
    
        emergencyTitle: t("userHome.emergencyTitle"),
        emergencyDesc: t("userHome.emergencyDesc"),
        emergencyPhone: t("userHome.emergencyPhone"),
    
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
    
        toastMissingInviteCode: t("userHome.toastMissingInviteCode"),
        toastInviteInvalid: t("userHome.toastInviteInvalid"),
        toastInviteVerifyFailed: t("userHome.toastInviteVerifyFailed")
      };

    case "onboarding":
      return {
        topBarTitle: t("onboarding.topBarTitle"),

        stepBasicTitle: t("onboarding.stepBasicTitle"),
        stepBasicDesc: t("onboarding.stepBasicDesc"),
        stepSafetyTitle: t("onboarding.stepSafetyTitle"),
        stepSafetyDesc: t("onboarding.stepSafetyDesc"),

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
        cancelledToast: t("onboarding.cancelledToast"),

        safetyNotReady: t("onboarding.safetyNotReady")
      };

      case "basicForm":
        return {
          topBarTitle: t("basicForm.topBarTitle"),
      
          name: t("basicForm.name"),
          namePh: t("basicFormPH.name"),
          phone: t("basicForm.phone"),
          phonePh: t("basicFormPH.phone"),
      
          // ✅ phone format invalid
          phoneInvalid: t("basicForm.phoneInvalid"),
      
          logCompany: t("basicForm.logisticsCompany"),
          logCompanyPh: t("basicFormPH.logisticsCompany"),
          cargoInfo: t("basicForm.cargoInfo"),
          cargoInfoPh: t("basicFormPH.cargoInfo"),
      
          // ❌ driverName removed
      
          // ❌ plateProvince / plateNumber removed
          plate: t("basicForm.plateNumberFull"),
          platePh: t("basicFormPH.plateNumberFull"),
      
          // ✅ new: plate UI
          plateSuffixPh: t("basicForm.plateSuffixPh"),
          plateHint: t("basicForm.plateHint"),
      
          loadType: t("basicForm.loadType"),
          load: t("basicForm.load"),
          unload: t("basicForm.unload"),
          vehicleWeight: t("basicForm.vehicleWeight"),
          vehicleWeightPh: t("basicFormPH.vehicleWeight"),
          cargoWeight: t("basicForm.cargoWeight"),
          cargoWeightPh: t("basicFormPH.cargoWeight"),
      
          waybill: t("basicForm.waybill"),
          uploadPhoto: t("basicForm.uploadImage"),
          uploadFile: t("basicForm.uploadFile"),
      
          companyName: t("basicForm.company"),
          companyNamePh: t("basicFormPH.company"),
          visitPurpose: t("basicForm.purpose"),
          visitPurposePh: t("basicFormPH.purpose"),
          invitee: t("basicForm.host"),
          inviteePh: t("basicFormPH.host"),
      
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
          errLogCompany: t("basicForm.errLogCompany"),
          errCargoInfo: t("basicForm.errCargoInfo"),
      
          // ❌ errDriverName removed
          // ❌ errPlateProvince removed
          errPlateNumber: t("basicForm.errPlateNumber"),
          errLoadType: t("basicForm.errLoadType"),
          errWaybill: t("basicForm.waybillRequired"),
          errCompanyName: t("basicForm.errCompanyName"),
          errVisitPurpose: t("basicForm.errVisitPurpose"),
          errInvitee: t("basicForm.errInvitee"),
      
          readonlyHint: t("basicForm.readonlyHint"),
        };

    case "safetyAgreement":
      return {
        topBarTitle: t("safetyAgreement.topBarTitle"),

        rulesTitle: t("safetyAgreement.rulesTitle"),

        openPdf: t("safetyAgreement.openPdf"),
        readTodo: t("safetyAgreement.readTodo"),
        readDone: t("safetyAgreement.readDone"),
        readTodoShort: t("safetyAgreement.readTodoShort"),
        readDoneShort: t("safetyAgreement.readDoneShort"),

        agreeText: t("safetyAgreement.agreeText"),
        agreeDisabled: t("safetyAgreement.agreeDisabled"),
        noDocsTip: t("safetyAgreement.noDocsTip"),

        signatureTitle: t("safetyAgreement.signatureTitle"),
        signaturePlaceholder: t("safetyAgreement.signaturePlaceholder"),
        signBtn: t("safetyAgreement.signBtn"),
        clearSignBtn: t("safetyAgreement.clearSignBtn"),

        submit: t("safetyAgreement.submit"),

        signPadTitle: t("safetyAgreement.signPadTitle"),
        padClear: t("safetyAgreement.padClear"),
        padCancel: t("safetyAgreement.padCancel"),
        padSave: t("safetyAgreement.padSave"),

        signSaved: t("safetyAgreement.signSaved"),
        signSaveFail: t("safetyAgreement.signSaveFail"),

        errNeedRead: t("safetyAgreement.errNeedRead"),
        errNeedAgree: t("safetyAgreement.errNeedAgree"),
        errNeedSign: t("safetyAgreement.errNeedSign"),
        errSubmitFail: t("safetyAgreement.errSubmitFail"),
        errUploadFail: t("safetyAgreement.errUploadFail"),

        submitted: t("safetyAgreement.submitted"),

        readonlyHint: t("safetyAgreement.readonlyHint"),
        signatureLoading: t("safetyAgreement.signatureLoading")
      };

    case "events":
      return {
        topBarTitle: t("events.topBarTitle"),
    
        loading: t("events.loading"),
        noMore: t("events.noMore"),
        emptyTitle: t("events.emptyTitle"),
        emptyDesc: t("events.emptyDesc"),
    
        itemSummaryFallback: t("events.itemSummaryFallback"),
        todoOpenDetail: t("events.todoOpenDetail"),
        loadFail: t("events.loadFail"),
    
        statusEntryPending: t("events.statusEntryPending"),
        statusEntryApproved: t("events.statusEntryApproved"),
        statusExitPending: t("events.statusExitPending"),
        statusExitApproved: t("events.statusExitApproved"),
        statusEntryRejected: t("events.statusEntryRejected"),
        statusExitRejected: t("events.statusExitRejected"),
        statusCancelled: t("events.statusCancelled"),
        statusUnknown: t("events.statusUnknown")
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

    // ✅ NEW: admin_event_center
    case "adminEventCenter":
      return {
        topBarTitle: t("adminEventCenter.topBarTitle"),

        tabPending: t("adminEventCenter.tabPending"),
        tabApproved: t("adminEventCenter.tabApproved"),
        tabRejected: t("adminEventCenter.tabRejected"),
        tabCancelled: t("adminEventCenter.tabCancelled"),

        roleLogistics: t("adminEventCenter.roleLogistics"),
        roleSupplier: t("adminEventCenter.roleSupplier"),
        roleVisitor: t("adminEventCenter.roleVisitor"),
        roleUnknown: t("adminEventCenter.roleUnknown"),

        unknownName: t("adminEventCenter.unknownName"),
        unknownPlate: t("adminEventCenter.unknownPlate"),

        loading: t("adminEventCenter.loading"),
        emptyTitle: t("adminEventCenter.emptyTitle"),
        emptyDesc: t("adminEventCenter.emptyDesc"),
        noMore: t("adminEventCenter.noMore"),
        loadFail: t("adminEventCenter.loadFail"),

        top: t("adminEventCenter.top"),
        todoOpenDetail: t("adminEventCenter.todoOpenDetail"),

        // ✅ NEW: filters
        searchPlaceholder: t("adminEventCenter.searchPlaceholder"),
        startDate: t("adminEventCenter.startDate"),
        endDate: t("adminEventCenter.endDate"),
        dateTo: t("adminEventCenter.dateTo"),
        apply: t("adminEventCenter.apply"),
        clear: t("adminEventCenter.clear"),
        invalidDate: t("adminEventCenter.invalidDate"),
        filterOn: t("adminEventCenter.filterOn"),

        badgeBlack: t("adminEventCenter.badgeBlack"),
        badgeWhite: t("adminEventCenter.badgeWhite")
      };

    // ✅ NEW: admin_event_detail
    case "adminEventDetail":
      return {
        // top bar / state
        topBarTitle: t("adminEventDetail.topBarTitle"),
        loading: t("adminEventDetail.loading"),
        loadFail: t("adminEventDetail.loadFail"),

        // empty / not found
        notFoundTitle: t("adminEventDetail.notFoundTitle"),
        notFoundDesc: t("adminEventDetail.notFoundDesc"),

        // summary card (WXML uses these short keys)
        summaryTitle: t("adminEventDetail.summaryTitle"),
        role: t("adminEventDetail.role"),
        name: t("adminEventDetail.name"),
        plate: t("adminEventDetail.plate"),
        submittedAt: t("adminEventDetail.submittedAt"),
        updatedAt: t("adminEventDetail.updatedAt"),
        eventId: t("adminEventDetail.eventId"),

        // section titles
        basicTitle: t("adminEventDetail.basicTitle"),
        safetyTitle: t("adminEventDetail.safetyTitle"),
        adminTitle: t("adminEventDetail.adminTitle"),
        historyTitle: t("adminEventDetail.historyTitle"),

        // basic form
        noBasic: t("adminEventDetail.noBasic"),
        attachments: t("adminEventDetail.attachments"),
        attachmentHint: t("adminEventDetail.attachmentHint"),
        basicFormId: t("adminEventDetail.basicFormId"),

        // safety
        noSafety: t("adminEventDetail.noSafety"),
        agreed: t("adminEventDetail.agreed"),
        yes: t("adminEventDetail.yes"),
        no: t("adminEventDetail.no"),
        safetyId: t("adminEventDetail.safetyId"),
        rulesText: t("adminEventDetail.rulesText"),
        signature: t("adminEventDetail.signature"),
        signatureHint: t("adminEventDetail.signatureHint"),

        // ✅ exit review (only in exit flow)
        exitReviewTitle: t("adminEventDetail.exitReviewTitle"),
        exitNoForm: t("adminEventDetail.exitNoForm"),
        exitAttachments: t("adminEventDetail.exitAttachments"),
        exitFormId: t("adminEventDetail.exitFormId"),
        exitAdminFillHint: t("adminEventDetail.exitAdminFillHint"),

        // ✅ exit note editor
        exitNoteTitle: t("adminEventDetail.exitNoteTitle"),
        exitNoteHint: t("adminEventDetail.exitNoteHint"),
        exitNotePlaceholder: t("adminEventDetail.exitNotePlaceholder"),
        exitNoteRequired: t("adminEventDetail.exitNoteRequired"),
        exitNoteSave: t("adminEventDetail.exitNoteSave"),
        exitNoteSaving: t("adminEventDetail.exitNoteSaving"),

        // ✅ waybill (admin only, logistics + exit_approved)
        waybillTitle: t("adminEventDetail.waybillTitle"),
        openWaybill: t("adminEventDetail.openWaybill"),
        openFile: t("adminEventDetail.openFile"),
        opening: t("adminEventDetail.opening"),
        waybillHint: t("adminEventDetail.waybillHint"),
        waybillCloudPath: t("adminEventDetail.waybillCloudPath"),
        waybillNotReady: t("adminEventDetail.waybillNotReady"),
        generating: t("adminEventDetail.generating"),
        retrying: t("adminEventDetail.retrying"),
        openFail: t("adminEventDetail.openFail"),
        waybillUnavailable: t("adminEventDetail.waybillUnavailable"),

        // admin meta
        openid: t("adminEventDetail.openid"),
        status: t("adminEventDetail.status"),
        reviewedBy: t("adminEventDetail.reviewedBy"),
        reviewNote: t("adminEventDetail.reviewNote"),
        violationCount: t("adminEventDetail.violationCount"),
        hasRecord: t("adminEventDetail.hasRecord"),

        // history
        totalByUser: t("adminEventDetail.totalByUser"),
        totalByPlate: t("adminEventDetail.totalByPlate"),
        rejectedCount: t("adminEventDetail.rejectedCount"),
        noAuditTrail: t("adminEventDetail.noAuditTrail"),

        // fallback
        auditItemFallback: t("adminEventDetail.auditItemFallback"),
        unknownName: t("adminEventDetail.unknownName"),
        unknownPlate: t("adminEventDetail.unknownPlate"),

        // review buttons / dialogs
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

        processing: t("adminEventDetail.processing"),
        noReviewAction: t("adminEventDetail.noReviewAction"),

        toastSuccess: t("adminEventDetail.toastSuccess"),
        toastFail: t("adminEventDetail.toastFail"),

        confirm: t("adminEventDetail.confirm"),
        back: t("adminEventDetail.back"),

        badgeBlack: t("adminEventDetail.badgeBlack"),
        badgeWhite: t("adminEventDetail.badgeWhite")
      };

    case "entryInfo":
      return {
        topBarTitle: t("entryInfo.topBarTitle"),
        loading: t("entryInfo.loading"),
        loadFail: t("entryInfo.loadFail"),
        notFoundTitle: t("entryInfo.notFoundTitle"),
        notFoundDesc: t("entryInfo.notFoundDesc"),
    
        gateTitle: t("entryInfo.gateTitle"),
        gateFallback: t("entryInfo.gateFallback"),
        mapTitle: t("entryInfo.mapTitle"),
        noteTitle: t("entryInfo.noteTitle"),
        noteFallback: t("entryInfo.noteFallback"),
    
        applyExit: t("entryInfo.applyExit"),
        exitPendingHint: t("entryInfo.exitPendingHint"),
    
        approvedHeroText: t("entryInfo.approvedHeroText"),
        approvedTitle: t("entryInfo.approvedTitle"),
        approvedDesc: t("entryInfo.approvedDesc"),
        approvedPendingDesc: t("entryInfo.approvedPendingDesc"),
    
        statusLabel: t("entryInfo.statusLabel"),
        approvalTimeLabel: t("entryInfo.approvalTimeLabel"),
        scrollForEntryInfo: t("entryInfo.scrollForEntryInfo"),
        entryGuideTitle: t("entryInfo.entryGuideTitle"),
    
        liveClockHint: t("entryInfo.liveClockHint"),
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

        todo: t("offboarding.todo"),
        done: t("offboarding.done"),

        stepExitFormTitle: t("offboarding.stepExitFormTitle"),
        stepExitFormDesc: t("offboarding.stepExitFormDesc"),
        stepNoNeedTitle: t("offboarding.stepNoNeedTitle"),
        stepNoNeedDesc: t("offboarding.stepNoNeedDesc"),
        noNeedToast: t("offboarding.noNeedToast"),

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
        notAllowedTitle: t("exitForm.notAllowedTitle"),
        notAllowedDesc: t("exitForm.notAllowedDesc"),
    
        // buttons
        uploadPhoto: t("exitForm.uploadPhoto"),
        uploadFile: t("exitForm.uploadFile"),
        submit: t("exitForm.submit"),
        reset: t("exitForm.reset"),
        savedOk: t("exitForm.savedOk"),
    
        // reset modal
        resetTitle: t("exitForm.resetTitle"),
        resetConfirm: t("exitForm.resetConfirm"),
        resetOk: t("exitForm.resetOk"),
        resetCancel: t("exitForm.resetCancel"),
        resetDone: t("exitForm.resetDone"),
    
        // attachment block
        attachments: t("exitForm.attachments"),
        errAttachments: t("exitForm.errAttachments"),
        errAttachmentsMax: t("exitForm.errAttachmentsMax"),
        attachHint: t("exitForm.attachHint"),
        previewNotSupported: t("exitForm.previewNotSupported"),

        readonlyHint: t("exitForm.readonlyHint"),
    
        // validation
        phoneInvalid: t("exitForm.phoneInvalid"),
    
        // ✅ schema-driven fields keys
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
    
        shippingMethod: t("exitForm.shippingMethod"),
        shippingMethodPh: t("exitForm.shippingMethodPh"),
        errShippingMethod: t("exitForm.errShippingMethod"),
    
        eta: t("exitForm.eta"),
        etaPh: t("exitForm.etaPh"),
    
        shippingFee: t("exitForm.shippingFee"),
        shippingFeePh: t("exitForm.shippingFeePh"),
    
        hsCode: t("exitForm.hsCode"),
        hsCodePh: t("exitForm.hsCodePh"),
    
        specialMarks: t("exitForm.specialMarks"),
        specialMarksPh: t("exitForm.specialMarksPh")
      };
    
    case "exitInfo":
      return {
        topBarTitle: t("exitInfo.topBarTitle"),
        loading: t("exitInfo.loading"),
        loadFail: t("exitInfo.loadFail"),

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

        waybillTitle: t("exitInfo.waybillTitle"),
        downloadPdf: t("exitInfo.downloadPdf"),

        exportTitle: t("exitInfo.exportTitle"),
        exportPdf: t("exitInfo.exportPdf"),
        pdfNotReadyHint: t("exitInfo.pdfNotReadyHint"),

        openFail: t("exitInfo.openFail"),
        demoPdfTodo: t("exitInfo.demoPdfTodo"),
        generating: t("exitInfo.generating"),
        retrying: t("exitInfo.retrying"),
        callFail: t("exitInfo.callFail"),

        exitPermitBadge: t("exitInfo.exitPermitBadge"),
        exitPendingBadge: t("exitInfo.exitPendingBadge"),
        exitPermitTitle: t("exitInfo.exitPermitTitle"),
        exitPendingTitle: t("exitInfo.exitPendingTitle"),
        exitPermitDesc: t("exitInfo.exitPermitDesc"),
        exitPendingDesc: t("exitInfo.exitPendingDesc"),

        trackingNumber: t("exitInfo.trackingNumber"),
        receiverName: t("exitInfo.receiverName"),
        receiverPhone: t("exitInfo.receiverPhone"),
        receiverAddress: t("exitInfo.receiverAddress"),
        cargoDesc: t("exitInfo.cargoDesc"),
        cargoQty: t("exitInfo.cargoQty"),
        cargoWeight: t("exitInfo.cargoWeight"),
        specialMarks: t("exitInfo.specialMarks"),
      };

    case "adminManage":
      return {
        topBarTitle: t("adminManage.topBarTitle"),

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

        permissionSectionTitle: t("adminManage.permissionSectionTitle"),
        myAdminProfileTitle: t("adminManage.myAdminProfileTitle"),
        hintEditable: t("adminManage.hintEditable"),
        emptyText: t("adminManage.emptyText"),

        labelAdminName: t("adminManage.labelAdminName"),
        labelAdminNameSelf: t("adminManage.labelAdminNameSelf"),
        adminNamePlaceholder: t("adminManage.adminNamePlaceholder"),
        labelRole: t("adminManage.labelRole"),
        labelManaged: t("adminManage.labelManaged"),
        labelCreatedBy: t("adminManage.labelCreatedBy"),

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

        roleSuperAdmin: t("adminManage.roleSuperAdmin"),
        roleSeniorAdmin: t("adminManage.roleSeniorAdmin"),
        roleAdmin: t("adminManage.roleAdmin"),
        roleLogistics: t("adminManage.roleLogistics"),
        roleSupplier: t("adminManage.roleSupplier"),
        roleVisitor: t("adminManage.roleVisitor"),

        confirmTitle: t("adminManage.confirmTitle"),
        confirmDeleteBodyPrefix: t("adminManage.confirmDeleteBodyPrefix"),
        confirmRemoveSelfPermission: t("adminManage.confirmRemoveSelfPermission"),
        confirmRemovePermissionBodyPrefix: t("adminManage.confirmRemovePermissionBodyPrefix"),
        confirmRevokeInvite: t("adminManage.confirmRevokeInvite"),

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
        toastInvalidExpireDays: t("adminManage.toastInvalidExpireDays"),

        shareInviteTitle: t("adminManage.shareInviteTitle"),

        loading: t("adminManage.loading"),
        statusPending: t("adminManage.statusPending"),
        statusActivated: t("adminManage.statusActivated"),
        statusAccepted: t("adminManage.statusAccepted"),
        statusExpired: t("adminManage.statusExpired")
      };

    case "adminInviteAccept":
      return {
        topBarTitle: t("adminInviteAccept.topBarTitle"),

        invalidText: t("adminInviteAccept.invalidText"),
        btnGoHome: t("adminInviteAccept.btnGoHome"),

        loadingText: t("adminInviteAccept.loadingText"),

        fromLabel: t("adminInviteAccept.fromLabel"),
        roleLabel: t("adminInviteAccept.roleLabel"),
        managedLabel: t("adminInviteAccept.managedLabel"),

        btnAccept: t("adminInviteAccept.btnAccept"),
        btnReject: t("adminInviteAccept.btnReject"),

        roleLogistics: t("adminInviteAccept.roleLogistics"),
        roleSupplier: t("adminInviteAccept.roleSupplier"),
        roleVisitor: t("adminInviteAccept.roleVisitor"),

        adminNameLabel: t("adminInviteAccept.adminNameLabel"),
        adminNamePlaceholder: t("adminInviteAccept.adminNamePlaceholder"),
        adminNameHint: t("adminInviteAccept.adminNameHint"),

        toastAccepted: t("adminInviteAccept.toastAccepted"),
        toastRejected: t("adminInviteAccept.toastRejected"),
        toastLoadFailed: t("adminInviteAccept.toastLoadFailed"),
        toastFailed: t("adminInviteAccept.toastFailed")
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
    
        moveUp: t("adminEntryGuide.moveUp"),
        moveDown: t("adminEntryGuide.moveDown"),
        remove: t("adminEntryGuide.remove"),
    
        addItem: t("adminEntryGuide.addItem"),
        uploadImage: t("adminEntryGuide.uploadImage"),
        uploadFile: t("adminEntryGuide.uploadFile"),
        reuploadImage: t("adminEntryGuide.reuploadImage"),
        reuploadFile: t("adminEntryGuide.reuploadFile"),
        fileName: t("adminEntryGuide.fileName"),
        fileNamePh: t("adminEntryGuide.fileNamePh"),
        textItemPh: t("adminEntryGuide.textItemPh"),
    
        addBlock: t("adminEntryGuide.addBlock"),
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

        roleLabel: t("adminSafetyRules.roleLabel"),
        roleLogistics: t("adminSafetyRules.roleLogistics"),
        roleSupplier: t("adminSafetyRules.roleSupplier"),
        roleVisitor: t("adminSafetyRules.roleVisitor"),

        publishLabel: t("adminSafetyRules.publishLabel"),
        docsLabel: t("adminSafetyRules.docsLabel"),
        versionsLabel: t("adminSafetyRules.versionsLabel"),

        loading: t("adminSafetyRules.loading"),
        empty: t("adminSafetyRules.empty"),
        emptyPublish: t("adminSafetyRules.emptyPublish"),
        emptyDocs: t("adminSafetyRules.emptyDocs"),

        showArchived: t("adminSafetyRules.showArchived"),
        archived: t("adminSafetyRules.archived"),

        preview: t("adminSafetyRules.preview"),
        reset: t("adminSafetyRules.reset"),
        publish: t("adminSafetyRules.publish"),
        dirtyHint: t("adminSafetyRules.dirtyHint"),

        apply: t("adminSafetyRules.apply"),
        applied: t("adminSafetyRules.applied"),

        addDoc: t("adminSafetyRules.addDoc"),

        title: t("adminSafetyRules.title"),
        titlePh: t("adminSafetyRules.titlePh"),
        createBtn: t("adminSafetyRules.createBtn"),
        save: t("adminSafetyRules.save"),
        cancel: t("adminSafetyRules.cancel"),
        done: t("adminSafetyRules.done"),
        close: t("adminSafetyRules.close"),

        adjustOrder: t("adminSafetyRules.adjustOrder"),

        manage: t("adminSafetyRules.manage"),
        withdraw: t("adminSafetyRules.withdraw"),
        versions: t("adminSafetyRules.versions"),

        addVersion: t("adminSafetyRules.addVersion"),
        newVersion: t("adminSafetyRules.newVersion"),
        versionNamePh: t("adminSafetyRules.versionNamePh"),
        versionNamePh2: t("adminSafetyRules.versionNamePh2"),

        uploadByLang: t("adminSafetyRules.uploadByLang"),
        pickPdf: t("adminSafetyRules.pickPdf"),
        pickedFiles: t("adminSafetyRules.pickedFiles"),
        defaultLang: t("adminSafetyRules.defaultLang"),
        firstAsDefaultHint: t("adminSafetyRules.firstAsDefaultHint"),
        addVerHint: t("adminSafetyRules.addVerHint"),

        editVersionFiles: t("adminSafetyRules.editVersionFiles"),
        docTitle: t("adminSafetyRules.docTitle"),
        filesByLang: t("adminSafetyRules.filesByLang"),
        default: t("adminSafetyRules.default"),
        onlyOneFileHint: t("adminSafetyRules.onlyOneFileHint"),

        renameVersion: t("adminSafetyRules.renameVersion"),
        chooseVersion: t("adminSafetyRules.chooseVersion"),
        selected: t("adminSafetyRules.selected"),
        useThis: t("adminSafetyRules.useThis"),

        chooseLang: t("adminSafetyRules.chooseLang"),
        choose: t("adminSafetyRules.choose"),

        editTitle: t("adminSafetyRules.editTitle"),
        archive: t("adminSafetyRules.archive"),
        unarchive: t("adminSafetyRules.unarchive"),
        delete: t("adminSafetyRules.delete"),
        replace: t("adminSafetyRules.replace"),
        upload: t("adminSafetyRules.upload"),
        setDefault: t("adminSafetyRules.setDefault"),

        cantArchiveAppliedDoc: t("adminSafetyRules.cantArchiveAppliedDoc"),
        cantArchiveSelectedVersion: t("adminSafetyRules.cantArchiveSelectedVersion"),

        confirmTitle: t("adminSafetyRules.confirmTitle"),
        confirmDeletePdfPrefix: t("adminSafetyRules.confirmDeletePdfPrefix"),

        // toasts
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

    case "adminVisitorAnalytics":
      return {
        topBarTitle: t("adminVisitorAnalytics.topBarTitle"),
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
        loading: t("adminVisitorAnalytics.loading"),
        empty: t("adminVisitorAnalytics.empty"),
    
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
        never: t("adminVisitorAnalytics.never"),
        loadFail: t("adminVisitorAnalytics.loadFail"),
        loadMore: t("adminVisitorAnalytics.loadMore"),
        loadingMore: t("adminVisitorAnalytics.loadingMore"),
        noMore: t("adminVisitorAnalytics.noMore")
      };
    
    case "adminVisitorAnalyticsDetail":
      return {
        topBarTitle: t("adminVisitorAnalyticsDetail.topBarTitle"),
        loading: t("adminVisitorAnalyticsDetail.loading"),
        notFound: t("adminVisitorAnalyticsDetail.notFound"),
    
        personKey: t("adminVisitorAnalyticsDetail.personKey"),
        phone: t("adminVisitorAnalyticsDetail.phone"),
        eventName: t("adminVisitorAnalyticsDetail.eventName"),
        plate: t("adminVisitorAnalyticsDetail.plate"),
        lastSeen: t("adminVisitorAnalyticsDetail.lastSeen"),
        listStatus: t("adminVisitorAnalyticsDetail.listStatus"),
    
        setWhite: t("adminVisitorAnalyticsDetail.setWhite"),
        setBlack: t("adminVisitorAnalyticsDetail.setBlack"),
        clearList: t("adminVisitorAnalyticsDetail.clearList"),
        reasonTitle: t("adminVisitorAnalyticsDetail.reasonTitle"),
        reasonPh: t("adminVisitorAnalyticsDetail.reasonPh"),
        processing: t("adminVisitorAnalyticsDetail.processing"),
        toastSuccess: t("adminVisitorAnalyticsDetail.toastSuccess"),
        toastFail: t("adminVisitorAnalyticsDetail.toastFail"),
    
        badgeBlack: t("adminVisitorAnalyticsDetail.badgeBlack"),
        badgeWhite: t("adminVisitorAnalyticsDetail.badgeWhite"),
        alreadyBlack: t("adminVisitorAnalyticsDetail.alreadyBlack"),
        alreadyWhite: t("adminVisitorAnalyticsDetail.alreadyWhite"),
        alreadyClear: t("adminVisitorAnalyticsDetail.alreadyClear"),
    
        role: t("adminVisitorAnalyticsDetail.role"),
    
        actionCount: t("adminVisitorAnalyticsDetail.actionCount"),
        lastAction: t("adminVisitorAnalyticsDetail.lastAction"),
        showMore: t("adminVisitorAnalyticsDetail.showMore"),
        showLess: t("adminVisitorAnalyticsDetail.showLess"),
    
        loadingMore: t("adminVisitorAnalyticsDetail.loadingMore"),
        loadMore: t("adminVisitorAnalyticsDetail.loadMore"),
        noMore: t("adminVisitorAnalyticsDetail.noMore"),
    
        historyTitle: t("adminVisitorAnalyticsDetail.historyTitle"),
        totalByUser: t("adminVisitorAnalyticsDetail.totalByUser"),
        totalByPlate: t("adminVisitorAnalyticsDetail.totalByPlate"),
        rejectedCount: t("adminVisitorAnalyticsDetail.rejectedCount"),
        noAuditTrail: t("adminVisitorAnalyticsDetail.noAuditTrail"),
    
        eventsTitle: t("adminVisitorAnalyticsDetail.eventsTitle"),
        noEvents: t("adminVisitorAnalyticsDetail.noEvents"),
        eventId: t("adminVisitorAnalyticsDetail.eventId"),
    
        unknownName: t("adminVisitorAnalyticsDetail.unknownName"),
        unknownPhone: t("adminVisitorAnalyticsDetail.unknownPhone"),
        unknownPlate: t("adminVisitorAnalyticsDetail.unknownPlate"),
        never: t("adminVisitorAnalyticsDetail.never")
      };

    case "adminAuditAnalytics":
      return {
        topBarTitle: t("adminAuditAnalytics.topBarTitle"),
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

        loading: t("adminAuditAnalytics.loading"),
        loadFailed: t("adminAuditAnalytics.loadFailed"),
        loadingMore: t("adminAuditAnalytics.loadingMore"),
        loadMoreHint: t("adminAuditAnalytics.loadMoreHint"),
        noMore: t("adminAuditAnalytics.noMore"),
        noData: t("adminAuditAnalytics.noData"),

        listTitle: t("adminAuditAnalytics.listTitle"),

        kpiTotalReviews: t("adminAuditAnalytics.kpiTotalReviews"),
        kpiActiveAdmins: t("adminAuditAnalytics.kpiActiveAdmins"),
        kpiEntryApproved: t("adminAuditAnalytics.kpiEntryApproved"),
        kpiEntryRejected: t("adminAuditAnalytics.kpiEntryRejected"),
        kpiExitApproved: t("adminAuditAnalytics.kpiExitApproved"),
        kpiExitRejected: t("adminAuditAnalytics.kpiExitRejected"),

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

        noData: t("adminAuditAnalyticsDetail.noData"),
        noMore: t("adminAuditAnalyticsDetail.noMore"),
        loadingMore: t("adminAuditAnalyticsDetail.loadingMore"),
        loadMoreHint: t("adminAuditAnalyticsDetail.loadMoreHint"),

        recordsTitle: t("adminAuditAnalyticsDetail.recordsTitle"),

        kpiTotalReviews: t("adminAuditAnalyticsDetail.kpiTotalReviews"),
        kpiApproved: t("adminAuditAnalyticsDetail.kpiApproved"),
        kpiRejected: t("adminAuditAnalyticsDetail.kpiRejected"),
        kpiEntryApproved: t("adminAuditAnalyticsDetail.kpiEntryApproved"),
        kpiEntryRejected: t("adminAuditAnalyticsDetail.kpiEntryRejected"),
        kpiExitApproved: t("adminAuditAnalyticsDetail.kpiExitApproved"),
        kpiExitRejected: t("adminAuditAnalyticsDetail.kpiExitRejected"),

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
    
    case "adminPrivacyDocs":
      return {
        topBarTitle: t("adminPrivacyDocs.topBarTitle"),
        termsDoc: t("adminPrivacyDocs.termsDoc"),
        privacyDoc: t("adminPrivacyDocs.privacyDoc"),
        createVersion: t("adminPrivacyDocs.createVersion"),
        versionLabel: t("adminPrivacyDocs.versionLabel"),
        editItemLabel: t("adminPrivacyDocs.editItemLabel"),
        publishedBadge: t("adminPrivacyDocs.publishedBadge"),
        archivedBadge: t("adminPrivacyDocs.archivedBadge"),
        publish: t("adminPrivacyDocs.publish"),
        published: t("adminPrivacyDocs.published"),
        publishFail: t("adminPrivacyDocs.publishFail"),
        defaultLang: t("adminPrivacyDocs.defaultLang"),
        defaultShort: t("adminPrivacyDocs.defaultShort"),
        setDefault: t("adminPrivacyDocs.setDefault"),
        uploadPdf: t("adminPrivacyDocs.uploadPdf"),
        previewPdf: t("adminPrivacyDocs.previewPdf"),
        noAttachment: t("adminPrivacyDocs.noAttachment"),
        openFail: t("adminPrivacyDocs.openFail"),
        pickFail: t("adminPrivacyDocs.pickFail"),
        pickSuccess: t("adminPrivacyDocs.pickSuccess"),
        save: t("adminPrivacyDocs.save"),
        saved: t("adminPrivacyDocs.saved"),
        saveFail: t("adminPrivacyDocs.saveFail"),
        created: t("adminPrivacyDocs.created"),
        createFail: t("adminPrivacyDocs.createFail"),
        loadFail: t("adminPrivacyDocs.loadFail"),
        noVersion: t("adminPrivacyDocs.noVersion"),
        more: t("adminPrivacyDocs.more"),
        showArchived: t("adminPrivacyDocs.showArchived"),
        showMore: t("adminPrivacyDocs.showMore"),
        showLess: t("adminPrivacyDocs.showLess"),
        archive: t("adminPrivacyDocs.archive"),
        archived: t("adminPrivacyDocs.archived"),
        archiveFail: t("adminPrivacyDocs.archiveFail"),
        unarchive: t("adminPrivacyDocs.unarchive"),
        unarchived: t("adminPrivacyDocs.unarchived"),
        delete: t("adminPrivacyDocs.delete"),
        deleted: t("adminPrivacyDocs.deleted"),
        deleteFail: t("adminPrivacyDocs.deleteFail"),
        deleteFile: t("adminPrivacyDocs.deleteFile"),
        empty: t("adminPrivacyDocs.empty"),
        deleteConfirmTitle: t("adminPrivacyDocs.deleteConfirmTitle"),
        deleteVersionConfirm: t("adminPrivacyDocs.deleteVersionConfirm"),
        cancel: t("adminPrivacyDocs.cancel"),
        currentPublishedBadge: t("adminPrivacyDocs.currentPublishedBadge"),
        historyPublishedBadge: t("adminPrivacyDocs.historyPublishedBadge"),
        reorder: t("adminPrivacyDocs.reorder"),
        done: t("adminPrivacyDocs.done"),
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
