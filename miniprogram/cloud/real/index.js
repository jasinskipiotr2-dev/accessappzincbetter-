// miniprogram/cloud/real/index.js
async function realCallFunction({ name, data }) {
  if (!wx.cloud || !wx.cloud.callFunction) {
    throw new Error(
      "wx.cloud is not initialized. " +
      "Please enable WeChat Cloud and call wx.cloud.init() in miniprogram/app.js " +
      "when ENV.USE_FAKE_CLOUD is false."
    );
  }

  return new Promise((resolve, reject) => {
    wx.cloud.callFunction({
      // ✅ 固定呼叫 router 雲函數
      name: "app",
      // ✅ action name 放到 payload 裡
      data: { name, data },
      timeout: 30,

      success: (res) => resolve(res.result),
      fail: (err) => {
        const msg = (err && (err.errMsg || err.message)) || "callFunction failed";
        reject(new Error(msg));
      },
    });
  });
}

module.exports = {
  realCallFunction
};