// /pages/login/login.js
Page({
  data: {},

  async handleLogin() {
    wx.showLoading({ title: "Logging in..." })

    try {
      // 呼叫雲函數取得 openid
      const res = await wx.cloud.callFunction({
        name: "login"
      })

      const openid = res.result.openid
      console.log("OPENID:", openid)

      // 儲存到 globalData
      const app = getApp()
      app.globalData.openid = openid

      wx.hideLoading()

      // 跳轉到身分選擇頁
      wx.navigateTo({
        url: "/pages/role/role"
      })

    } catch (err) {
      wx.hideLoading()
      console.error("Login error:", err)
    }
  }
})
