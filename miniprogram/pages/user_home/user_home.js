// miniprogram/pages/user_home/user_home.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getLang } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const {
  fmtTime,
  isAdminFromAuth,
  statusMeta
} = require("../../utils/page-common");
const {
  getTempUrlByFileId,
  downloadToTempFile,
  openDocumentFile
} = require("../../utils/draft-upload");

const ROLE_LIST = ["logistics", "supplier", "visitor"];
const PORTAL_PAGE_SIZE_PER_ROLE = 30;

function clearDraftByRole(role) {
  wx.removeStorageSync(`OB_BASIC_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_DONE_V1_${role}`);
  wx.removeStorageSync(`OB_BASIC_RECORD_ID_V1_${role}`);
  wx.removeStorageSync(`OB_SAFETY_RECORD_ID_V1_${role}`);
  wx.removeStorageSync(`BF_DRAFT_V1_${role}`);
  wx.removeStorageSync(`SA_DRAFT_V1_${role}`);
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function todayDateKey() {
  const d = new Date();

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function dateKeyFromTs(ts) {
  const n = Number(ts);

  if (!n) return "";

  const d = new Date(n);

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function safeStr(v) {
  return String(v == null ? "" : v).trim();
}

function pickPlannedEntryDate(ev) {
  return safeStr(
    ev.plannedEntryDate ||
    ev.planned_entry_date ||
    ev.entryDate ||
    ev.entry_date ||
    ""
  );
}

function eventDateKey(ev) {
  return pickPlannedEntryDate(ev) || dateKeyFromTs(ev.created_at || ev.updated_at);
}

function isEntryApprovedOverdue(ev, today) {
  const st = safeStr(ev.status || "");
  const d = eventDateKey(ev);

  return !!d && d < today && st === "entry_approved";
}

function shouldShowInPortal(ev, today) {
  const st = safeStr(ev.status || "entry_pending");
  const d = eventDateKey(ev);

  if (st === "cancelled") return false;
  if (st === "entry_rejected") return false;

  if (st === "entry_approved") return true;
  if (st === "exit_pending") return true;
  if (st === "exit_rejected") return true;

  return !!d && d >= today;
}

function comparePortalEvents(a, b) {
  const ad = eventDateKey(a);
  const bd = eventDateKey(b);

  const aPriority = portalPriority(a);
  const bPriority = portalPriority(b);

  if (aPriority !== bPriority) return aPriority - bPriority;

  if (ad !== bd) return ad > bd ? 1 : -1;

  const at = Number(a.created_at || 0);
  const bt = Number(b.created_at || 0);

  return bt - at;
}

function portalPriority(ev) {
  const st = safeStr(ev.status || "");

  if (st === "exit_pending" || st === "exit_rejected") return 0;
  if (st === "entry_approved") return 1;
  return 2;
}

function roleText(role, i18n) {
  if (role === "logistics") return i18n.roleLogistics || i18n.logistics || "Logistics";
  if (role === "supplier") return i18n.roleSupplier || i18n.supplier || "Supplier";
  if (role === "visitor") return i18n.roleVisitor || i18n.visitor || "Visitor";

  return i18n.roleUnknown || role || "";
}

function pickDisplayTitle(ev, i18n) {
  const title = safeStr(ev.eventTitle || ev.event_title || ev.title || "");

  if (title) return title;

  const role = safeStr(ev.role);

  if (role === "logistics") return i18n.defaultLogisticsTitle || "Logistics entry";
  if (role === "supplier") return i18n.defaultSupplierTitle || "Supplier entry";
  if (role === "visitor") return i18n.defaultVisitorTitle || "Visitor entry";

  return i18n.defaultEventTitle || "Entry application";
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("user_home"),
    common: buildI18n("common"),
    privacyI18n: buildI18n("privacy_consent"),
    emergencyPhone: "",

    canSwitchAdmin: false,
    appVersion: APP_VERSION,

    loadingEvents: false,
    refreshing: false,
    upcomingEvents: []
  },

  onShow() {
    this.refreshI18n();
    this.loadUpcomingEvents();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");

    if (topbar && topbar.onPageScroll) {
      topbar.onPageScroll(e.scrollTop);
    }
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.refreshI18n();
    this.loadUpcomingEvents();
  },

  onLogout() {
    ROLE_LIST.forEach(clearDraftByRole);
  },

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  refreshI18n() {
    const i18n = buildI18n("user_home");
    const auth = wx.getStorageSync("auth");

    this.setData({
      i18n,
      common: buildI18n("common"),
      privacyI18n: buildI18n("privacy_consent"),
      emergencyPhone: i18n.emergencyPhone || "",
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION
    });
  },

  async onPullRefresh() {
    this.setData({ refreshing: true });

    await this.loadUpcomingEvents();

    this.setData({ refreshing: false });
  },

  async loadUpcomingEvents() {
    if (this.data.loadingEvents) return;

    this.setData({ loadingEvents: true });

    try {
      const today = todayDateKey();
      const i18n = this.data.i18n || {};
      const results = await Promise.all(
        ROLE_LIST.map(async (role) => {
          try {
            const res = await callFunction({
              name: "eventsList",
              data: {
                role,
                limit: PORTAL_PAGE_SIZE_PER_ROLE,
                cursor: 0
              }
            });

            return ((res && res.events) || []).map((ev) => ({
              ...ev,
              role: ev.role || role
            }));
          } catch (_) {
            return [];
          }
        })
      );

      const list = results
        .reduce((acc, arr) => acc.concat(arr), [])
        .filter((ev) => ev && ev._id)
        .filter((ev) => shouldShowInPortal(ev, today))
        .sort(comparePortalEvents);

      const mapped = list.map((ev) => {
        const st = safeStr(ev.status || "entry_pending");
        const meta = statusMeta(st, i18n);
        const dateText = eventDateKey(ev) || "-";
        const hasWarning = isEntryApprovedOverdue(ev, today);

        return {
          ...ev,
          status: st,
          statusText: meta.text,
          statusClass: meta.class,
          roleText: roleText(ev.role, i18n),
          displayTitle: pickDisplayTitle(ev, i18n),
          plannedEntryDateText: dateText === today
            ? (i18n.todayLabel || "Today")
            : dateText,
          createdAtText: fmtTime(ev.created_at || ev.updated_at || Date.now()),
          hasWarning,
          warningText: hasWarning
            ? (i18n.entryApprovedOverdueHint || "")
            : "",
          summary: ev.summary || i18n.itemSummaryFallback || ""
        };
      });

      this.setData({
        upcomingEvents: mapped
      });
    } catch (e) {
      wx.showToast({
        title: (e && e.message) || this.data.i18n.loadFail || "Load failed",
        icon: "none"
      });
    } finally {
      this.setData({ loadingEvents: false });
    }
  },

  callEmergency() {
    const phone = this.data.emergencyPhone || "";

    if (!phone) return;

    wx.makePhoneCall({ phoneNumber: phone });
  },

  async openPolicyDoc(docKey) {
    try {
      const lang = getLang() || "eng";
      const r = await callFunction({
        name: "privacyConsentGetCurrent",
        data: { lang }
      });
      const docs = Array.isArray(r && r.docs) ? r.docs : [];
      const item = docs.find(
        (x) => safeStr(x && x.docKey) === safeStr(docKey)
      );

      if (!item) {
        wx.showToast({
          title: this.data.privacyI18n.noDocs || "No document",
          icon: "none"
        });
        return;
      }

      const tempUrl = safeStr(item && item.tempUrl);
      const fileId = safeStr(item && item.fileId);
      const localPath = safeStr(item && item.localPath);

      if (tempUrl) {
        const tempPath = await downloadToTempFile(tempUrl);

        await openDocumentFile(tempPath, "pdf");
        return;
      }

      if (fileId) {
        const url = await getTempUrlByFileId(fileId);
        const tempPath = await downloadToTempFile(url);

        await openDocumentFile(tempPath, "pdf");
        return;
      }

      if (localPath) {
        await openDocumentFile(localPath, "pdf");
        return;
      }

      wx.showToast({
        title: this.data.privacyI18n.noAttachment || "No attachment",
        icon: "none"
      });
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.privacyI18n.openFail || "Open failed",
        icon: "none"
      });
    }
  },

  openTermsDoc() {
    this.openPolicyDoc("terms");
  },

  openPrivacyDoc() {
    this.openPolicyDoc("privacy");
  },

  startEntryApplication() {
    ROLE_LIST.forEach(clearDraftByRole);

    wx.navigateTo({
      url: "/pages/onboarding/onboarding?new=1"
    });
  },

  goHistory() {
    wx.navigateTo({
      url: "/pages/events/events"
    });
  },

  openEvent(e) {
    const id = e.currentTarget.dataset.id;
    const role = e.currentTarget.dataset.role || "logistics";
    const status = e.currentTarget.dataset.status;

    if (status === "entry_pending" || status === "entry_rejected" || status === "submitted") {
      wx.navigateTo({ url: `/pages/onboarding/onboarding?role=${role}&eventId=${id}` });
      return;
    }

    if (status === "entry_approved") {
      wx.navigateTo({ url: `/pages/entry_info/entry_info?role=${role}&eventId=${id}` });
      return;
    }

    if (status === "exit_approved") {
      wx.navigateTo({ url: `/pages/exit_info/exit_info?role=${role}&eventId=${id}` });
      return;
    }

    if (status === "exit_pending" || status === "exit_rejected") {
      wx.navigateTo({ url: `/pages/offboarding/offboarding?role=${role}&eventId=${id}` });
      return;
    }

    wx.showToast({
      title: this.data.i18n.todoOpenDetail || "This status is not available yet",
      icon: "none"
    });
  }
});