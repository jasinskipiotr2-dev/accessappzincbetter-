// components/app-about-modal/app-about-modal.js
const { callFunction } = require("../../cloud/index");
const { buildI18n } = require("../../i18n/index");

Component({
  properties: {
    appVersion: { type: String, value: "v1.0.0" },
    brandName: { type: String, value: "ZincBetter" },
    logoSrc: { type: String, value: "/images/app_logo.png" }
  },

  data: {
    visible: false,
    mode: "info",
    tapCount: 0,
    inviteCode: "",
    inviteChecking: false,
    i18n: buildI18n("user_home")
  },

  methods: {
    show() {
      this.setData({
        visible: true,
        mode: "info",
        tapCount: 0,
        inviteCode: "",
        inviteChecking: false,
        i18n: buildI18n("user_home")
      });
    },

    close() {
      if (this.data.inviteChecking) return;

      this.setData({
        visible: false,
        mode: "info",
        tapCount: 0,
        inviteCode: "",
        inviteChecking: false
      });
    },

    backToAbout() {
      if (this.data.inviteChecking) return;

      this.setData({
        mode: "info",
        tapCount: 0,
        inviteCode: ""
      });
    },

    onVersionTap() {
      if (this.data.inviteChecking) return;

      const next = Number(this.data.tapCount || 0) + 1;

      if (next >= 5) {
        this.setData({
          mode: "invite",
          tapCount: 0,
          inviteCode: ""
        });
        return;
      }

      this.setData({ tapCount: next });
    },

    onInviteCodeInput(e) {
      this.setData({
        inviteCode: String((e && e.detail && e.detail.value) || "").trim().toUpperCase()
      });
    },

    async verifyInviteCode() {
      if (this.data.inviteChecking) return;

      const i18n = this.data.i18n || {};
      const invite_code = String(this.data.inviteCode || "").trim().toUpperCase();

      if (!invite_code) {
        wx.showToast({
          title: i18n.toastMissingInviteCode || "Please enter invite code",
          icon: "none"
        });
        return;
      }

      this.setData({ inviteChecking: true });

      try {
        const check = await callFunction({
          name: "inviteGetByCode",
          data: { invite_code }
        });

        if (!check || !check.found) {
          throw new Error(i18n.toastInviteInvalid || "Invalid or expired invite code");
        }

        this.setData({
          visible: false,
          mode: "info",
          tapCount: 0,
          inviteCode: "",
          inviteChecking: false
        });

        wx.navigateTo({
          url: `/pages/admin_invite_accept/admin_invite_accept?ic=${encodeURIComponent(invite_code)}`
        });
      } catch (e) {
        wx.showToast({
          title: (e && e.message) || i18n.toastInviteVerifyFailed || "Failed to verify invite",
          icon: "none"
        });

        this.setData({ inviteChecking: false });
      }
    },

    noop() {}
  }
});