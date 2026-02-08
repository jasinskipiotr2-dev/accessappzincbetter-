// cloudfunctions/app/index.js
const { cloud, getOpenid } = require("./bootstrap");
const ROUTES = require("./routes");

exports.main = async (event, context) => {
  const openid = getOpenid();

  const action = String(event && event.name ? event.name : "").trim();
  const data = event && event.data ? event.data : {};

  try {
    const fn = ROUTES[action];
    if (!fn) throw new Error(`Unknown action: ${action}`);

    // Consistent signature for all handlers
    return await fn({ openid, data, event, context, cloud });
  } catch (e) {
    const msg = String((e && (e.errMsg || e.message)) || "Unknown error");
    console.error(`[app] action=${action} openid=${openid} error=`, e);
    throw new Error(msg);
  }
};
