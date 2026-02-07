// miniprogram/cloud/fake/index.js
import { dbGet, dbSet } from "./db";
import { ensureBootstrap } from "./bootstrap";
import { getCurrentOpenid } from "./utils";

// handlers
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

/**
 * name -> handler
 * handler(ctx) => result
 */
const ROUTES = {
  // Auth
  authLogin: Auth.authLogin,
  devListLoginOpenids: Auth.devListLoginOpenids,
  devGenerateUserOpenid: Auth.devGenerateUserOpenid,
  devDeleteUserOpenid: Auth.devDeleteUserOpenid,

  // Admin users
  adminListUsers: AdminUsers.adminListUsers,
  adminCreateUser: AdminUsers.adminCreateUser,
  adminDeleteUser: AdminUsers.adminDeleteUser,
  adminSetStatus: AdminUsers.adminSetStatus,
  adminUpdateScopes: AdminUsers.adminUpdateScopes,

  // Admin events
  adminEventsList: AdminEvents.adminEventsList,
  adminEventGetDetail: AdminEvents.adminEventGetDetail,
  adminEventReview: AdminEvents.adminEventReview,

  // ✅ Admin manage
  adminManageList: AdminManage.adminManageList,
  adminManageUpdate: AdminManage.adminManageUpdate,
  adminManageDelete: AdminManage.adminManageDelete,
  adminSearchWechatId: AdminManage.adminSearchWechatId,

  // ✅ Invites
  adminInviteCreate: AdminInvites.adminInviteCreate,
  inviteGetByCode: AdminInvites.inviteGetByCode,
  inviteRedeemCode: AdminInvites.inviteRedeemCode,

  // Basic
  basicSubmit: Basic.basicSubmit,
  basicGet: Basic.basicGet,

  // Safety
  safetyGetContent: Safety.safetyGetContent,
  safetySubmit: Safety.safetySubmit,
  safetyGet: Safety.safetyGet,

  // Events (user)
  eventsList: EventsUser.eventsList,
  eventGet: EventsUser.eventGet,
  eventCreate: EventsUser.eventCreate,
  eventResubmit: EventsUser.eventResubmit,
  eventCancel: EventsUser.eventCancel,

  // Exit
  exitFormSubmit: Exit.exitFormSubmit,
  exitFormGet: Exit.exitFormGet,
  eventExitSubmit: Exit.eventExitSubmit,
  eventExitResubmit: Exit.eventExitResubmit,
  eventExitCancel: Exit.eventExitCancel,

  // Templates / Waybill
  waybillGenerate: Waybill.waybillGenerate
};

export async function fakeCallFunction({ name, data }) {
  ensureBootstrap();

  const handler = ROUTES[name];
  if (!handler) throw new Error(`Unknown function: ${name}`);

  // 每次都重新讀 db，避免 stale object
  const db = dbGet();
  const requesterOpenid = getCurrentOpenid();

  const ctx = {
    name,
    data,
    db,
    requesterOpenid,
    setDb: (nextDb) => dbSet(nextDb)
  };

  return handler(ctx);
}
