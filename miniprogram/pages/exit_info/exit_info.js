// miniprogram/pages/exit_info/exit_info.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

function fmtTime(ts) {
  const d = new Date(Number(ts || 0));
  if (!ts) return "-";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

Page({
  data: {
    role: "logistics",
    eventId: "",
    i18n: buildI18n("exitInfo"),
    common: buildI18n("common"),

    loading: true,
    loadFail: false,

    statusText: "",
    updatedAtText: "-",

    exitFormLoaded: false,
    exitForm: { waybillNo: "", cargoOutInfo: "", attachments: [] },

    // ✅ 你決定「exit_approved 才生成 PDF」
    // 這裡先用 event.exitPdfFileId / event.exitPdfUrl 作為未來欄位
    // 目前 demo 沒有就會顯示尚未產生
    pdfReady: false,
    pdfRef: "", // fileId 或 url（未來用）

    // ✅ for top-bar height reservation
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
    // ✅ drive top-bar compact + keep content padding in sync
    const st = Number((e && e.scrollTop) || 0);
    const nextCompact = st >= 40;

    if (nextCompact !== this.data.compact) {
      this.setData({ compact: nextCompact });
    }

    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(st);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("exitInfo"), common: buildI18n("common") });
  },

  onLogout() {},

  async loadAll() {
    this.setData({ loading: true, loadFail: false, exitFormLoaded: false });

    try {
      const role = this.data.role;
      const eventId = this.data.eventId;

      // 1) get event
      const r = await callFunction({ name: "eventGet", data: { role, eventId } });
      const ev = r && r.event;
      if (!ev) throw new Error("Event not found");

      const st = String(ev.status || "");
      if (st !== "exit_approved") {
        // 保護：避免從錯誤狀態進來
        wx.showToast({ title: this.data.i18n.notExitApproved || "Not exit approved", icon: "none" });
      }

      const statusText = this.data.i18n.statusExitApproved || "Exit approved";

      // 2) pdf readiness (future: set by admin approve exit)
      const pdfRef = String(ev.exitPdfFileId || ev.exitPdfUrl || "").trim();
      const pdfReady = !!pdfRef;

      this.setData({
        statusText,
        updatedAtText: fmtTime(ev.updated_at || ev.created_at),
        pdfReady,
        pdfRef
      });

      // 3) logistics exit form
      if (role === "logistics") {
        const xfId = String(ev.exitFormId || "").trim();
        if (!xfId) {
          // exit_approved 但沒有 exitFormId：仍允許顯示提示
          this.setData({
            exitFormLoaded: true,
            exitForm: { waybillNo: "", cargoOutInfo: "", attachments: [] }
          });
        } else {
          const xfRes = await callFunction({ name: "exitFormGet", data: { role, id: xfId } });
          const xf = xfRes && xfRes.exitForm;
          const f = (xf && xf.form) || {};
          this.setData({
            exitFormLoaded: true,
            exitForm: {
              waybillNo: String(f.waybillNo || ""),
              cargoOutInfo: String(f.cargoOutInfo || ""),
              attachments: Array.isArray(f.attachments) ? f.attachments : []
            }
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

    // demo:// 先做保護
    if (url.startsWith("demo://")) {
      wx.showToast({ title: this.data.i18n.demoNoPreview || "Demo file cannot preview", icon: "none" });
      return;
    }

    // image preview
    if (type === "image" || /\.(png|jpg|jpeg|webp)$/i.test(url)) {
      wx.previewImage({ urls: [url] });
      return;
    }

    // other docs: you can add download+openDocument later when you move to real storage
    wx.showToast({
      title: (this.data.i18n.notSupportedPreview || "Preview not supported") + (name ? `: ${name}` : ""),
      icon: "none"
    });
  },

  downloadPdf() {
    if (!this.data.pdfReady) return;

    // 你決定「exit_approved 時由 admin 生成」
    // 這裡先留介面：未來會拿 pdfRef 去 download/openDocument
    wx.showToast({
      title: this.data.i18n.demoPdfTodo || "PDF download (todo)",
      icon: "none"
    });
  }
});
