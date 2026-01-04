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

// ✅ 統一初始化語言：只在 app.js onLaunch 呼叫
function initLang() {
  let lang = getLang();
  if (!lang) {
    lang = detectSystemLang();
    setLang(lang);
  }
  return lang;
}

function getLangOptions() {
  return LANG_OPTIONS.slice();
}

function langToLabel(lang) {
  const hit = LANG_OPTIONS.find((x) => x.code === lang);
  return hit ? hit.label : "English";
}

function t(keyPath) {
  const lang = getLang();
  // ✅ fallback 用 eng
  const obj = LANG_MAP[lang] || LANG_MAP.eng;

  const keys = keyPath.split(".");
  let result = obj;
  for (const k of keys) result = result ? result[k] : "";
  return result || "";
}

function buildI18n(namespace) {
  const ns =
    namespace === "basic_form" ? "basicForm" :
    namespace === "safety_agreement" ? "safetyAgreement" :
    namespace === "admin_home" ? "adminHome" :
    namespace === "admin_event_center" ? "adminEventCenter" :
    namespace;

  switch (ns) {
    case "common":
      return {
        settingsLanguage: t("common.settingsLanguage"),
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

    case "role":
      return {
        topBarTitle: t("role.topBarTitle"),
        logistics: t("role.logistics"),
        supplier: t("role.supplier"),
        visitor: t("role.visitor")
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

        logCompany: t("basicForm.logisticsCompany"),
        logCompanyPh: t("basicFormPH.logisticsCompany"),
        cargoInfo: t("basicForm.cargoInfo"),
        cargoInfoPh: t("basicFormPH.cargoInfo"),
        driverName: t("basicForm.driverName"),
        driverNamePh: t("basicFormPH.driverName"),
        plateProvince: t("basicForm.plateProvince"),
        plateProvincePh: t("basicFormPH.plateProvince"),
        plateNumber: t("basicForm.plateNumber"),
        plateNumberPh: t("basicFormPH.plateNumber"),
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
        plate: t("basicForm.plateNumberFull"),
        platePh: t("basicFormPH.plateNumberFull"),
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
        errDriverName: t("basicForm.errDriverName"),
        errPlateProvince: t("basicForm.errPlateProvince"),
        errPlateNumber: t("basicForm.errPlateNumber"),
        errLoadType: t("basicForm.errLoadType"),
        errWaybill: t("basicForm.waybillRequired"),
        errCompanyName: t("basicForm.errCompanyName"),
        errVisitPurpose: t("basicForm.errVisitPurpose"),
        errInvitee: t("basicForm.errInvitee")
      };

    case "safetyAgreement":
      return {
        topBarTitle: t("safetyAgreement.topBarTitle"),

        rulesTitle: t("safetyAgreement.rulesTitle"),
        rulesFallback: t("safetyAgreement.rulesFallback"),

        readTodo: t("safetyAgreement.readTodo"),
        readDone: t("safetyAgreement.readDone"),

        agreeText: t("safetyAgreement.agreeText"),
        agreeDisabled: t("safetyAgreement.agreeDisabled"),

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

        submitted: t("safetyAgreement.submitted")
      };

    case "events":
      return {
        topBarTitle: t("events.topBarTitle"),
        emptyTitle: t("events.emptyTitle"),
        emptyDesc: t("events.emptyDesc"),
        addNew: t("events.addNew"),

        entryTime: t("events.entryTime"),
        reason: t("events.reason"),
        status: t("events.status"),
        statusSubmitted: t("events.statusSubmitted"),
        viewDocs: t("events.viewDocs"),

        createdJustNow: t("events.createdJustNow"),
        loadFail: t("events.loadFail"),

        // statusMeta 用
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
        todoOpenDetail: t("adminEventCenter.todoOpenDetail")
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
  getLangOptions,
  langToLabel,
  buildI18n
};
