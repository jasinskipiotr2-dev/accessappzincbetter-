// app.js
App({
  onLaunch() {
    if (!wx.cloud) {
      console.error("Please use WeChat base library 2.2.3 or above for cloud support.")
    } else {
      wx.cloud.init({
        env: 'your-cloud-env-id',   // ← 記得換成你的雲環境 ID
        traceUser: true
      })
    }

    this.globalData = {
      openid: null
    }
  }
})

