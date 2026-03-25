// cloudfunctions/app/bootstrap.js
import cloud from "wx-server-sdk";

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();

function now() {
  return Date.now();
}

function getOpenid() {
  const wxContext = cloud.getWXContext();
  return wxContext && wxContext.OPENID ? wxContext.OPENID : "";
}

export {
  cloud,
  db,
  now,
  getOpenid
};