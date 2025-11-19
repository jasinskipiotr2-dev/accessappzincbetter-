// pages/logistics/form.js
Page({
  data: {
    openid: null
  },
  onLoad() {
    const app = getApp()
    this.setData({
      openid: app.globalData.openid
    })
  }
})
