// miniprogram/pages/exit_info/exit_info.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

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

// -------------------------
// PDF helpers (robust)
// -------------------------
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function statFileSize(filePath) {
  const p = String(filePath || "").trim();
  if (!p) return 0;

  try {
    const fsm = wx.getFileSystemManager();
    const st = await new Promise((resolve, reject) => {
      fsm.stat({
        path: p,
        success: resolve,
        fail: reject
      });
    });
    // 微信这里有时是 stats，有时直接是对象
    const size = Number((st && (st.size || (st.stats && st.stats.size))) || 0);
    return size > 0 ? size : 0;
  } catch (e) {
    return 0;
  }
}

async function downloadToTempFile(url) {
  const tempUrl = String(url || "").trim();
  if (!tempUrl) throw new Error("Missing temp url");

  const dl = await new Promise((resolve, reject) => {
    wx.downloadFile({
      url: tempUrl,
      success: resolve,
      fail: reject
    });
  });

  const statusCode = Number(dl && dl.statusCode);
  const filePath = String((dl && dl.tempFilePath) || "").trim();

  if (statusCode && statusCode !== 200) {
    throw new Error(`Download failed (HTTP ${statusCode})`);
  }
  if (!filePath) throw new Error("Download failed (no tempFilePath)");

  // ✅ 核心：检查文件大小，避免 0 bytes / 错误页
  const size = await statFileSize(filePath);

  // 这个阈值可以调。PDF 少于几百 bytes 基本必坏（常见是空文件或 HTML）
  if (size < 500) {
    throw new Error(`Downloaded file is too small (${size} bytes)`);
  }

  return { filePath, size };
}

async function openPdfFile(filePath) {
  const p = String(filePath || "").trim();
  if (!p) throw new Error("PDF is not ready yet.");

  await new Promise((resolve, reject) => {
    wx.openDocument({
      filePath: p,
      showMenu: true,
      success: resolve,
      fail: reject
    });
  });
}

async function openPdfFromTempUrl(url, i18n) {
  const tempUrl = String(url || "").trim();
  if (!tempUrl) throw new Error((i18n && i18n.pdfNotReadyHint) || "PDF is not ready yet.");

  const { filePath } = await downloadToTempFile(tempUrl);
  await openPdfFile(filePath);
}

async function openPdfFromLocalPath(localPath) {
  const p = String(localPath || "").trim();
  if (!p) throw new Error("PDF is not ready yet.");
  await openPdfFile(p);
}

