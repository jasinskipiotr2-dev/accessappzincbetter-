// cloudfunctions/app/bootstrap.js
import cloud from "wx-server-sdk";

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

// REAL: cloud runtime is already initialized at module load.
// Keep this function for interface alignment with FAKE.
export function ensureBootstrap() {
  return true;
}

// REAL: current openid comes from WX runtime context.
export function getOpenid() {
  const wxContext = cloud.getWXContext();
  return wxContext && wxContext.OPENID ? wxContext.OPENID : "";
}

export { cloud };