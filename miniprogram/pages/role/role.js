// miniprogram/pages/role/role.js
const { buildI18n } = require("../../i18n/index");

function clearClientRecordsByRole(role) {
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

  // ✅ 登出時清掉 onboarding/basic_form/safety_agreement 的 draft & submitted keys
  onLogout() {
    ["logistics", "supplier", "visitor"].forEach(clearClientRecordsByRole);
  },

  goLogistics() {
    wx.navigateTo({ url: "/pages/onboarding/onboarding?role=logistics" });
  },

  goSupplier() {
    wx.navigateTo({ url: "/pages/onboarding/onboarding?role=supplier" });
  },

  goVisitor() {
    wx.navigateTo({ url: "/pages/onboarding/onboarding?role=visitor" });
  }
});
