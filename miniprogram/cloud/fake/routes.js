// miniprogram/cloud/fake/routes.js
import * as Auth from "./handlers/auth";
import * as AdminUsers from "./handlers/admin_users";
import * as AdminEvents from "./handlers/admin_events";
import * as AdminManage from "./handlers/admin_manage";
import * as AdminInvites from "./handlers/admin_invites";
import * as Basic from "./handlers/basic";
import * as Safety from "./handlers/safety";
import * as EventsUser from "./handlers/events_user";
import * as Exit from "./handlers/exit";
import * as Waybill from "./handlers/waybill";

export const ROUTES = {
  authLogin: Auth.authLogin,
  devListLoginOpenids: Auth.devListLoginOpenids,
  devGenerateUserOpenid: Auth.devGenerateUserOpenid,
  devDeleteUserOpenid: Auth.devDeleteUserOpenid,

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
  inviteGetByCode: AdminInvites.inviteGetByCode,
  inviteRedeemCode: AdminInvites.inviteRedeemCode,

  basicSubmit: Basic.basicSubmit,
  basicGet: Basic.basicGet,

  safetyGetContent: Safety.safetyGetContent,
  safetySubmit: Safety.safetySubmit,
  safetyGet: Safety.safetyGet,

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

  waybillGenerate: Waybill.waybillGenerate
};
