// miniprogram/pages/admin_event_detail/admin_event_detail.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getContentLangOptions } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const { getSchema } = require("../basic_form/schema");
const { getExitSchema } = require("../exit_form/schema");
const {
  safeArr,
  fmtTime,
  statusMeta,
  userRoleToText
} = require("../../utils/page-common");
const {
  statLocalFileSize,
  inferFileExt,
  isImageExt,
  openDocumentFile,
  downloadToTempFile,
  getTempUrlByFileId,
  openImageUrl
} = require("../../utils/draft-upload");

const AEC_DIRTY_KEY = "__AEC_DIRTY_V1__";
const AEC_DIRTY_PAYLOAD_KEY = "__AEC_DIRTY_PAYLOAD_V1__";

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

function readPlannedEntryDate(ev) {
  const direct = safeStr(
    ev && (
      ev.plannedEntryDate ||
      ev.planned_entry_date ||
      ev.entryDate ||
      ev.entry_date ||
      ""
    )
  );

  if (direct) return direct;

  return dateKeyFromTs((ev && (ev.created_at || ev.createdAt || ev.updated_at || ev.updatedAt)) || 0);
}

function isOverdueExitEvent(ev, today) {
  const st = safeStr(ev && ev.status);
  const plannedEntryDate = readPlannedEntryDate(ev);

  return st === "entry_approved" &&
    !!plannedEntryDate &&
    plannedEntryDate < today;
}

function isAutoCancelledEvent(ev) {
  return safeStr(ev && ev.status) === "cancelled" &&
    safeStr(ev && ev.cancelReason) === "expired_entry_pending";
}

function cancelReasonText(ev, i18n) {
  const reason = safeStr(ev && ev.cancelReason);

  if (!reason) return "";
  if (reason === "expired_entry_pending") {
    return (i18n && i18n.cancelReasonExpiredEntryPending) || "Expired entry request";
  }

  return reason;
}

function labelFromSchemaField(f, langCode, dict) {
  const field = f || {};
  const t = dict || {};

  if (field.labelKey && t[field.labelKey]) {
    return t[field.labelKey];
  }

  const lb = field.label;

  if (typeof lb === "string") {
    return lb;
  }

  if (lb && typeof lb === "object") {
    return lb[langCode] || lb.eng || lb.chs || lb.cht || lb.deu || field.key || "";
  }

  return field.key || "";
}

function labelFromSchemaOption(opt, langCode, dict) {
  const item = opt || {};
  const t = dict || {};

  if (item.labelKey && t[item.labelKey]) {
    return t[item.labelKey];
  }

  const lb = item.label;

  if (typeof lb === "string") {
    return lb;
  }

  if (lb && typeof lb === "object") {
    return lb[langCode] || lb.eng || lb.chs || lb.cht || lb.deu || String(item.value || item.key || "").trim();
  }

  return String(item.value || item.key || "").trim();
}

function normalizeValue(v) {
  if (v === null || v === undefined) return "-";

  const s = String(v);

  return s.trim() === "" ? "-" : s;
}

function displayValueFromSchemaField(f, rawValue, langCode, dict) {
  if (rawValue === null || rawValue === undefined) return "-";

  const field = f || {};
  const options = Array.isArray(field.options)
    ? field.options
    : Array.isArray(field.items)
      ? field.items
      : [];

  if (!options.length) {
    return normalizeValue(rawValue);
  }

  const values = Array.isArray(rawValue) ? rawValue : [rawValue];
  const mapped = values
    .map((v) => String(v == null ? "" : v).trim())
    .filter(Boolean)
    .map((v) => {
      const hit = options.find((opt) => {
        const ov = String((opt && (opt.value ?? opt.key ?? opt.id ?? "")) || "").trim();

        return ov === v;
      });

      return hit ? labelFromSchemaOption(hit, langCode, dict || {}) : v;
    });

  return mapped.length ? mapped.join(", ") : "-";
}

