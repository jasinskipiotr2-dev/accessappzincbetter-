// miniprogram/pages/exit_info/exit_info.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

function pad2(n) { return String(n).padStart(2, "0"); }
function fmtTime(ts) {
  if (!ts) return "-";
  const n = Number(ts);
  if (!n) return "-";
  const d = new Date(n);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function normalizeText(v) {
  const s = String(v == null ? "" : v);
  return s.trim() ? s : "-";
}

Page({
  data: {
    role: "logistics",
    eventId: "",
    i18n: buildI18n("exitInfo"),
    common: buildI18n("common"),

    loading: true,
    loadFail: false,

    // summary
    entryApprovedAtText: "-",
    exitApprovedAtText: "-",
    keyInfoText: "-",
    adminRecordText: "-",

    // logistics exit form
    exitFormLoaded: false,
    exitForm: { waybillNo: "", cargoOutInfo: "", attachments: [] },
    hasExitAttachments: false,

    // pdf
    pdfReady: false,
    pdfRef: "",

    // top-bar
    compact: false
  },

  onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();

    this.setData({
      role,
      eventId,
      i18n: buildI18n("exitInfo"),
      common: buildI18n("common"),
      compact: false
    });
  },

  async onShow() {
    this.setData({ i18n: buildI18n("exitInfo"), common: buildI18n("common") });
    await this.loadAll();
  },

  onPageScroll(e) {
    const st = Number((e && e.scrollTop) || 0);
    const nextCompact = st >= 40;

    if (nextCompact !== this.data.compact) {
      this.setData({ compact: nextCompact });
    }

    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(st);
  },

  onLangChange() {
    // ✅ refresh i18n only; label is purely driven by i18n.visitReasonLabel
    this.setData({ i18n: buildI18n("exitInfo"), common: buildI18n("common") });
  },

  onLogout() {},

  async loadAll() {
    this.setData({
      loading: true,
      loadFail: false,
      exitFormLoaded: false,
      hasExitAttachments: false,

      entryApprovedAtText: "-",
      exitApprovedAtText: "-",
      keyInfoText: "-",
      adminRecordText: "-",

      pdfReady: false,
      pdfRef: ""
    });

    try {
      const role = this.data.role;
      const eventId = this.data.eventId;

      // 1) get event
      const r = await callFunction({ name: "eventGet", data: { role, eventId } });
      const ev = r && r.event;
      if (!ev) throw new Error("Event not found");

      const st = String(ev.status || "");
      if (st !== "exit_approved") {
        wx.showToast({ title: this.data.i18n.notExitApproved || "Not exit approved", icon: "none" });
      }

      // 2) approved timestamps (from backend / eventGet patch)
      const entryApprovedAt = ev.entryApprovedAt || ev.entry_approved_at || null;
      const exitApprovedAt = ev.exitApprovedAt || ev.exit_approved_at || null;

      // 3) key info from basic form (content depends on role, label is unified)
      let keyInfoText = "-";
      const bfId = String(ev.basicFormId || "").trim();
      if (bfId) {
        try {
          const bfRes = await callFunction({ name: "basicGet", data: { role, id: bfId } });
          const bf = bfRes && bfRes.basicForm;
          const f = (bf && bf.form) || {};
          keyInfoText = (role === "logistics")
            ? normalizeText(f.cargoInfo)
            : normalizeText(f.visitPurpose);
        } catch (e) {}
      }

      // 4) admin record (exit note stored in event)
      const adminRecordText = normalizeText(ev.exitNote);

      // 5) pdf
      const pdfRef = String(ev.exitPdfFileId || ev.exitPdfUrl || "").trim();
      const pdfReady = !!pdfRef;

      this.setData({
        entryApprovedAtText: fmtTime(entryApprovedAt),
        exitApprovedAtText: fmtTime(exitApprovedAt),
        keyInfoText,
        adminRecordText,
        pdfReady,
        pdfRef
      });

      // 6) logistics exit form
      if (role === "logistics") {
        const xfId = String(ev.exitFormId || "").trim();
        if (!xfId) {
          this.setData({
            exitFormLoaded: true,
            exitForm: { waybillNo: "", cargoOutInfo: "", attachments: [] },
            hasExitAttachments: false
          });
        } else {
          const xfRes = await callFunction({ name: "exitFormGet", data: { role, id: xfId } });
          const xf = xfRes && xfRes.exitForm;
          const f = (xf && xf.form) || {};
          const atts = Array.isArray(f.attachments) ? f.attachments : [];

          this.setData({
            exitFormLoaded: true,
            exitForm: {
              waybillNo: String(f.waybillNo || ""),
              cargoOutInfo: String(f.cargoOutInfo || ""),
              attachments: atts
            },
            hasExitAttachments: atts.length > 0
          });
        }
      }

    } catch (e) {
      wx.showToast({ title: e.message || "Load failed", icon: "none" });
      this.setData({ loadFail: true });
    } finally {
      this.setData({ loading: false });
    }
  },

  openAttachment(e) {
    const url = String(e.currentTarget.dataset.url || "");
    const type = String(e.currentTarget.dataset.type || "");
    const name = String(e.currentTarget.dataset.name || "");

    if (!url) {
      wx.showToast({ title: this.data.i18n.openFail || "Open failed", icon: "none" });
      return;
    }

    if (url.startsWith("demo://")) {
      wx.showToast({ title: this.data.i18n.demoNoPreview || "Demo file cannot preview", icon: "none" });
      return;
    }

    if (type === "image" || /\.(png|jpg|jpeg|webp)$/i.test(url)) {
      wx.previewImage({ urls: [url] });
      return;
    }

    wx.showToast({
      title: (this.data.i18n.notSupportedPreview || "Preview not supported") + (name ? `: ${name}` : ""),
      icon: "none"
    });
  },

  downloadPdf() {
    if (!this.data.pdfReady) return;

    wx.showToast({
      title: this.data.i18n.demoPdfTodo || "PDF download (todo)",
      icon: "none"
    });
  }
});
