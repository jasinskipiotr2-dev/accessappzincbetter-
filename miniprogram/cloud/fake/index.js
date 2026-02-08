// miniprogram/cloud/fake/index.js
import { dbGet, dbSet } from "./db";
import { ensureBootstrap } from "./bootstrap";
import { getCurrentOpenid } from "./utils";
import { ROUTES } from "./routes";

export async function fakeCallFunction({ name, data }) {
  ensureBootstrap();

  const handler = ROUTES[name];
  if (!handler) throw new Error(`Unknown function: ${name}`);

  const db = dbGet();
  const requesterOpenid = getCurrentOpenid();

  const ctx = {
    name,
    data,
    db,
    requesterOpenid,
    setDb: (nextDb) => dbSet(nextDb)
  };

  try {
    return await handler(ctx);
  } catch (e) {
    // ✅ 統一錯誤格式（方便你前端一致顯示）
    const msg = String((e && (e.message || e.errMsg)) || "Unknown error");
    throw new Error(msg);
  }
}