function resolvePersonName(ev, basicForm, i18n) {
  const t = i18n || {};
  const v = String(
    ev?.personName ??
    basicForm?.form?.name ??
    basicForm?.form?.personName ??
    ev?.name ??
    ev?.denorm_name ??
    ""
  ).trim();

  return v || (t.unknownName || "Unknown");
}

function resolvePlateNumber(ev, basicForm, i18n) {
  const t = i18n || {};
  const v = String(
    ev?.plateNumber ??
    basicForm?.form?.plate ??
    basicForm?.form?.plateNumber ??
    ev?.plate ??
    ev?.denorm_plate ??
    ev?.plate_no ??
    ev?.plateNo ??
    ""
  ).trim();

  return v || (t.unknownPlate || "No plate");
}

function reviewModeFromStatus(st) {
  const s = String(st || "");

  if (s === "exit_pending" || s === "exit_approved" || s === "exit_rejected") {
    return "exit";
  }

  return "entry";
}

function isReviewableStatus(st) {
  const s = String(st || "");

  return s === "entry_pending" || s === "exit_pending" || s === "submitted";
}

function isExitNoteRequired(ev) {
  if (!ev) return false;

  const st = String(ev.status || "");

  if (st !== "exit_pending") return false;

  const role = String(ev.role || "");

  return role === "supplier" || role === "visitor";
}

