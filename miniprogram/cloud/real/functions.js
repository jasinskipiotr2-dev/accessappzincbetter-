// miniprogram/cloud/real/functions.js
export async function realCallFunction({ name, data }) {
  if (!wx.cloud || !wx.cloud.callFunction) {
    throw new Error("wx.cloud is not initialized. Please enable WeChat Cloud and call wx.cloud.init() in app.js when USE_FAKE_CLOUD is false.");
  }

  return new Promise((resolve, reject) => {
    wx.cloud.callFunction({
      name,
      data,
      success: res => resolve(res.result),
      fail: err => reject(err),
    });
  });
}
