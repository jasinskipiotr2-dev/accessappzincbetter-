// miniprogram/pages/user_home/user_home.js
const { buildI18n } = require("../../i18n/index");

function clearDraftByRole(role) {
  // onboarding flags
  wx.removeStorageSync(`OB_BASIC_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_BASIC_RECORD_ID_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_RECORD_ID_V1_${role}`);

  // drafts
  wx.removeStorageSync(`BF_DRAFT_V1_${role}`);
  wx.removeStorageSync(`SA_DRAFT_V1_${role}`);
}

Page({
  data: {
    i18n: buildI18n("role"),
    common: buildI18n("common")
  },

  onShow() {
    this.setData({
      i18n: buildI18n("role"),
      common: buildI18n("common")
    });
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({
      i18n: buildI18n("role"),
      common: buildI18n("common")
    });
  },

  // top-bar logout 會清 auth + 清 drafts；這裡保留你原本的 hook
  onLogout() {
    ["logistics", "supplier", "visitor"].forEach(clearDraftByRole);
  },

  goLogistics() {
    wx.navigateTo({ url: "/pages/events/events?role=logistics" });
  },

  goSupplier() {
    wx.navigateTo({ url: "/pages/events/events?role=supplier" });
  },

  goVisitor() {
    wx.navigateTo({ url: "/pages/events/events?role=visitor" });
  }
});