// ✅ robust flow:
// - always call waybillGenerate to get a FRESH temp url
// - download -> stat size -> open
// - retry a few times if empty/broken
async function downloadWaybillPdfRobust(page) {
  const i18n = page.data.i18n;

  // 重试次数：建议 2 次就够（总 3 次尝试）
  const MAX_TRIES = 3;
  let lastErr = null;

  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    try {
      wx.showLoading({ title: (attempt === 1 ? (i18n.generating || "Generating...") : (i18n.retrying || `Retrying... (${attempt}/${MAX_TRIES})`)) });

      const r = await callFunction({
        name: "waybillGenerate",
        data: { eventId: page.data.eventId }
      });

      wx.hideLoading();

      const localPath = String((r && r.localFilePath) || "").trim();
      if (r && r.ok && r.ready && localPath) {
        await openPdfFromLocalPath(localPath);
        return;
      }

      const tempUrl = String((r && r.tempFileURL) || "").trim();
      if (r && r.ok && r.ready && tempUrl) {
        await openPdfFromTempUrl(tempUrl, i18n);
        return;
      }

      // ready false or missing url
      throw new Error(i18n.pdfNotReadyHint || "PDF is not ready yet.");
    } catch (e) {
      wx.hideLoading();
      lastErr = e;

      // ✅ 小等一下再重试：避免刚生成/刚刷新 url 就立即下载碰到 CDN/网络抖动
      if (attempt < MAX_TRIES) {
        await sleep(400 * attempt);
        continue;
      }
    }
  }

  // all failed
  throw lastErr || new Error(i18n.openFail || "Open failed");
}

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    eventId: "",
    i18n: buildI18n("exitInfo"),
    common: buildI18n("common"),

    loading: true,
    loadFail: false,

    entryApprovedAtText: "-",
    exitApprovedAtText: "-",
    keyInfoText: "-",
    adminRecordText: "-",

    exitFormLoaded: false,
    exitForm: {
      trackingNumber: "-",
      receiverName: "-",
      receiverPhone: "-",
      receiverAddress: "-",
      cargoDesc: "-",
      cargoQty: "-",
      cargoWeight: "-",
      specialMarks: "-",
      cargoOutInfo: "-"
    },

    // ✅ top permit state
    isExitApproved: false,

    // ✅ show waybill button when exit_approved
    showWaybill: false,
    openingWaybill: false,

    // legacy
    pdfReady: false,
    pdfRef: "",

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

    if (nextCompact !== this.data.compact) this.setData({ compact: nextCompact });

    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(st);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("exitInfo"), common: buildI18n("common") });
  },

  onLogout() {},

  async loadAll() {
    this.setData({
      loading: true,
      loadFail: false,
      exitFormLoaded: false,

      entryApprovedAtText: "-",
      exitApprovedAtText: "-",
      keyInfoText: "-",
      adminRecordText: "-",

      isExitApproved: false,
      showWaybill: false,
      openingWaybill: false,

      pdfReady: false,
      pdfRef: ""
    });

    try {
      const role = this.data.role;
      const eventId = this.data.eventId;

      const r = await callFunction({ name: "eventGet", data: { role, eventId } });
      const ev = r && r.event;
      if (!ev) throw new Error("Event not found");

      const st = String(ev.status || "");
      const isExitApproved = (st === "exit_approved");

      const entryApprovedAt = ev.entryApprovedAt || ev.entry_approved_at || null;
      const exitApprovedAt = ev.exitApprovedAt || ev.exit_approved_at || null;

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

      const adminRecordText = normalizeText(ev.exitNote);

      const pdfRef = String(ev.exitPdfFileId || ev.exitPdfUrl || "").trim();
      const pdfReady = !!pdfRef;

      this.setData({
        entryApprovedAtText: fmtTime(entryApprovedAt),
        exitApprovedAtText: fmtTime(exitApprovedAt),
        keyInfoText,
        adminRecordText,
        isExitApproved,
        showWaybill: (role === "logistics" && isExitApproved),
        pdfReady,
        pdfRef
      });

      if (role === "logistics") {
        const xfId = String(ev.exitFormId || "").trim();
        if (!xfId) {
          this.setData({
            exitFormLoaded: true,
            exitForm: {
              trackingNumber: "-",
              receiverName: "-",
              receiverPhone: "-",
              receiverAddress: "-",
              cargoDesc: "-",
              cargoQty: "-",
              cargoWeight: "-",
              specialMarks: "-",
              cargoOutInfo: "-"
            }
          });
        } else {
          const xfRes = await callFunction({ name: "exitFormGet", data: { role, id: xfId } });
          const xf = xfRes && xfRes.exitForm;
          const f = (xf && xf.form) || {};

          // ✅ 向下相容：舊欄位 waybillNo，新欄位 trackingNumber
          const trackingNumber = normalizeText(f.trackingNumber || f.waybillNo);

          this.setData({
            exitFormLoaded: true,
            exitForm: {
              trackingNumber,
              receiverName: normalizeText(f.receiverName),
              receiverPhone: normalizeText(f.receiverPhone),
              receiverAddress: normalizeText(f.receiverAddress),

              cargoDesc: normalizeText(f.cargoDesc),
              cargoQty: normalizeText(f.cargoQty),
              cargoWeight: normalizeText(f.cargoWeight),
              specialMarks: normalizeText(f.specialMarks),

              // 你原本有的自訂欄位，保留
              cargoOutInfo: normalizeText(f.cargoOutInfo)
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

  async downloadWaybillPdf() {
    if (!this.data.showWaybill) return;
    if (this.data.openingWaybill) return;

    this.setData({ openingWaybill: true });

    try {
      await downloadWaybillPdfRobust(this);
    } catch (err) {
      wx.showToast({
        title: (err && err.message) || (this.data.i18n.openFail || "Open failed"),
        icon: "none"
      });
    } finally {
      wx.hideLoading();
      this.setData({ openingWaybill: false });
    }
  },

  onTapPhone(e) {
    const raw = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.phone) || "";
    const phone = String(raw || "").trim();

    // '-' / 空值就不處理
    if (!phone || phone === "-") return;

    // 允许 +886 或中间有空格/横线，先做一次清理给 makePhoneCall
    const cleaned = phone.replace(/[^\d+]/g, "");

    wx.makePhoneCall({
      phoneNumber: cleaned,
      fail: () => {
        wx.showToast({ title: this.data.i18n.callFail || "Call failed", icon: "none" });
      }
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
