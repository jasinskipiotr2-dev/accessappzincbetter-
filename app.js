// app.js
App({
  onLaunch() {
    this.globalData = {
      openid: wx.getStorageSync('openid') || null
    }
  }
})
