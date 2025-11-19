// pages/role/role.js
Page({
  goLogistics() {
    wx.navigateTo({
      url: "/pages/logistics/form"
    })
  },

  goSupplier() {
    wx.navigateTo({
      url: "/pages/supplier/form"
    })
  },

  goVisitor() {
    wx.navigateTo({
      url: "/pages/visitor/form"
    })
  }
})
