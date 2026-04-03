// cloudfunctions/app/bootstrap.js
const cloud = require("wx-server-sdk");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

// REAL: cloud runtime is already initialized at module load.
// Keep this function for interface alignment with FAKE.
function ensureBootstrap() {
  return true;
}

// REAL: current openid comes from WX runtime context.
function getOpenid() {
  const wxContext = cloud.getWXContext();
  return wxContext && wxContext.OPENID ? wxContext.OPENID : "";
}

module.exports = {
  cloud,
  ensureBootstrap,
  getOpenid
};