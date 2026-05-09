// cloudfunctions/app/bootstrap.js
const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

// Keep the real/fake bootstrap interface aligned.
function ensureBootstrap() {
  return true;
}

// OpenID is provided by the WeChat cloud runtime context.
function getOpenid() {
  const wxContext = cloud.getWXContext();

  return wxContext && wxContext.OPENID ? wxContext.OPENID : "";
}

module.exports = {
  cloud,
  ensureBootstrap,
  getOpenid
};