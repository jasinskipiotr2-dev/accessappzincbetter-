// miniprogram/cloud/index.js
const { ENV } = require("../config/env");
const { fakeCallFunction } = require("./fake/index");
const { realCallFunction } = require("./real/index");

async function callFunction({ name, data }) {
  if (ENV.USE_FAKE_CLOUD) {
    return fakeCallFunction({
      name,
      data
    });
  }

  return realCallFunction({
    name,
    data
  });
}

module.exports = {
  callFunction
};