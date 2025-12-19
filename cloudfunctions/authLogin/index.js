// /cloudfunctions/authLogin/index.js
const cloud = require("wx-server-sdk");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  // Query admin_users for RBAC
  const res = await db
    .collection("admin_users")
    .where({ openid, status: "active" })
    .limit(1)
    .get();

  if (res.data && res.data.length > 0) {
    const admin = res.data[0];
    return {
      openid,
      isAdmin: true,
      role: admin.role,
      scopes: admin.scopes || []
    };
  }

  return {
    openid,
    isAdmin: false,
    role: "USER",
    scopes: []
  };
};
