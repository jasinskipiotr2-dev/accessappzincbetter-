// cloudfunctions/app/routes.js
import * as auth from "./handlers/auth";
import * as basic from "./handlers/basic";
import * as safety from "./handlers/safety";
import * as entryGuide from "./handlers/entry_guide";
import * as eventsUser from "./handlers/events_user";
import * as exit from "./handlers/exit";
import * as adminEvents from "./handlers/admin_events";
import * as adminUsers from "./handlers/admin_users";
import * as adminInvites from "./handlers/admin_invites";
import * as adminManage from "./handlers/admin_manage";
import * as waybill from "./handlers/waybill";
import * as adminVisitorAnalytics from "./handlers/admin_visitor_analytics";
import * as adminAuditAnalytics from "./handlers/admin_audit_analytics";

// action -> handler
export const ROUTES = {
  // Auth
  authLogin: auth.authLogin,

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