// miniprogram/pages/webview/webview.js
Page({
  data: {
    url: ""
  },

  onLoad(options) {
    const url = decodeURIComponent(String(options.url || "").trim());
    this.setData({ url });
  }
});