// cloudfunctions/app/index.js
import { ensureBootstrap, cloud, getOpenid } from "./bootstrap";
import { ROUTES } from "./routes";

export async function main(event, context) {
  ensureBootstrap();

  const action = String(event && event.name ? event.name : "").trim();
  const data = event && event.data ? event.data : {};
  const requesterOpenid = getOpenid();

  try {
    const handler = ROUTES[action];
    if (!handler) throw new Error(`Unknown action: ${action}`);

    const ctx = {
      name: action,
      data,
      requesterOpenid,
      // REAL: handlers write through db helpers / collection operations directly.
      // Keep setDb for interface alignment with FAKE.
      setDb: () => {},
      event,
      context,
      cloud
    };

    return await handler(ctx);
  } catch (e) {
    const msg = String((e && (e.errMsg || e.message)) || "Unknown error");
    console.error(`[app] action=${action} openid=${requesterOpenid} error=`, e);
    throw new Error(msg);
  }
}