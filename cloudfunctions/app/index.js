// cloudfunctions/app/index.js
const cloud = require("wx-server-sdk");
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  const action = String(event?.name || "").trim();
  const data = event?.data || {};

  switch (action) {
    case "authLogin": {
      try {
        const res = await db
          .collection("admin_users")
          .where({ openid, status: "active" })
          .limit(1)
          .get();
    
        if (res.data && res.data.length > 0) {
          const admin = res.data[0];
          return { openid, isAdmin: true, role: admin.role, scopes: admin.scopes || [] };
        }
    
        return { openid, isAdmin: false, role: "USER", scopes: [] };
      } catch (e) {
        const msg = String(e && (e.errMsg || e.message) || "");
        console.error("[authLogin] DB error:", e);
    
        // 只針對「集合不存在」做降級，避免初始化期整個掛掉
        if (msg.includes("DATABASE_COLLECTION_NOT_EXIST") || msg.includes("collection not exists")) {
          return { openid, isAdmin: false, role: "USER", scopes: [] };
        }
    
        // 其他 DB 錯誤（權限、配額、網路、程式寫錯）不應該被吃掉
        throw e;
      }
    }    

    default:
      throw new Error(`Unknown action: ${action}`);
  }
};
