// miniprogram/cloud/index.js
import { ENV } from "../config/env";
import { fakeCallFunction } from "./fake/functions";
import { realCallFunction } from "./real/functions";

export async function callFunction({ name, data }) {
  if (ENV.USE_FAKE_CLOUD) return fakeCallFunction({ name, data });
  return realCallFunction({ name, data });
}
