// miniprogram/cloud/index.js
import { ENV } from "../config/env";
import { fakeCallFunction } from "./fake/index";
import { realCallFunction } from "./real/index";

export async function callFunction({ name, data }) {
  if (ENV.USE_FAKE_CLOUD) return fakeCallFunction({ name, data });
  return realCallFunction({ name, data });
}
