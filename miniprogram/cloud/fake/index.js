// miniprogram/cloud/fake/index.js
import { dbGet, dbSet } from "./db";
import { ensureBootstrap, getOpenid, cloud } from "./bootstrap";
import { ROUTES } from "./routes";

export async function fakeCallFunction({ name, data, event, context } = {}) {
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