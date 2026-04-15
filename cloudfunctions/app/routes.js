// cloudfunctions/app/routes.js
const auth = require("./handlers/auth");
const basic = require("./handlers/basic");
const safety = require("./handlers/safety");
const entryGuide = require("./handlers/entry_guide");
const eventsUser = require("./handlers/events_user");
const exit = require("./handlers/exit");
const adminEvents = require("./handlers/admin_events");
const adminUsers = require("./handlers/admin_users");
const adminInvites = require("./handlers/admin_invites");
const adminManage = require("./handlers/admin_manage");
const waybill = require("./handlers/waybill");
const adminVisitorAnalytics = require("./handlers/admin_visitor_analytics");
const adminAuditAnalytics = require("./handlers/admin_audit_analytics");
const privacyDocs = require("./handlers/privacy_docs");

// action -> handler
const ROUTES = {
  // Auth
  authLogin: auth.authLogin,

  // Privacy consent (user)
  privacyConsentStatusGet: privacyDocs.privacyConsentStatusGet,
  privacyConsentGetCurrent: privacyDocs.privacyConsentGetCurrent,
  privacyConsentSubmit: privacyDocs.privacyConsentSubmit,

  // Privacy docs (admin)
  adminPrivacyDocsGet: privacyDocs.adminPrivacyDocsGet,
  adminPrivacyDocVersionCreate: privacyDocs.adminPrivacyDocVersionCreate,
  adminPrivacyDocVersionUpdateContent: privacyDocs.adminPrivacyDocVersionUpdateContent,
  adminPrivacyDocVersionUpsertLangFile: privacyDocs.adminPrivacyDocVersionUpsertLangFile,
  adminPrivacyDocPublishSet: privacyDocs.adminPrivacyDocPublishSet,
  adminPrivacyDocVersionSetDefaultLang: privacyDocs.adminPrivacyDocVersionSetDefaultLang,
  adminPrivacyDocVersionDeleteLangFile: privacyDocs.adminPrivacyDocVersionDeleteLangFile,
  adminPrivacyDocVersionSetArchived: privacyDocs.adminPrivacyDocVersionSetArchived,
  adminPrivacyDocVersionDelete: privacyDocs.adminPrivacyDocVersionDelete,
  adminPrivacyDocVersionsReorder: privacyDocs.adminPrivacyDocVersionsReorder,

  // Basic form
  basicSubmit: basic.basicSubmit,
  basicGet: basic.basicGet,

  // Safety (user)
  safetyGetContent: safety.safetyGetContent,
  safetySubmit: safety.safetySubmit,
  safetyGet: safety.safetyGet,

  // Safety (admin)
  adminSafetyDocsList: safety.adminSafetyDocsList,
  adminSafetyDocCreate: safety.adminSafetyDocCreate,
  adminSafetyDocRenameTitle: safety.adminSafetyDocRenameTitle,
  adminSafetyDocSetArchived: safety.adminSafetyDocSetArchived,
  adminSafetyDocsReorder: safety.adminSafetyDocsReorder,
  adminSafetyDocVersionCreate: safety.adminSafetyDocVersionCreate,
  adminSafetyDocVersionSetArchived: safety.adminSafetyDocVersionSetArchived,
  adminSafetyDocVersionRename: safety.adminSafetyDocVersionRename,
  adminSafetyDocVersionRenameName: safety.adminSafetyDocVersionRename,
  adminSafetyDocVersionUpsertLangFile: safety.adminSafetyDocVersionUpsertLangFile,
  adminSafetyDocVersionSetDefaultLang: safety.adminSafetyDocVersionSetDefaultLang,
  adminSafetyDocVersionDeleteLangFile: safety.adminSafetyDocVersionDeleteLangFile,
  adminSafetyDocVersionSetTitleByLang: safety.adminSafetyDocVersionSetTitleByLang,
  adminSafetyLangOptionsGet: safety.adminSafetyLangOptionsGet,
  adminSafetyDocsPublishSet: safety.adminSafetyDocsPublishSet,

  // ===== Entry guide =====
  entryGuideGet: entryGuide.entryGuideGet,
  adminEntryGuideGet: entryGuide.adminEntryGuideGet,
  adminEntryGuideSave: entryGuide.adminEntryGuideSave,

  // Events (user)
  eventCreate: eventsUser.eventCreate,
  eventsList: eventsUser.eventsList,
  eventGet: eventsUser.eventGet,
  eventCancel: eventsUser.eventCancel,
  eventResubmit: eventsUser.eventResubmit,

  // Exit flow
  exitFormSubmit: exit.exitFormSubmit,
  exitFormGet: exit.exitFormGet,
  eventExitSubmit: exit.eventExitSubmit,
  eventExitResubmit: exit.eventExitResubmit,
  eventExitCancel: exit.eventExitCancel,

  // Admin events
  adminEventsList: adminEvents.adminEventsList,
  adminEventGetDetail: adminEvents.adminEventGetDetail,
  adminEventReview: adminEvents.adminEventReview,

  // Admin users (legacy)
  adminListUsers: adminUsers.adminListUsers,
  adminCreateUser: adminUsers.adminCreateUser,
  adminDeleteUser: adminUsers.adminDeleteUser,
  adminSetStatus: adminUsers.adminSetStatus,
  adminUpdateScopes: adminUsers.adminUpdateScopes,

  // Admin invites
  adminInviteCreate: adminInvites.adminInviteCreate,
  adminInviteList: adminInvites.adminInviteList,
  adminInviteRevoke: adminInvites.adminInviteRevoke,
  inviteGetByCode: adminInvites.inviteGetByCode,
  inviteRedeemCode: adminInvites.inviteRedeemCode,

  // Admin manage
  adminManageList: adminManage.adminManageList,
  adminManageUpdate: adminManage.adminManageUpdate,
  adminManageDelete: adminManage.adminManageDelete,
  adminSearchWechatId: adminManage.adminSearchWechatId,

  // Waybill
  waybillGenerate: waybill.waybillGenerate,

  // Visitor analytics
  adminVisitorAnalyticsOverview: adminVisitorAnalytics.adminVisitorAnalyticsOverview,
  adminVisitorAnalyticsGetProfile: adminVisitorAnalytics.adminVisitorAnalyticsGetProfile,
  adminVisitorAnalyticsSetListStatus: adminVisitorAnalytics.adminVisitorAnalyticsSetListStatus,

  // Audit analytics
  adminAuditAnalyticsOverview: adminAuditAnalytics.adminAuditAnalyticsOverview,
  adminAuditAnalyticsGetDetail: adminAuditAnalytics.adminAuditAnalyticsGetDetail
};

module.exports = {
  ROUTES
};