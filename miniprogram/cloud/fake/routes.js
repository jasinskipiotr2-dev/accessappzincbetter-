// miniprogram/cloud/fake/routes.js
const Auth = require("./handlers/auth");
const AdminUsers = require("./handlers/admin_users");
const AdminEvents = require("./handlers/admin_events");
const AdminManage = require("./handlers/admin_manage");
const AdminInvites = require("./handlers/admin_invites");
const Basic = require("./handlers/basic");
const Safety = require("./handlers/safety");
const EntryGuide = require("./handlers/entry_guide");
const EventsUser = require("./handlers/events_user");
const Exit = require("./handlers/exit");
const Waybill = require("./handlers/waybill");
const AdminVisitorAnalytics = require("./handlers/admin_visitor_analytics");
const AdminAuditAnalytics = require("./handlers/admin_audit_analytics");
const PrivacyDocs = require("./handlers/privacy_docs");

const ROUTES = {
  authLogin: Auth.authLogin,
  devListLoginOpenids: Auth.devListLoginOpenids,
  devGenerateUserOpenid: Auth.devGenerateUserOpenid,
  devDeleteUserOpenid: Auth.devDeleteUserOpenid,

  // Privacy consent (user)
  privacyConsentStatusGet: PrivacyDocs.privacyConsentStatusGet,
  privacyConsentGetCurrent: PrivacyDocs.privacyConsentGetCurrent,
  privacyConsentSubmit: PrivacyDocs.privacyConsentSubmit,

  // Privacy docs (admin)
  adminPrivacyDocsGet: PrivacyDocs.adminPrivacyDocsGet,
  adminPrivacyDocVersionCreate: PrivacyDocs.adminPrivacyDocVersionCreate,
  adminPrivacyDocVersionUpdateContent: PrivacyDocs.adminPrivacyDocVersionUpdateContent,
  adminPrivacyDocVersionUpsertLangFile: PrivacyDocs.adminPrivacyDocVersionUpsertLangFile,
  adminPrivacyDocPublishSet: PrivacyDocs.adminPrivacyDocPublishSet,
  adminPrivacyDocVersionSetDefaultLang: PrivacyDocs.adminPrivacyDocVersionSetDefaultLang,
  adminPrivacyDocVersionDeleteLangFile: PrivacyDocs.adminPrivacyDocVersionDeleteLangFile,
  adminPrivacyDocVersionSetArchived: PrivacyDocs.adminPrivacyDocVersionSetArchived,
  adminPrivacyDocVersionDelete: PrivacyDocs.adminPrivacyDocVersionDelete,
  adminPrivacyDocVersionsReorder: PrivacyDocs.adminPrivacyDocVersionsReorder,

  adminListUsers: AdminUsers.adminListUsers,
  adminCreateUser: AdminUsers.adminCreateUser,
  adminDeleteUser: AdminUsers.adminDeleteUser,
  adminSetStatus: AdminUsers.adminSetStatus,
  adminUpdateScopes: AdminUsers.adminUpdateScopes,

  adminEventsList: AdminEvents.adminEventsList,
  adminEventGetDetail: AdminEvents.adminEventGetDetail,
  adminEventReview: AdminEvents.adminEventReview,

  adminManageList: AdminManage.adminManageList,
  adminManageUpdate: AdminManage.adminManageUpdate,
  adminManageDelete: AdminManage.adminManageDelete,
  adminSearchWechatId: AdminManage.adminSearchWechatId,

  adminInviteCreate: AdminInvites.adminInviteCreate,
  adminInviteList: AdminInvites.adminInviteList,
  adminInviteRevoke: AdminInvites.adminInviteRevoke,
  inviteGetByCode: AdminInvites.inviteGetByCode,
  inviteRedeemCode: AdminInvites.inviteRedeemCode,

  basicSubmit: Basic.basicSubmit,
  basicGet: Basic.basicGet,

  safetyGetContent: Safety.safetyGetContent,
  safetySubmit: Safety.safetySubmit,
  safetyGet: Safety.safetyGet,

  // ===== Safety admin: docs =====
  adminSafetyDocsList: Safety.adminSafetyDocsList,
  adminSafetyDocCreate: Safety.adminSafetyDocCreate,
  adminSafetyDocRenameTitle: Safety.adminSafetyDocRenameTitle,
  adminSafetyDocSetArchived: Safety.adminSafetyDocSetArchived,
  adminSafetyDocsReorder: Safety.adminSafetyDocsReorder,

  // ===== Safety admin: versions =====
  adminSafetyDocVersionCreate: Safety.adminSafetyDocVersionCreate,
  adminSafetyDocVersionSetArchived: Safety.adminSafetyDocVersionSetArchived,

  // rename version
  adminSafetyDocVersionRename: Safety.adminSafetyDocVersionRename,
  adminSafetyDocVersionRenameName: Safety.adminSafetyDocVersionRename,

  // per-lang files
  adminSafetyDocVersionUpsertLangFile: Safety.adminSafetyDocVersionUpsertLangFile,
  adminSafetyDocVersionSetDefaultLang: Safety.adminSafetyDocVersionSetDefaultLang,
  adminSafetyDocVersionDeleteLangFile: Safety.adminSafetyDocVersionDeleteLangFile,

  // ✅ NEW: per-lang titles
  adminSafetyDocVersionSetTitleByLang: Safety.adminSafetyDocVersionSetTitleByLang,

  // lang options
  adminSafetyLangOptionsGet: Safety.adminSafetyLangOptionsGet,

  // publish
  adminSafetyDocsPublishSet: Safety.adminSafetyDocsPublishSet,

  // ===== Entry guide =====
  entryGuideGet: EntryGuide.entryGuideGet,
  adminEntryGuideGet: EntryGuide.adminEntryGuideGet,
  adminEntryGuideSave: EntryGuide.adminEntryGuideSave,

  eventsList: EventsUser.eventsList,
  eventGet: EventsUser.eventGet,
  eventCreate: EventsUser.eventCreate,
  eventResubmit: EventsUser.eventResubmit,
  eventCancel: EventsUser.eventCancel,

  exitFormSubmit: Exit.exitFormSubmit,
  exitFormGet: Exit.exitFormGet,
  eventExitSubmit: Exit.eventExitSubmit,
  eventExitResubmit: Exit.eventExitResubmit,
  eventExitCancel: Exit.eventExitCancel,

  waybillGenerate: Waybill.waybillGenerate,

  // visitor analytics
  adminVisitorAnalyticsOverview: AdminVisitorAnalytics.adminVisitorAnalyticsOverview,
  adminVisitorAnalyticsGetProfile: AdminVisitorAnalytics.adminVisitorAnalyticsGetProfile,
  adminVisitorAnalyticsSetListStatus: AdminVisitorAnalytics.adminVisitorAnalyticsSetListStatus,

  // audit analytics
  adminAuditAnalyticsOverview: AdminAuditAnalytics.adminAuditAnalyticsOverview,
  adminAuditAnalyticsGetDetail: AdminAuditAnalytics.adminAuditAnalyticsGetDetail
};

module.exports = {
  ROUTES
};