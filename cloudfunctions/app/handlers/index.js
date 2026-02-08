// cloudfunctions/app/handlers/index.js
const auth = require("./auth");
const basic = require("./basic");
const safety = require("./safety");
const eventsUser = require("./events_user");
const exit = require("./exit");
const adminEvents = require("./admin_events");
const adminUsers = require("./admin_users");
const adminInvites = require("./admin_invites");
const adminManage = require("./admin_manage");
const waybill = require("./waybill");

// action -> handler
module.exports = {
  // Auth
  authLogin: auth.authLogin,

  // Basic form
  basicSubmit: basic.basicSubmit,
  basicGet: basic.basicGet,

  // Safety
  safetyGetContent: safety.safetyGetContent,
  safetySubmit: safety.safetySubmit,
  safetyGet: safety.safetyGet,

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

  // Admin manage (new align fake)
  adminManageList: adminManage.adminManageList,
  adminManageUpdate: adminManage.adminManageUpdate,
  adminManageDelete: adminManage.adminManageDelete,
  adminSearchWechatId: adminManage.adminSearchWechatId,

  // Waybill
  waybillGenerate: waybill.waybillGenerate
};
