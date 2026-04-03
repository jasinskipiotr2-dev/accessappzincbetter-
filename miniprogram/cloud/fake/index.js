// miniprogram/cloud/fake/index.js
const { dbGet, dbSet } = require("./db");
const { ensureBootstrap, getOpenid, cloud } = require("./bootstrap");
const { ROUTES } = require("./routes");

async function fakeCallFunction({ name, data, event, context } = {}) {
  ensureBootstrap();

  const action = String(name || "").trim();
  const payload = data || {};

  const handler = ROUTES[action];
  if (!handler) throw new Error(`Unknown function: ${action}`);

  const db = dbGet();
  const requesterOpenid = getOpenid();

  const ctx = {
    name: action,
    data: payload,
    db,
    requesterOpenid,
    setDb: (nextDb) => dbSet(nextDb),
    event: event || null,
    context: context || null,
    cloud
  };

  try {
    return await handler(ctx);
  } catch (e) {
    const msg = String((e && (e.message || e.errMsg)) || "Unknown error");
    throw new Error(msg);
  }
}

module.exports = {
  fakeCallFunction
};