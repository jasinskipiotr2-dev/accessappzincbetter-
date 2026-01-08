// pages/admin_event_detail/admin_event_detail.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { getSchema } = require("../basic_form/schema");

// ✅ dirty flag keys: admin_event_detail -> admin_event_center
const AEC_DIRTY_KEY = "__AEC_DIRTY_V1__";
const AEC_DIRTY_PAYLOAD_KEY = "__AEC_DIRTY_PAYLOAD_V1__";

function pad2(n) { return String(n).padStart(2, "0"); }
function fmtTime(ts) {
  const d = new Date(Number(ts) || Date.now());
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function statusMeta(status, evI18n) {
  const i18n = evI18n || {};
  const map = {
    entry_pending:  { text: i18n.statusEntryPending  || "Entry pending", class: "pending" },
    entry_approved: { text: i18n.statusEntryApproved || "Entry approved", class: "ok" },
    exit_pending:   { text: i18n.statusExitPending   || "Exit pending", class: "pending" },
    exit_approved:  { text: i18n.statusExitApproved  || "Exit approved", class: "ok" },
    entry_rejected: { text: i18n.statusEntryRejected || "Entry rejected", class: "reject" },
    exit_rejected:  { text: i18n.statusExitRejected  || "Exit rejected", class: "reject" },
    cancelled:      { text: i18n.statusCancelled     || "Cancelled", class: "cancel" },
    submitted:      { text: i18n.statusEntryPending  || "Entry pending", class: "pending" }
  };
  return map[status] || { text: i18n.statusUnknown || "Unknown", class: "pending" };
}

function roleToText(role, i18n) {
  const t = i18n || {};
  if (role === "logistics") return t.roleLogistics || "Logistics";
  if (role === "supplier")  return t.roleSupplier  || "Supplier";
  if (role === "visitor")   return t.roleVisitor   || "Visitor";
  return t.roleUnknown || "Unknown";
}

function labelFromSchemaField(f, langCode) {
  const lb = f && f.label;
  if (!lb) return f && f.key ? f.key : "";
  if (typeof lb === "string") return lb;

  // 若 schema 用 {eng:'', chs:'', ...} 這種
  if (lb && typeof lb === "object") {
    return lb[langCode] || lb.eng || lb.chs || lb.cht || lb.deu || f.key || "";
  }
  return f.key || "";
}

function normalizeValue(v) {
  if (v === null || v === undefined) return "-";
  const s = String(v);
  return s.trim() === "" ? "-" : s;
}

// 用 status 判斷審核模式：exit_pending -> 出廠審核；其他 pending/submitted -> 入廠審核
function reviewModeFromStatus(st) {
  const s = String(st || "");
  if (s === "exit_pending") return "exit";
  // submitted 視同 entry_pending
  return "entry";
}

function isReviewableStatus(st) {
  const s = String(st || "");
  return (s === "entry_pending" || s === "exit_pending" || s === "submitted");
}

Page({
  data: {
    i18n: buildI18n("adminEventDetail"),
    common: buildI18n("common"),
    evI18n: buildI18n("events"),
    aecI18n: buildI18n("adminEventCenter"),

    loading: false,
    id: "",

    event: null,
    basicForm: null,
    safetyAgreement: null,

    basicItems: [],
    basicAttachments: [],

    adminMeta: {
      reviewedBy: "-",
      reviewNote: "-",
      violationCount: 0,
      hasRecord: false
    },

    history: {
      totalByUser: 0,
      totalByPlate: 0,
      rejectedCount: 0,
      auditTrail: []
    },

    // UI
    basicOpen: true,
    safetyOpen: true,
    adminOpen: false,
    historyOpen: false,

    // Review actions
    canReview: false,
    approveBtnText: "",
    rejectBtnText: ""
  },

  onLoad(options) {
    const id = String(options.id || options.eventId || "").trim();
    this.setData({ id });
  },

  onShow() {
    this.setData({
      i18n: buildI18n("adminEventDetail"),
      common: buildI18n("common"),
      evI18n: buildI18n("events"),
      aecI18n: buildI18n("adminEventCenter")
    });

    if (this.data.id) this.loadDetail();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({
      i18n: buildI18n("adminEventDetail"),
      common: buildI18n("common"),
      evI18n: buildI18n("events"),
      aecI18n: buildI18n("adminEventCenter")
    });
    if (this.data.id) this.loadDetail();
  },

  onLogout() {
    // top-bar handles logout + redirect
  },

  toggleSec(e) {
    const k = e.currentTarget.dataset.k;
    if (!k) return;
    this.setData({ [k]: !this.data[k] });
  },

  async loadDetail() {
    this.setData({ loading: true });

    try {
      const res = await callFunction({
        name: "adminEventGetDetail",
        data: { id: this.data.id }
      });

      const ev = res && res.event;
      if (!ev) {
        this.setData({
          event: null,
          basicForm: null,
          safetyAgreement: null,
          canReview: false,
          approveBtnText: "",
          rejectBtnText: ""
        });
        return;
      }

      const basicForm = res.basicForm || null;
      const safetyAgreement = res.safetyAgreement || null;

      const st = String(ev.status || "entry_pending");
      const meta = statusMeta(st, this.data.evI18n);

      const personName = String(ev.personName || "").trim() || (this.data.i18n.unknownName || "Unknown");
      const plateNumber = String(ev.plateNumber || "").trim() || (this.data.i18n.unknownPlate || "No plate");

      const eventUI = {
        ...ev,
        status: st,
        statusText: meta.text,
        statusClass: meta.class,
        roleText: roleToText(String(ev.role || ""), this.data.aecI18n),
        personName,
        plateNumber,
        createdAtText: fmtTime(ev.created_at || ev.createdAt || Date.now()),
        updatedAtText: fmtTime(ev.updated_at || ev.updatedAt || ev.created_at || Date.now())
      };

      const { basicItems, basicAttachments } = this.buildBasicItems(ev.role, basicForm);

      const adminMeta = {
        reviewedBy: normalizeValue(res.adminMeta && res.adminMeta.reviewedBy),
        reviewNote: normalizeValue(res.adminMeta && res.adminMeta.reviewNote),
        violationCount: Number((res.adminMeta && res.adminMeta.violationCount) || 0),
        hasRecord: !!(res.adminMeta && res.adminMeta.hasRecord)
      };

      const history = this.buildHistory(res.history || {}, this.data.i18n);

      // ---- Review button state ----
      const mode = reviewModeFromStatus(st);
      const canReview = isReviewableStatus(st);

      // 使用 i18n（沒有就 fallback）
      const approveBtnText = mode === "exit"
        ? (this.data.i18n.approveExit || "Approve exit")
        : (this.data.i18n.approveEntry || "Approve entry");

      const rejectBtnText = mode === "exit"
        ? (this.data.i18n.rejectExit || "Reject exit")
        : (this.data.i18n.rejectEntry || "Reject entry");

      this.setData({
        event: eventUI,
        basicForm,
        safetyAgreement,
        basicItems,
        basicAttachments,
        adminMeta,
        history,

        canReview,
        approveBtnText,
        rejectBtnText
      });
    } catch (e) {
      wx.showToast({ title: (e && e.message) || "Load failed", icon: "none" });
      this.setData({
        event: null,
        basicForm: null,
        safetyAgreement: null,
        canReview: false,
        approveBtnText: "",
        rejectBtnText: ""
      });
    } finally {
      this.setData({ loading: false });
    }
  },

  // -------------------------
  // Review actions
  // -------------------------
  async onApprove() {
    await this.submitReview("approve");
  },

  async onReject() {
    await this.submitReview("reject");
  },

  async submitReview(action) {
    const ev = this.data.event;
    if (!ev || !this.data.canReview) {
      wx.showToast({
        title: this.data.i18n.noReviewAction || "This event is not reviewable",
        icon: "none"
      });
      return;
    }

    const st = String(ev.status || "entry_pending");
    const mode = reviewModeFromStatus(st);

    const title = action === "approve"
      ? (mode === "exit" ? this.data.i18n.confirmApproveExitTitle : this.data.i18n.confirmApproveEntryTitle)
      : (mode === "exit" ? this.data.i18n.confirmRejectExitTitle : this.data.i18n.confirmRejectEntryTitle);

    const content = action === "approve"
      ? (mode === "exit" ? this.data.i18n.confirmApproveExitBody : this.data.i18n.confirmApproveEntryBody)
      : (mode === "exit" ? this.data.i18n.confirmRejectExitBody : this.data.i18n.confirmRejectEntryBody);

    const confirmText = this.data.i18n.confirm || "Confirm";
    const cancelText = this.data.i18n.back || "Back";

    const ok = await new Promise((resolve) => {
      wx.showModal({
        title: title || "",
        content: content || "",
        confirmText,
        cancelText,
        success: (r) => resolve(!!r.confirm),
        fail: () => resolve(false)
      });
    });

    if (!ok) return;

    wx.showLoading({ title: this.data.i18n.processing || "Processing..." });

    try {
      await callFunction({
        name: "adminEventReview",
        data: { id: this.data.id, action }
      });

      wx.hideLoading();
      wx.showToast({ title: this.data.i18n.toastSuccess || "Done", icon: "success" });

      // ✅ 告訴 admin_event_center：列表需要刷新（回去就會自動 loadMore）
      try {
        // 用「送出前的 status」判斷模式，最穩
        const beforeStatus = String(st || "");
        const beforeMode = reviewModeFromStatus(beforeStatus); // "entry" | "exit"
        const nextStatus =
          action === "approve"
            ? (beforeMode === "exit" ? "exit_approved" : "entry_approved")
            : (beforeMode === "exit" ? "exit_rejected" : "entry_rejected");

        wx.setStorageSync(AEC_DIRTY_KEY, Date.now());
        wx.setStorageSync(AEC_DIRTY_PAYLOAD_KEY, JSON.stringify({
          id: this.data.id,
          nextStatus
        }));
      } catch (e) {
        // ignore
      }

      // 回上一頁：admin_event_center
      setTimeout(() => {
        const pages = getCurrentPages();
        if (pages && pages.length > 1) {
          wx.navigateBack({ delta: 1 });
        } else {
          wx.redirectTo({ url: "/pages/admin_event_center/admin_event_center" });
        }
      }, 300);
    } catch (e) {
      wx.hideLoading();
      wx.showToast({
        title: (e && e.message) || (this.data.i18n.toastFail || "Operation failed"),
        icon: "none"
      });
    }
  },

  // -------------------------
  // Builders
  // -------------------------
  buildBasicItems(role, basicForm) {
    const items = [];
    const attachments = [];

    if (!basicForm || !basicForm.form) return { basicItems: items, basicAttachments: attachments };

    const form = basicForm.form || {};
    const schema = getSchema(role) || {};
    const langCode = (wx.getStorageSync("lang") || "eng");

    // 依 schema 順序輸出，專業且可控
    (schema.fields || []).forEach((f) => {
      const key = f.key;
      if (!key) return;

      const label = labelFromSchemaField(f, langCode) || key;
      const val = form[key];

      items.push({
        key,
        label,
        value: normalizeValue(val)
      });
    });

    // 附件：目前你 schema 只有 logistics 有 waybill
    const waybill = form.waybill;
    if (Array.isArray(waybill) && waybill.length > 0) {
      waybill.forEach((x) => {
        if (!x) return;
        attachments.push({
          name: x.name || "file",
          type: x.type || "file",
          url: x.url || ""
        });
      });
    }

    return { basicItems: items, basicAttachments: attachments };
  },

  buildHistory(history, i18n) {
    const h = history || {};
    const audit = Array.isArray(h.auditTrail) ? h.auditTrail : [];

    return {
      totalByUser: Number(h.totalByUser || 0),
      totalByPlate: Number(h.totalByPlate || 0),
      rejectedCount: Number(h.rejectedCount || 0),
      auditTrail: audit.map((x) => ({
        ts: x.ts || Date.now(),
        tsText: fmtTime(x.ts || Date.now()),
        msg: x.msg || (i18n.auditItemFallback || "Status updated")
      }))
    };
  }
});