function listBadgeFromStatus(listStatus, i18n) {
  const st = String(listStatus || "").trim();
  const t = i18n || {};

  if (st === "black") return { text: t.badgeBlack || "BLACK", cls: "black" };
  if (st === "white") return { text: t.badgeWhite || "WHITE", cls: "white" };

  return { text: "", cls: "" };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function langLabelOf(code) {
  const c = String(code || "").trim();
  const opts = (getContentLangOptions && getContentLangOptions()) || [];
  const hit = opts.find((x) => String(x.code || "").trim() === c);

  return hit ? String(hit.label || c) : c;
}

function pickCloudRef() {
  for (let i = 0; i < arguments.length; i++) {
    const v = String(arguments[i] || "").trim();

    if (!v) continue;
    if (/^cloud:\/\//.test(v)) return v;
  }

  return "";
}

function normalizeAttachment(item, fallbackName) {
  const x = item || {};
  const cloudRef = pickCloudRef(
    x.fileId,
    x.fileID,
    x.cloudPath,
    x.localKey,
    x.url
  );

  return {
    name: String(x.name || x.fileName || x.title || fallbackName || "file"),
    type: String(
      x.type ||
      inferFileExt(x.name || x.fileName || x.title || x.url || x.tempFileURL || x.localFilePath || "") ||
      "file"
    ),
    url: String(x.url || "").trim(),
    fileId: String(x.fileId || x.fileID || cloudRef || "").trim(),
    fileID: String(x.fileID || x.fileId || cloudRef || "").trim(),
    tempFileURL: String(x.tempFileURL || x.tempFileUrl || "").trim(),
    cloudPath: String(x.cloudPath || x.localKey || "").trim(),
    localKey: String(x.localKey || x.cloudPath || "").trim(),
    localPath: String(x.localPath || x.localFilePath || "").trim(),
    localFilePath: String(x.localFilePath || x.localPath || "").trim(),
    lang: String(x.lang || x.langUsed || x.defaultLang || "").trim(),
    title: String(x.title || "").trim()
  };
}

async function openLocalAttachment(localPath, nameOrUrl) {
  const p = String(localPath || "").trim();

  if (!p) {
    throw new Error("File is not ready yet.");
  }

  const ext = inferFileExt(nameOrUrl || p);

  if (isImageExt(ext)) {
    await openImageUrl(p, [p]);
    return;
  }

  await openDocumentFile(p, "pdf");
}

async function openCloudAttachmentRobust(att, i18n) {
  const MAX_TRIES = 3;
  let lastErr = null;

  const item = normalizeAttachment(att, "file");
  const fileId = String(item.fileID || item.fileId || "").trim();
  const cachedTempUrl = String(item.tempFileURL || item.url || "").trim();
  const localPath = String(item.localFilePath || item.localPath || "").trim();
  const cloudPath = String(item.cloudPath || item.localKey || "").trim();
  const fileName = String(item.name || "").trim();
  const ext = inferFileExt(fileName || cachedTempUrl || localPath || cloudPath);

  if (localPath) {
    await openLocalAttachment(localPath, fileName || localPath);
    return;
  }

  if (cachedTempUrl) {
    if (isImageExt(ext)) {
      await openImageUrl(cachedTempUrl, [cachedTempUrl]);
      return;
    }

    const tempPath = await downloadToTempFile(cachedTempUrl);

    await openDocumentFile(tempPath, ext || "pdf");
    return;
  }

  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    try {
      let freshUrl = "";

      if (fileId) {
        freshUrl = await getTempUrlByFileId(fileId);
      } else if (/^cloud:\/\//.test(cloudPath)) {
        freshUrl = await getTempUrlByFileId(cloudPath);
      }

      if (!freshUrl) {
        throw new Error((i18n && i18n.attachmentOpenFail) || "File is not ready yet.");
      }

      if (isImageExt(ext)) {
        await openImageUrl(freshUrl, [freshUrl]);
        return;
      }

      const tempPath = await downloadToTempFile(freshUrl);

      await openDocumentFile(tempPath, ext || "pdf");
      return;
    } catch (e) {
      lastErr = e;

      if (attempt < MAX_TRIES) {
        await sleep(400 * attempt);
      }
    }
  }

  throw lastErr || new Error((i18n && i18n.attachmentOpenFail) || "Open failed");
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("adminEventDetail"),
    common: buildI18n("common"),
    appVersion: APP_VERSION,
    evI18n: buildI18n("events"),
    aecI18n: buildI18n("adminEventCenter"),
    basicI18n: buildI18n("basicForm"),
    exitI18n: buildI18n("exitForm"),

    loading: false,
    id: "",

    event: null,
    basicForm: null,
    safetyAgreement: null,

    exitForm: null,
    exitItems: [],
    exitAttachmentBlocks: [],
    hasExitAttachments: false,

    exitNote: "",
    exitEditable: false,

    basicItems: [],
    basicAttachments: [],

    safetyDocs: [],
    hasSafetyDocs: false,
    safetySignatureFileId: "",
    safetySignatureLocalPath: "",
    safetySignaturePreviewUrl: "",
    hasSafetySignature: false,

    hasBasicAttachments: false,
    hasAuditTrail: false,
    exitNoteRequired: false,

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

    exitOpen: true,
    basicOpen: true,
    safetyOpen: true,
    adminOpen: false,
    historyOpen: false,

    showExitSection: false,

    canReview: false,
    approveBtnText: "",
    rejectBtnText: "",

    showWaybillBlock: false,
    waybillTempFileURL: "",
    waybillCloudPath: "",
    waybillLocalFilePath: "",
    waybillOpening: false,

    openFileLabel: "Open"
  },

  onLoad(options) {
    const id = String(options.id || options.eventId || "").trim();

    this.setData({ id });
  },

  onShow() {
    this.refreshI18n();

    if (this.data.id) {
      this.loadDetail();
    }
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

    if (this.data.id) {
      this.loadDetail();
    }
  },

  refreshI18n() {
    const i18n = buildI18n("adminEventDetail");

    this.setData({
      i18n,
      common: buildI18n("common"),
      appVersion: APP_VERSION,
      evI18n: buildI18n("events"),
      aecI18n: buildI18n("adminEventCenter"),
      basicI18n: buildI18n("basicForm"),
      exitI18n: buildI18n("exitForm"),
      openFileLabel: i18n.openFile || "Open"
    });
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  toggleSec(e) {
    const k = e.currentTarget.dataset.k;

    if (!k) return;

    this.setData({
      [k]: !this.data[k]
    });
  },

  onExitNoteInput(e) {
    this.setData({
      exitNote: e.detail.value
    });
  },

  async onOpenBasicAttachment(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const list = this.data.basicAttachments || [];
    const item = list[idx];

    if (!item) return;

    try {
      wx.showLoading({ title: this.data.i18n.opening || "Opening..." });
      await openCloudAttachmentRobust(item, this.data.i18n);
      wx.hideLoading();
    } catch (err) {
      wx.hideLoading();
      wx.showToast({
        title: (err && err.message) || (this.data.i18n.openFail || "Open failed"),
        icon: "none"
      });
    }
  },

  async onOpenSafetyDoc(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const list = this.data.safetyDocs || [];
    const item = list[idx];

    if (!item) return;

    try {
      wx.showLoading({ title: this.data.i18n.opening || "Opening..." });
      await openCloudAttachmentRobust(item, this.data.i18n);
      wx.hideLoading();
    } catch (err) {
      wx.hideLoading();
      wx.showToast({
        title: (err && err.message) || (this.data.i18n.openFail || "Open failed"),
        icon: "none"
      });
    }
  },

  async onOpenExitAttachment(e) {
    const blockIdx = Number(e.currentTarget.dataset.blockIdx);
    const fileIdx = Number(e.currentTarget.dataset.fileIdx);
    const blocks = this.data.exitAttachmentBlocks || [];
    const block = blocks[blockIdx];
    const item = block && Array.isArray(block.files) ? block.files[fileIdx] : null;

    if (!item) return;

    try {
      wx.showLoading({ title: this.data.i18n.opening || "Opening..." });
      await openCloudAttachmentRobust(item, this.data.i18n);
      wx.hideLoading();
    } catch (err) {
      wx.hideLoading();
      wx.showToast({
        title: (err && err.message) || (this.data.i18n.openFail || "Open failed"),
        icon: "none"
      });
    }
  },

  async onPreviewSafetySignature() {
    const fileId = String(this.data.safetySignatureFileId || "").trim();
    const url = String(this.data.safetySignaturePreviewUrl || "").trim();
    const localPath = String(this.data.safetySignatureLocalPath || "").trim();

    try {
      if (localPath) {
        await openImageUrl(localPath, [localPath]);
        return;
      }

      if (fileId) {
        const fresh = await getTempUrlByFileId(fileId);

        await openImageUrl(fresh, [fresh]);
        return;
      }

      if (url) {
        await openImageUrl(url, [url]);
      }
    } catch (err) {
      wx.showToast({
        title: (err && err.message) || (this.data.i18n.openFail || "Open failed"),
        icon: "none"
      });
    }
  },

  async resolveSafetySignature(agreement) {
    const sig = (agreement && agreement.signature) || {};
    const type = String(sig.type || "").trim();
    const value = String(sig.value || "").trim();

    let fileId = "";
    let localPath = "";
    let previewUrl = "";

    if (type === "cloudFileID") {
      fileId = value;

      try {
        previewUrl = fileId ? await getTempUrlByFileId(fileId) : "";
      } catch (_) {
        previewUrl = "";
      }
    } else if (type === "localTempPath") {
      localPath = value;
      previewUrl = value;
    } else {
      const fallbackFileId = String(
        agreement?.signatureFileId ||
        agreement?.signature_file_id ||
        sig.fileId ||
        sig.fileID ||
        ""
      ).trim();

      const fallbackLocalPath = String(
        agreement?.signatureLocalPath ||
        agreement?.signature_local_path ||
        sig.localPath ||
        sig.localFilePath ||
        ""
      ).trim();

      if (fallbackFileId) {
        fileId = fallbackFileId;

        try {
          previewUrl = await getTempUrlByFileId(fileId);
        } catch (_) {
          previewUrl = "";
        }
      } else if (fallbackLocalPath) {
        localPath = fallbackLocalPath;
        previewUrl = fallbackLocalPath;
      }
    }

    return {
      fileId,
      localPath,
      previewUrl,
      hasSafetySignature: !!(fileId || localPath || previewUrl)
    };
  },

  buildSafetyDocs(agreement) {
    const resolved = Array.isArray(agreement?.resolvedDocs) ? agreement.resolvedDocs : [];

    if (resolved.length > 0) {
      return resolved.map((x) => {
        const item = normalizeAttachment(x, "file");

        return {
          ...item,
          langLabel: langLabelOf(item.lang),
          title: String(x.title || item.title || "").trim()
        };
      });
    }

    const filesByLang = agreement?.filesByLang || {};
    const titleByLang = agreement?.titleByLang || {};

    return Object.keys(filesByLang).map((lang) => {
      const item = normalizeAttachment(filesByLang[lang], "file");

      return {
        ...item,
        lang,
        langLabel: langLabelOf(lang),
        title: String(titleByLang[lang] || "").trim()
      };
    }).filter((x) => !!(x.fileId || x.fileID || x.localPath || x.localFilePath || x.url));
  },

  async loadDetail() {
    this.setData({ loading: true });

    try {
      const currentLang = String(wx.getStorageSync("lang") || "eng").trim() || "eng";

      const res = await callFunction({
        name: "adminEventGetDetail",
        data: {
          id: this.data.id,
          lang: currentLang
        }
      });

      const ev = res && res.event;

      if (!ev) {
        this._resetEmpty();
        return;
      }

      const basicForm = res.basicForm || null;
      const safetyAgreement = res.safetyAgreement || null;
      const exitForm = res.exitForm || null;

      const exitNoteRaw =
        (res && res.exitNote != null) ? String(res.exitNote) :
          (ev && ev.exitNote != null) ? String(ev.exitNote) :
            "";
      const exitNote = normalizeValue(exitNoteRaw) === "-" ? "" : String(exitNoteRaw || "");

      const st = String(ev.status || "entry_pending");
      const meta = statusMeta(st, this.data.evI18n);

      const personName = resolvePersonName(ev, basicForm, this.data.i18n);
      const plateNumber = resolvePlateNumber(ev, basicForm, this.data.i18n);
      const plannedEntryDate = readPlannedEntryDate(ev);
      const today = todayDateKey();
      const isOverdueExit = isOverdueExitEvent(ev, today);
      const isAutoCancelled = isAutoCancelledEvent(ev);
      const cancelReasonTextValue = cancelReasonText(ev, this.data.i18n);

      const listStatus = String(
        (ev && (ev.listStatus ?? ev.listType ?? ev.visitorListType ?? ev.visitor_list_type)) || ""
      ).trim();
      const b = listBadgeFromStatus(listStatus, this.data.i18n);

      const eventUI = {
        ...ev,
        status: st,
        statusText: meta.text,
        statusClass: meta.class,
        roleText: userRoleToText(String(ev.role || ""), this.data.aecI18n),
        personName,
        plateNumber,
        plannedEntryDate,
        plannedEntryDateText: plannedEntryDate || (this.data.i18n.unknownDate || "-"),
        createdAtText: fmtTime(ev.created_at || ev.createdAt || Date.now()),
        updatedAtText: fmtTime(ev.updated_at || ev.updatedAt || ev.created_at || Date.now()),
        listStatus,
        listBadge: b.text,
        listBadgeClass: b.cls,
        isOverdueExit,
        isAutoCancelled,
        cancelReasonText: cancelReasonTextValue
      };

      const { basicItems: bi, basicAttachments: ba } = this.buildBasicItems(ev.role, basicForm);
      const basicItems = safeArr(bi);
      const basicAttachments = safeArr(ba);

      const safetyDocs = this.buildSafetyDocs(safetyAgreement || {});
      const hasSafetyDocs = safetyDocs.length > 0;
      const sigMeta = await this.resolveSafetySignature(safetyAgreement || {});

      const adminMeta = {
        reviewedBy: normalizeValue(res.adminMeta && res.adminMeta.reviewedBy),
        reviewNote: normalizeValue(res.adminMeta && res.adminMeta.reviewNote),
        violationCount: Number((res.adminMeta && res.adminMeta.violationCount) || 0),
        hasRecord: !!(res.adminMeta && res.adminMeta.hasRecord)
      };

      const history = this.buildHistory(res.history || {}, this.data.i18n);
      const auditTrail = safeArr(history && history.auditTrail);
      const historySafe = {
        totalByUser: Number((history && history.totalByUser) || 0),
        totalByPlate: Number((history && history.totalByPlate) || 0),
        rejectedCount: Number((history && history.rejectedCount) || 0),
        auditTrail
      };

      const exitI18n = this.data.exitI18n || {};
      const exitRender = this.buildExitRender(exitForm, exitI18n, String(ev.role || ""));
      const exitItems = safeArr(exitRender.exitItems);
      const exitAttachmentBlocks = safeArr(exitRender.exitAttachmentBlocks);

      const hasExitAttachments = exitAttachmentBlocks.some((b2) => Array.isArray(b2.files) && b2.files.length > 0);
      const hasBasicAttachments = basicAttachments.length > 0;
      const hasAuditTrail = auditTrail.length > 0;

      const mode = reviewModeFromStatus(st);
      const showExitSection = mode === "exit";
      const exitOpen = mode === "exit";
      const canReview = isReviewableStatus(st);

      const approveBtnText = mode === "exit"
        ? (this.data.i18n.approveExit || "Approve exit")
        : (this.data.i18n.approveEntry || "Approve entry");

      const rejectBtnText = mode === "exit"
        ? (this.data.i18n.rejectExit || "Reject exit")
        : (this.data.i18n.rejectEntry || "Reject entry");

      const exitNoteRequired = isExitNoteRequired(eventUI);
      const exitEditable = st === "exit_pending";

      const role = String(ev.role || "");
      const waybill = (ev && ev.waybill) || {};
      const waybillTempFileURL = String(waybill.tempFileURL || "").trim();
      const waybillCloudPath = String(waybill.cloudPath || "").trim();
      const waybillLocalFilePath = String(waybill.localFilePath || "").trim();
      const showWaybillBlock = st === "exit_approved" && role === "logistics";

      this.setData({
        event: eventUI,

        basicForm,
        safetyAgreement,
        basicItems,
        basicAttachments,

        safetyDocs,
        hasSafetyDocs,
        safetySignatureFileId: sigMeta.fileId,
        safetySignatureLocalPath: sigMeta.localPath,
        safetySignaturePreviewUrl: sigMeta.previewUrl,
        hasSafetySignature: sigMeta.hasSafetySignature,

        exitForm,
        exitItems,
        exitAttachmentBlocks,
        hasExitAttachments,

        exitNote,
        exitEditable,

        hasBasicAttachments,
        hasAuditTrail,
        exitNoteRequired,

        adminMeta,
        history: historySafe,

        showExitSection,
        exitOpen,
        basicOpen: true,
        safetyOpen: true,

        canReview,
        approveBtnText,
        rejectBtnText,

        showWaybillBlock,
        waybillTempFileURL,
        waybillCloudPath,
        waybillLocalFilePath,
        waybillOpening: false
      });
    } catch (e) {
      wx.showToast({
        title: (e && e.message) || "Load failed",
        icon: "none"
      });

      this._resetEmpty();
    } finally {
      this.setData({ loading: false });
    }
  },

  _resetEmpty() {
    this.setData({
      event: null,
      basicForm: null,
      safetyAgreement: null,

      exitForm: null,
      exitItems: [],
      exitAttachmentBlocks: [],
      hasExitAttachments: false,

      exitNote: "",
      exitEditable: false,

      basicItems: [],
      basicAttachments: [],

      safetyDocs: [],
      hasSafetyDocs: false,
      safetySignatureFileId: "",
      safetySignatureLocalPath: "",
      safetySignaturePreviewUrl: "",
      hasSafetySignature: false,

      hasBasicAttachments: false,
      hasAuditTrail: false,
      exitNoteRequired: false,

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

      showExitSection: false,
      exitOpen: false,
      basicOpen: true,
      safetyOpen: true,
      adminOpen: false,
      historyOpen: false,

      canReview: false,
      approveBtnText: "",
      rejectBtnText: "",

      showWaybillBlock: false,
      waybillTempFileURL: "",
      waybillCloudPath: "",
      waybillLocalFilePath: "",
      waybillOpening: false
    });
  },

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

    if (mode === "exit" && action === "approve") {
      const need = isExitNoteRequired(ev);

      if (need && !String(this.data.exitNote || "").trim()) {
        wx.showToast({
          title: this.data.i18n.exitNoteRequired || "Please fill the note",
          icon: "none"
        });
        return;
      }
    }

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

    wx.showLoading({
      title: this.data.i18n.processing || "Processing..."
    });

    try {
      await callFunction({
        name: "adminEventReview",
        data: {
          id: this.data.id,
          action,
          note: String(this.data.exitNote || "").trim()
        }
      });

      wx.hideLoading();

      wx.showToast({
        title: this.data.i18n.toastSuccess || "Done",
        icon: "success"
      });

      try {
        const beforeStatus = String(st || "");
        const beforeMode = reviewModeFromStatus(beforeStatus);
        const nextStatus = action === "approve"
          ? (beforeMode === "exit" ? "exit_approved" : "entry_approved")
          : (beforeMode === "exit" ? "exit_rejected" : "entry_rejected");

        wx.setStorageSync(AEC_DIRTY_KEY, Date.now());
        wx.setStorageSync(AEC_DIRTY_PAYLOAD_KEY, JSON.stringify({
          id: this.data.id,
          nextStatus
        }));
      } catch (_) {}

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

  async onWaybillOpen() {
    const ev = this.data.event;

    if (!ev) return;

    const role = String(ev.role || "");
    const st = String(ev.status || "");

    if (role !== "logistics") {
      wx.showToast({
        title: this.data.i18n.waybillUnavailable || "Waybill is only available for logistics.",
        icon: "none"
      });
      return;
    }

    if (st !== "exit_approved") {
      wx.showToast({
        title: this.data.i18n.waybillNotReady || "PDF is not ready yet.",
        icon: "none"
      });
      return;
    }

    if (this.data.waybillOpening) return;

    this.setData({ waybillOpening: true });

    const MAX_TRIES = 3;
    let lastErr = null;

    try {
      for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
        try {
          wx.showLoading({
            title: attempt === 1
              ? (this.data.i18n.generating || "Generating...")
              : (this.data.i18n.retrying || `Retrying... (${attempt}/${MAX_TRIES})`)
          });

          const r = await callFunction({
            name: "waybillGenerate",
            data: { eventId: this.data.id }
          });

          wx.hideLoading();

          const localPath = String((r && r.localFilePath) || "").trim();

          if (r && r.ok && r.ready && localPath) {
            const size = await statLocalFileSize(localPath);

            if (size > 0 && size < 500) {
              throw new Error(`Downloaded file is too small (${size} bytes)`);
            }

            await openDocumentFile(localPath, "pdf");

            this.setData({
              waybillLocalFilePath: localPath,
              waybillTempFileURL: String((r && r.tempFileURL) || "").trim(),
              waybillCloudPath: String((r && r.cloudPath) || "").trim()
            });
            return;
          }

          const url = String((r && r.tempFileURL) || "").trim();
          const cloudPath = String((r && r.cloudPath) || "").trim();

          this.setData({
            waybillTempFileURL: url,
            waybillCloudPath: cloudPath,
            waybillLocalFilePath: localPath
          });

          if (r && r.ok && r.ready && url) {
            wx.showLoading({ title: this.data.i18n.opening || "Opening..." });

            const tempPath = await downloadToTempFile(url);

            await openDocumentFile(tempPath, "pdf");

            wx.hideLoading();
            return;
          }

          throw new Error(this.data.i18n.waybillNotReady || "PDF is not ready yet.");
        } catch (e) {
          wx.hideLoading();
          lastErr = e;

          if (attempt < MAX_TRIES) {
            await sleep(400 * attempt);
          }
        }
      }

      throw lastErr || new Error(this.data.i18n.openFail || "Open failed");
    } catch (e) {
      wx.hideLoading();

      wx.showToast({
        title: (e && e.message) || (this.data.i18n.openFail || "Open failed"),
        icon: "none"
      });
    } finally {
      wx.hideLoading();
      this.setData({ waybillOpening: false });
    }
  },

  buildBasicItems(role, basicForm) {
    const items = [];
    const attachments = [];

    if (!basicForm || !basicForm.form) {
      return { basicItems: items, basicAttachments: attachments };
    }

    const form = basicForm.form || {};
    const schema = getSchema(role) || {};
    const langCode = wx.getStorageSync("lang") || "eng";
    const basicI18n = this.data.basicI18n || {};

    safeArr(schema.fields).forEach((f) => {
      const key = f && f.key;

      if (!key) return;

      const label = labelFromSchemaField(f, langCode, basicI18n) || key;
      const rawVal = form[key];
      const value = displayValueFromSchemaField(f, rawVal, langCode, basicI18n);

      items.push({
        key,
        label,
        value
      });
    });

    const attachmentKeys = ["waybill", "attachments", "files"];

    attachmentKeys.forEach((k) => {
      const arr = form[k];

      if (!Array.isArray(arr)) return;

      arr.forEach((x, idx) => {
        attachments.push({
          ...normalizeAttachment(x, `file_${idx + 1}`)
        });
      });
    });

    return {
      basicItems: items,
      basicAttachments: attachments
    };
  },

  buildExitRender(exitForm, exitI18n, role) {
    const items = [];
    const blocks = [];

    if (!exitForm || !exitForm.form) {
      return { exitItems: items, exitAttachmentBlocks: blocks };
    }

    const form = exitForm.form || {};
    const t = exitI18n || {};
    const schema = getExitSchema(role);

    if (!schema) {
      Object.keys(form || {}).forEach((k) => {
        if (Array.isArray(form[k])) {
          const files = form[k].map((x, idx) => normalizeAttachment(x, `${k}_${idx + 1}`));

          blocks.push({ key: k, label: k, files });
          return;
        }

        items.push({
          key: k,
          label: k,
          value: normalizeValue(form[k])
        });
      });

      return {
        exitItems: items,
        exitAttachmentBlocks: blocks
      };
    }

    safeArr(schema.fields).forEach((f) => {
      if (!f || !f.key) return;

      const langCode = wx.getStorageSync("lang") || "eng";
      const label = labelFromSchemaField(f, langCode, t) || f.key;
      const value = displayValueFromSchemaField(f, form[f.key], langCode, t);

      items.push({
        key: f.key,
        label,
        value
      });
    });

    const attachmentDefs = Array.isArray(schema.attachments) ? schema.attachments : [];

    attachmentDefs.forEach((a) => {
      if (!a || !a.key) return;

      const label = (a.labelKey && t[a.labelKey]) || a.key;
      const arr = form[a.key];
      const files = Array.isArray(arr)
        ? arr.map((x, idx) => normalizeAttachment(x, `${a.key}_${idx + 1}`))
        : [];

      blocks.push({
        key: a.key,
        label,
        files
      });
    });

    return {
      exitItems: items,
      exitAttachmentBlocks: blocks
    };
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