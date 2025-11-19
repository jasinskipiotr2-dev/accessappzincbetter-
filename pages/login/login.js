// /pages/login/login.js
Page({
  handleLogin() {
    wx.showLoading({ title: "Simulating login..." })

    // 模擬一個假的 openid
    const fakeOpenId = "fake-openid-" + Date.now()

    // 存到全域變數
    const app = getApp()
    app.globalData.openid = fakeOpenId

    // 也可存到 localStorage 避免刷新消失
    wx.setStorageSync('openid', fakeOpenId)

    console.log("FAKE OPENID:", fakeOpenId)

    wx.hideLoading()

    wx.navigateTo({
      url: "/pages/role/role"
    })
  }
})
