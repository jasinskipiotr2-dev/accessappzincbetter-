// cloudfunctions/app/bootstrap.js
import cloud from "wx-server-sdk";

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

export const db = cloud.database();

export function getOpenid() {
  const wxContext = cloud.getWXContext();
  return wxContext && wxContext.OPENID ? wxContext.OPENID : "";
}

export { cloud };