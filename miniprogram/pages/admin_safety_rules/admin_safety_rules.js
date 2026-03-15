// miniprogram/pages/admin_safety_rules/admin_safety_rules.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getContentLangOptions, getLang: getUiLang } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");

const VERSIONS_ORDER_KEY_PREFIX = "ASR_VERSIONS_ORDER_V1_"; // + docId

function fmtTime(ts) {
  const d = new Date(Number(ts || 0));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function normalizePublishList(list) {
  const arr = Array.isArray(list) ? list : [];
  const map = new Map();
  arr.forEach((x) => {
    if (!x || !x.docId || !x.versionId) return;
    map.set(String(x.docId), {
      docId: String(x.docId),
      versionId: String(x.versionId),
      order: Number(x.order || 0)
    });
  });
  return Array.from(map.values()).sort((a, b) => (a.order - b.order) || (a.docId > b.docId ? 1 : -1));
}

function samePublish(a, b) {
  const A = normalizePublishList(a);
  const B = normalizePublishList(b);
  if (A.length !== B.length) return false;
  for (let i = 0; i < A.length; i++) {
    if (A[i].docId !== B[i].docId) return false;
    if (A[i].versionId !== B[i].versionId) return false;
    if (Number(A[i].order || 0) !== Number(B[i].order || 0)) return false;
  }
  return true;
}

function filePresent(f) {
  const ff = f || {};
  return !!(String(ff.fileId || "").trim() || String(ff.localPath || "").trim() || String(ff.localKey || "").trim());
}

function pickFirstLex(arr) {
  const a = (arr || []).map((x) => String(x || "").trim()).filter(Boolean);
  a.sort((x, y) => (x > y ? 1 : x < y ? -1 : 0));
  return a[0] || "";
}

function pickFileForDisplay(filesByLang, defaultLang, wantLang) {
  const files = filesByLang || {};
  const want = String(wantLang || "").trim();
  const def = String(defaultLang || "").trim();

  if (want && filePresent(files[want])) return { langUsed: want, file: files[want] };
  if (def && filePresent(files[def])) return { langUsed: def, file: files[def] };
  if (filePresent(files.eng)) return { langUsed: "eng", file: files.eng };

  const exist = Object.keys(files).filter((k) => filePresent(files[k]));
  const first = pickFirstLex(exist);
  if (first && filePresent(files[first])) return { langUsed: first, file: files[first] };

  return { langUsed: want || def || "eng", file: {} };
}

async function persistPdf(tempPath, docId) {
  const p = String(tempPath || "").trim();
  if (!p) return "";
  if (p.indexOf(wx.env.USER_DATA_PATH) === 0) return p;

  const fs = wx.getFileSystemManager();
  const dir = `${wx.env.USER_DATA_PATH}/admin_safety_pdfs/${docId}`;
  try {
    await new Promise((resolve) => fs.mkdir({ dirPath: dir, recursive: true, complete: resolve }));
  } catch (_) {}

  const dst = `${dir}/v_${Date.now()}.pdf`;

  try {
    const saved = await new Promise((resolve, reject) => {
      fs.saveFile({
        tempFilePath: p,
        filePath: dst,
        success: (res) => resolve(res.savedFilePath || dst),
        fail: reject
      });
    });
    return String(saved || dst);
  } catch (_) {
    return p;
  }
}

async function hashFile(localPath) {
  const p = String(localPath || "").trim();
  if (!p) return "";
  try {
    const fs = wx.getFileSystemManager();
    const ab = await new Promise((resolve, reject) => {
      fs.readFile({ filePath: p, success: (r) => resolve(r.data), fail: reject });
    });
    const u8 = new Uint8Array(ab);
    let h = 0x811c9dc5;
    for (let i = 0; i < u8.length; i++) {
      h ^= u8[i];
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return ("00000000" + h.toString(16)).slice(-8);
  } catch (_) {
    return "";
  }
}

/**
 * real：將 PDF 上傳到微信雲存儲，保存永久 fileId
 * fake / 本地：localPath 仍會保留在前端資料裡作為 fallback
 */
async function uploadPdfToCloud(localPath, docId, lang) {
  const p = String(localPath || "").trim();
  if (!p) throw new Error("Missing pdf path");

  const safeDocId = String(docId || "doc").replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeLang = String(lang || "eng").replace(/[^a-zA-Z0-9_-]/g, "_");
  const ts = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);

  const cloudPath = `admin/safety_rules/${safeDocId}/${ts}_${safeLang}_${rand}.pdf`;

  const res = await wx.cloud.uploadFile({
    cloudPath,
    filePath: p
  });

  const fileId = String((res && res.fileID) || "").trim();
  if (!fileId) throw new Error("Upload PDF failed");

  return { fileId, cloudPath };
}

async function getFreshTempFileURL(fileId) {
  const id = String(fileId || "").trim();
  if (!id) throw new Error("Missing fileId");

  const res = await wx.cloud.getTempFileURL({
    fileList: [id]
  });

  const list = (res && res.fileList) || [];
  const url = String((list[0] && (list[0].tempFileURL || list[0].tempFileUrl)) || "").trim();
  if (!url) throw new Error("No temp url for PDF");
  return url;
}

async function statFileSize(filePath) {
  const p = String(filePath || "").trim();
  if (!p) return 0;

  try {
    const fs = wx.getFileSystemManager();
    const st = await new Promise((resolve, reject) => {
      fs.stat({
        path: p,
        success: resolve,
        fail: reject
      });
    });

    return Number((st && (st.size || (st.stats && st.stats.size))) || 0);
  } catch (_) {
    return 0;
  }
}

async function openPdfByTempUrl(tempUrl) {
  const url = String(tempUrl || "").trim();
  if (!url) throw new Error("No PDF url");

  const dl = await new Promise((resolve, reject) => {
    wx.downloadFile({
      url,
      success: resolve,
      fail: reject
    });
  });

  const statusCode = Number(dl && dl.statusCode);
  const tempFilePath = String((dl && dl.tempFilePath) || "").trim();

  if (statusCode && statusCode !== 200) {
    throw new Error(`Download failed (${statusCode})`);
  }
  if (!tempFilePath) throw new Error("Download failed");

  const size = await statFileSize(tempFilePath);
  if (size > 0 && size < 500) {
    throw new Error(`PDF invalid (${size} bytes)`);
  }

  await new Promise((resolve, reject) => {
    wx.openDocument({
      filePath: tempFilePath,
      fileType: "pdf",
      showMenu: true,
      success: resolve,
      fail: reject
    });
  });
}

async function openPdfByLocalPath(localPath) {
  const p = String(localPath || "").trim();
  if (!p) throw new Error("Missing path");

  await new Promise((resolve, reject) => {
    wx.openDocument({
      filePath: p,
      fileType: "pdf",
      showMenu: true,
      success: resolve,
      fail: reject
    });
  });
}

function buildContentLangOptions() {
  const opts = (getContentLangOptions && getContentLangOptions()) || [];
  const cleaned = opts
    .map((x) => ({ code: String(x.code || "").trim(), label: String(x.label || "").trim() }))
    .filter((x) => x.code);

  return cleaned.length ? cleaned : [{ code: "eng", label: "English" }];
}

function labelOfLang(opts, code) {
  const c = String(code || "").trim();
  const hit = (opts || []).find((x) => x.code === c);
  return hit ? `${hit.label} (${c})` : c;
}

function safeGetStorage(key, fallback) {
  try {
    const v = wx.getStorageSync(key);
    return v ? v : fallback;
  } catch (_) {
    return fallback;
  }
}

function safeSetStorage(key, value) {
  try {
    wx.setStorageSync(key, value);
  } catch (_) {}
}

function moveInArray(arr, from, to) {
  const a = (arr || []).slice();
  if (from < 0 || to < 0 || from >= a.length || to >= a.length) return a;
  const x = a.splice(from, 1)[0];
  a.splice(to, 0, x);
  return a;
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_safety_rules"),
    common: buildI18n("common"),
    contentLangOptions: buildContentLangOptions(),

    role: "logistics",
    loading: false,

    showArchivedDocs: false,

    serverDocsRaw: [],
    serverVersionsByDocRaw: {},
    serverPublishRaw: [],

    docs: [],
    draftPublish: [],
    dirty: false,
    publishing: false,

    // ✅ reorder mode flags
    reorderPublish: false,
    reorderDocs: false,
    reorderVersions: false,

    // reorder backups
    reorderPublishBackup: [],
    reorderDocsBackup: [],

    // ✅ header more sheets
    publishHeaderMoreOpen: false,
    docsHeaderMoreOpen: false,
    versionsHeaderMoreOpen: false,

    // create doc
    newAdminTitle: "",
    createDocOpen: false,
    creatingDoc: false,
    createDocCanSubmit: false,

    publishMoreOpen: false,
    publishMoreDocId: "",

    docMoreOpen: false,
    docMoreDocId: "",
    docMoreArchiveDisabled: false,
    docMoreIsArchived: false,
    docMoreArchiveText: "",

    manageOpen: false,
    manageDocId: "",
    manageTitle: "",

    editAdminTitle: "",
    showArchivedVersions: false,
    manageVersions: [],

    // create version modal
    createVerOpen: false,
    createVerCanSubmit: false,
    newVersionName: "",
    pickedFilesByLang: {},
    pickedTitlesByLang: {},
    pickedLangSummary: [],
    pickedLangCount: 0,
    defaultLangPick: "",
    defaultLangPickerLabels: [],
    defaultLangPickerIndex: 0,
    creatingVer: false,

    verMoreOpen: false,
    verMoreVersionId: "",
    verMoreArchiveDisabled: false,

    renameOpen: false,
    renameVersionId: "",
    renameValue: "",
    renaming: false,

    chooseVerOpen: false,
    chooseVerDocId: "",
    chooseVerDocTitle: "",
    chooseVerShowArchived: false,
    chooseVerList: [],
    chooseVerSelectedId: "",

    // edit version files
    editVerOpen: false,
    editVerVersionId: "",
    editVerTitle: "",
    editVerVersionIdText: "",
    editVerDefaultLang: "",
    editVerDefaultLabel: "",
    editVerLangRows: [],
    editVerOnlyOneFile: false,

    // edit version files more
    editVerMoreOpen: false,
    editVerMoreLang: "",
    editVerMoreHasFile: false,
    editVerMoreCanDelete: false,
    editVerMoreCanSetDefault: false,

    // preview lang picker
    langPickOpen: false,
    langPickList: [],
    langPickCtx: null,

    // edit title per language
    editLangTitleOpen: false,
    editLangTitleLang: "",
    editLangTitleLabel: "",
    editLangTitleValue: "",
    editLangTitleSaving: false
  },

  async onShow() {
    this.setData({
      i18n: buildI18n("admin_safety_rules"),
      common: buildI18n("common"),
      contentLangOptions: buildContentLangOptions()
    });
    await this.load();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.setData({
      i18n: buildI18n("admin_safety_rules"),
      common: buildI18n("common"),
      contentLangOptions: buildContentLangOptions()
    });
  },

  onLogout() {},

  async setRole(e) {
    const role = String(e.currentTarget.dataset.role || "").trim();
    if (!role || role === this.data.role) return;

    this.setData({
      role,
      showArchivedDocs: false,
      showArchivedVersions: false,

      // ✅ leave reorder modes
      reorderPublish: false,
      reorderDocs: false,
      reorderVersions: false,

      publishHeaderMoreOpen: false,
      docsHeaderMoreOpen: false,
      versionsHeaderMoreOpen: false,

      publishMoreOpen: false,
      docMoreOpen: false,
      manageOpen: false,
      editVerOpen: false,
      langPickOpen: false,
      chooseVerOpen: false,
      createVerOpen: false
    });

    await this.load();
  },

  async onToggleArchivedDocs(e) {
    this.setData({ showArchivedDocs: !!(e && e.detail && e.detail.value) });
    await this.load();
  },

  storageKeyVersionsOrder(docId) {
    return `${VERSIONS_ORDER_KEY_PREFIX}${String(docId || "")}`;
  },

  async load() {
    this.setData({ loading: true });
    try {
      const res = await callFunction({
        name: "adminSafetyDocsList",
        data: { role: this.data.role, includeArchived: this.data.showArchivedDocs }
      });

      const docsRaw = Array.isArray(res && res.docs) ? res.docs : [];
      const versionsByDocRaw = (res && res.versionsByDoc) || {};
      const publishRaw = Array.isArray(res && res.publish) ? res.publish : [];

      this.setData({
        serverDocsRaw: docsRaw,
        serverVersionsByDocRaw: versionsByDocRaw,
        serverPublishRaw: publishRaw
      });

      const draft = this.buildDraftPublishFromServer(publishRaw, docsRaw, versionsByDocRaw);
      const docs = this.buildDocsLibrary(docsRaw, draft);

      this.setData({
        draftPublish: draft,
        docs,
        dirty: false
      });
    } catch (e) {
      wx.showToast({ title: (e && e.message) || this.data.i18n.toastLoadFail, icon: "none" });
      this.setData({
        serverDocsRaw: [],
        serverVersionsByDocRaw: {},
        serverPublishRaw: [],
        docs: [],
        draftPublish: [],
        dirty: false
      });
    } finally {
      this.setData({ loading: false, publishing: false });
    }
  },

  buildDraftPublishFromServer(publishRaw, docsRaw, versionsByDocRaw) {
    const base = normalizePublishList(publishRaw);
    const uiLang = String(getUiLang() || "").trim() || "eng";

    return base
      .map((p) => {
        const doc = docsRaw.find((d) => d && d._id === p.docId);
        const vers = versionsByDocRaw[p.docId] || [];
        const ver = vers.find((v) => v && v._id === p.versionId);

        const picked = pickFileForDisplay((ver && ver.filesByLang) || {}, (ver && ver.defaultLang) || "", uiLang);
        const f = picked.file || {};

        return {
          docId: p.docId,
          versionId: p.versionId,
          order: Number(p.order || 0),

          adminTitle: String((doc && doc.adminTitle) || ""),

          versionName: String((ver && ver.versionName) || ""),
          defaultLang: String((ver && ver.defaultLang) || ""),

          filesByLang: (ver && ver.filesByLang) || {},
          titleByLang: (ver && ver.titleByLang) || {},

          fileName: String((f && f.fileName) || ""),
          fileHash: String((f && f.fileHash) || ""),
          localPath: String((f && f.localPath) || "")
        };
      })
      .filter((x) => x && x.docId && x.versionId);
  },

  buildDocsLibrary(docsRaw, draftPublish) {
    const appliedSet = new Set((draftPublish || []).map((x) => String(x.docId)));
  
    const arr = (Array.isArray(docsRaw) ? docsRaw : []).map((d, i) => ({
      _id: String(d && d._id || ""),
      adminTitle: String(d && d.adminTitle || ""),
      isArchived: !!(d && d.isArchived),
      applied: appliedSet.has(String(d && d._id || "")),
      order: Number(d && d.order || 0),
      _fallbackIdx: i
    }));
  
    arr.sort((a, b) => {
      const ao = Number(a.order || 0);
      const bo = Number(b.order || 0);
  
      // 已有 server order 的排前面
      const aHas = ao > 0;
      const bHas = bo > 0;
      if (aHas && bHas) return (ao - bo) || (a._id > b._id ? 1 : -1);
      if (aHas) return -1;
      if (bHas) return 1;
  
      // 舊資料尚未有 order 時，退回原始順序，避免排序跳動
      return a._fallbackIdx - b._fallbackIdx;
    });
  
    return arr.map(({ _fallbackIdx, ...rest }) => rest);
  },

  recomputeDirty(nextDraft) {
    const server = normalizePublishList(this.data.serverPublishRaw || []);
    const draft = normalizePublishList(nextDraft || []);
    this.setData({ dirty: !samePublish(server, draft) });
  },

  async openPdfFileObj(fileObj) {
    const f = fileObj || {};
    const fileId = String(f.fileId || "").trim();
    const localPath = String(f.localPath || "").trim();

    if (fileId) {
      const tempUrl = await getFreshTempFileURL(fileId);
      await openPdfByTempUrl(tempUrl);
      return;
    }

    if (localPath) {
      await openPdfByLocalPath(localPath);
      return;
    }

    throw new Error(this.data.i18n.toastNoPdf || "No PDF");
  },

  buildLangPickListFromFiles(filesByLang, titleByLang) {
    const opts = this.data.contentLangOptions || [];
    const files = filesByLang || {};
    const titles = titleByLang || {};
    return opts
      .filter((o) => filePresent(files[o.code]))
      .map((o) => ({
        code: o.code,
        label: o.label,
        title: String(titles[o.code] || "").trim()
      }));
  },

  openLangPick(ctx, filesByLang, titleByLang) {
    const list = this.buildLangPickListFromFiles(filesByLang, titleByLang);
    if (!list.length) {
      wx.showToast({ title: this.data.i18n.toastNoPdf, icon: "none" });
      return;
    }
    this.setData({ langPickOpen: true, langPickList: list, langPickCtx: ctx });
  },

  closeLangPick() {
    this.setData({ langPickOpen: false, langPickList: [], langPickCtx: null });
  },

  async confirmLangPick(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    const ctx = this.data.langPickCtx;
    this.closeLangPick();
    if (!lang || !ctx) return;

    try {
      if (ctx.type === "published") {
        const item = (this.data.draftPublish || []).find((x) => x && x.docId === ctx.docId);
        if (!item) return;
        const picked = pickFileForDisplay(item.filesByLang || {}, item.defaultLang || "", lang);
        await this.openPdfFileObj(picked.file || {});
        return;
      }

      if (ctx.type === "chooseVer") {
        const item = (this.data.chooseVerList || []).find((x) => x && x._id === ctx.versionId);
        if (!item) return;
        const picked = pickFileForDisplay(item.filesByLang || {}, item.defaultLang || "", lang);
        await this.openPdfFileObj(picked.file || {});
        return;
      }

      if (ctx.type === "manageVer") {
        const item = (this.data.manageVersions || []).find((x) => x && x._id === ctx.versionId);
        if (!item) return;
        const picked = pickFileForDisplay(item.filesByLang || {}, item.defaultLang || "", lang);
        await this.openPdfFileObj(picked.file || {});
        return;
      }
    } catch (_) {
      wx.showToast({ title: this.data.i18n.toastOpenFail, icon: "none" });
    }
  },

  /* ========= Published header more / reorder ========= */

  openPublishHeaderMore() {
    this.setData({ publishHeaderMoreOpen: true });
  },
  closePublishHeaderMore() {
    this.setData({ publishHeaderMoreOpen: false });
  },
  startReorderPublish() {
    this.closePublishHeaderMore();
    this.setData({
      reorderPublish: true,
      reorderPublishBackup: JSON.parse(JSON.stringify(this.data.draftPublish || [])),
      // avoid other modal sheets
      publishMoreOpen: false,
      docMoreOpen: false
    });
  },
  doneReorderPublish() {
    this.setData({
      reorderPublish: false,
      reorderPublishBackup: []
    });
  },
  cancelReorderPublish() {
    const backup = JSON.parse(JSON.stringify(this.data.reorderPublishBackup || []));
    this.setData({
      draftPublish: backup,
      reorderPublish: false,
      reorderPublishBackup: []
    });
    this.recomputeDirty(backup);
  },

  renumberPublishOrders(list) {
    const arr = (list || []).slice();
    for (let i = 0; i < arr.length; i++) arr[i].order = (i + 1) * 10;
    return arr;
  },

  movePublishItem(e) {
    const docId = String(e.currentTarget.dataset.docid || "").trim();
    const dir = String(e.currentTarget.dataset.dir || "").trim(); // up/down
    if (!docId || !dir) return;

    const arr = (this.data.draftPublish || []).slice().sort((a, b) => (a.order - b.order) || (a.docId > b.docId ? 1 : -1));
    const idx = arr.findIndex((x) => x && x.docId === docId);
    if (idx < 0) return;

    const to = dir === "up" ? idx - 1 : idx + 1;
    if (to < 0 || to >= arr.length) return;

    const moved = moveInArray(arr, idx, to);
    const next = this.renumberPublishOrders(moved);

    this.setData({ draftPublish: next });
    this.recomputeDirty(next);
  },

  previewPublished(e) {
    if (this.data.reorderPublish) return;
    const docId = String(e.currentTarget.dataset.docid || "").trim();
    const item = (this.data.draftPublish || []).find((x) => x && x.docId === docId);
    if (!item) return;
    this.openLangPick({ type: "published", docId }, item.filesByLang || {}, item.titleByLang || {});
  },

  openPublishMore(e) {
    if (this.data.reorderPublish) return;
    const docId = String(e.currentTarget.dataset.docid || "").trim();
    if (!docId) return;
    this.setData({ publishMoreOpen: true, publishMoreDocId: docId });
  },

  closePublishMore() {
    this.setData({ publishMoreOpen: false, publishMoreDocId: "" });
  },

  async onPublishMoreAct(e) {
    const act = String(e.currentTarget.dataset.act || "").trim();
    const docId = this.data.publishMoreDocId;
    this.closePublishMore();
    if (!docId) return;

    if (act === "withdraw") {
      const next = (this.data.draftPublish || []).filter((x) => x && x.docId !== docId);
      const ren = this.renumberPublishOrders(next);
      const docs = (this.data.docs || []).map((d) => (d._id === docId ? { ...d, applied: false } : d));
      this.setData({ draftPublish: ren, docs });
      this.recomputeDirty(ren);
      return;
    }

    if (act === "versions") {
      await this.openChooseVersion(docId);
      return;
    }
  },

  /* ========= Docs header more / reorder ========= */

  openDocsHeaderMore() {
    this.setData({ docsHeaderMoreOpen: true });
  },
  closeDocsHeaderMore() {
    this.setData({ docsHeaderMoreOpen: false });
  },
  startReorderDocs() {
    this.closeDocsHeaderMore();
    this.setData({
      reorderDocs: true,
      reorderDocsBackup: JSON.parse(JSON.stringify(this.data.docs || [])),
      publishMoreOpen: false,
      docMoreOpen: false
    });
  },
  async doneReorderDocs() {
    const ids = (this.data.docs || []).map((d) => String(d._id)).filter(Boolean);

    this.setData({ reorderDocs: false });

    try {
      await callFunction({
        name: "adminSafetyDocsReorder",
        data: {
          role: this.data.role,
          orders: ids.map((docId, idx) => ({
            docId,
            order: (idx + 1) * 10
          }))
        }
      });

      this.setData({ reorderDocsBackup: [] });
      await this.load();
    } catch (e) {
      wx.showToast({
        title: (e && e.message) || this.data.i18n.toastSaveFail,
        icon: "none"
      });
      this.setData({ reorderDocsBackup: [] });
      await this.load();
    }
  },
  cancelReorderDocs() {
    const backup = JSON.parse(JSON.stringify(this.data.reorderDocsBackup || []));
    this.setData({
      docs: backup,
      reorderDocs: false,
      reorderDocsBackup: []
    });
  },

  moveDocItem(e) {
    const docId = String(e.currentTarget.dataset.docid || "").trim();
    const dir = String(e.currentTarget.dataset.dir || "").trim(); // up/down
    if (!docId || !dir) return;

    const arr = (this.data.docs || []).slice();
    const idx = arr.findIndex((x) => x && x._id === docId);
    if (idx < 0) return;

    const to = dir === "up" ? idx - 1 : idx + 1;
    if (to < 0 || to >= arr.length) return;

    const moved = moveInArray(arr, idx, to);
    this.setData({ docs: moved });
  },

  /* ========= Docs actions ========= */

  toggleApply(e) {
    if (this.data.reorderDocs) return;

    const docId = String(e.currentTarget.dataset.docid || "").trim();
    if (!docId) return;

    const doc = (this.data.docs || []).find((d) => d && d._id === docId);
    if (!doc || doc.isArchived || doc.applied) return;

    const versionsByDoc = this.data.serverVersionsByDocRaw || {};
    const vers = (versionsByDoc[docId] || []).slice().sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    const latest = vers.find((v) => v && !v.isArchived);
    if (!latest) {
      wx.showToast({ title: this.data.i18n.toastNoVersion, icon: "none" });
      return;
    }

    const picked = pickFileForDisplay((latest && latest.filesByLang) || {}, (latest && latest.defaultLang) || "", "eng");
    const f = picked.file || {};

    const order = this.nextOrder();
    const next = (this.data.draftPublish || []).concat([
      {
        docId,
        versionId: latest._id,
        order,

        adminTitle: doc.adminTitle || docId,

        versionName: String(latest.versionName || ""),
        defaultLang: String(latest.defaultLang || ""),
        filesByLang: (latest && latest.filesByLang) || {},
        titleByLang: (latest && latest.titleByLang) || {},

        fileHash: String((f && f.fileHash) || ""),
        localPath: String((f && f.localPath) || "")
      }
    ]);

    next.sort((a, b) => (a.order - b.order) || (a.docId > b.docId ? 1 : -1));
    const ren = this.renumberPublishOrders(next);

    const docs = (this.data.docs || []).map((d) => (d._id === docId ? { ...d, applied: true } : d));

    this.setData({ draftPublish: ren, docs });
    this.recomputeDirty(ren);
  },

  openDocMore(e) {
    if (this.data.reorderDocs) return;

    const docId = String(e.currentTarget.dataset.docid || "").trim();
    if (!docId) return;

    const doc = (this.data.docs || []).find((d) => d && d._id === docId);
    if (!doc) return;

    const applied = (this.data.draftPublish || []).some((x) => x && x.docId === docId);
    const isArchived = !!doc.isArchived;

    this.setData({
      docMoreOpen: true,
      docMoreDocId: docId,
      docMoreArchiveDisabled: applied,
      docMoreIsArchived: isArchived,
      docMoreArchiveText: isArchived ? this.data.i18n.unarchive : this.data.i18n.archive
    });
  },

  closeDocMore() {
    this.setData({
      docMoreOpen: false,
      docMoreDocId: "",
      docMoreArchiveDisabled: false,
      docMoreIsArchived: false,
      docMoreArchiveText: ""
    });
  },

  async onDocMoreAct(e) {
    const act = String(e.currentTarget.dataset.act || "").trim();
    const docId = this.data.docMoreDocId;
    const archiveDisabled = !!this.data.docMoreArchiveDisabled;
    const isArchived = !!this.data.docMoreIsArchived;

    this.closeDocMore();
    if (!docId) return;

    if (act === "manage") {
      this.openDocManage(docId);
      return;
    }

    if (act === "archive") {
      if (archiveDisabled) return;
      await this.setDocArchived(docId, !isArchived);
      return;
    }
  },

  /* ========= Publish / Reset ========= */

  async publish() {
    if (this.data.publishing || !this.data.dirty) return;

    const draft = normalizePublishList(this.data.draftPublish || []);
    this.setData({ publishing: true });
    try {
      await callFunction({
        name: "adminSafetyDocsPublishSet",
        data: {
          role: this.data.role,
          publish: draft.map((x) => ({ docId: x.docId, versionId: x.versionId, order: Number(x.order || 0) }))
        }
      });

      wx.showToast({ title: this.data.i18n.toastPublished, icon: "success" });
      await this.load();
    } catch (e) {
      wx.showToast({ title: (e && e.message) || this.data.i18n.toastPublishFail, icon: "none" });
    } finally {
      this.setData({ publishing: false });
    }
  },

  async resetDraft() {
    await this.load();
  },

  nextOrder() {
    const arr = this.data.draftPublish || [];
    const max = arr.reduce((m, x) => Math.max(m, Number((x && x.order) || 0)), 0);
    return (max || 0) + 10;
  },

  /* ========= Create doc ========= */

  toggleCreateDoc() {
    const open = !this.data.createDocOpen;
    this.setData({
      createDocOpen: open,
      newAdminTitle: open ? (this.data.newAdminTitle || "") : "",
      createDocCanSubmit: open ? !!String(this.data.newAdminTitle || "").trim() : false
    });
  },

  onNewAdminTitle(e) {
    const v = String((e && e.detail && e.detail.value) || "");
    this.setData({ newAdminTitle: v, createDocCanSubmit: !!v.trim() });
  },

  async createDoc() {
    if (this.data.creatingDoc) return;
    const title = String(this.data.newAdminTitle || "").trim();
    if (!title) {
      wx.showToast({ title: this.data.i18n.toastMissingTitle, icon: "none" });
      return;
    }

    this.setData({ creatingDoc: true });
    try {
      await callFunction({ name: "adminSafetyDocCreate", data: { adminTitle: title } });
      wx.showToast({ title: this.data.i18n.toastCreated, icon: "success" });
      this.setData({ newAdminTitle: "", createDocOpen: false, createDocCanSubmit: false });
      await this.load();
    } catch (e) {
      wx.showToast({ title: (e && e.message) || this.data.i18n.toastCreateFail, icon: "none" });
    } finally {
      this.setData({ creatingDoc: false });
    }
  },

  async setDocArchived(docId, archived) {
    const id = String(docId || "").trim();
    if (!id) return;

    try {
      await callFunction({ name: "adminSafetyDocSetArchived", data: { docId: id, archived: !!archived } });
      wx.showToast({ title: archived ? this.data.i18n.toastArchived : this.data.i18n.toastUnarchived, icon: "success" });

      const keepManage = this.data.manageOpen && this.data.manageDocId === id;
      await this.load();
      if (keepManage) this.openDocManage(id);
    } catch (err) {
      wx.showToast({ title: (err && err.message) || this.data.i18n.toastOpFail, icon: "none" });
    }
  },

  /* ========= Manage doc ========= */

  openDocManage(docId) {
    const id = String(docId || "").trim();
    const docsRaw = this.data.serverDocsRaw || [];
    const docRaw = docsRaw.find((d) => d && d._id === id);
    if (!docRaw) return;

    this.setData(
      {
        manageOpen: true,
        manageDocId: id,
        manageTitle: String(docRaw.adminTitle || id),

        editAdminTitle: String(docRaw.adminTitle || ""),
        showArchivedVersions: false,

        // ✅ reset reorder for versions when open manage
        reorderVersions: false,
        versionsHeaderMoreOpen: false,

        createVerOpen: false,
        createVerCanSubmit: false,
        newVersionName: "",
        pickedFilesByLang: {},
        pickedTitlesByLang: {},
        pickedLangSummary: [],
        pickedLangCount: 0,
        defaultLangPick: "",
        defaultLangPickerLabels: [],
        defaultLangPickerIndex: 0,
        creatingVer: false
      },
      () => this.refreshManageVersions()
    );
  },

  closeManage() {
    this.setData({
      manageOpen: false,
      reorderVersions: false,
      versionsHeaderMoreOpen: false
    });
  },
  noop() {},

  refreshManageVersions() {
    const docId = this.data.manageDocId;
    if (!docId) return;

    const versionsByDoc = this.data.serverVersionsByDocRaw || {};
    const all = (versionsByDoc[docId] || []).slice().sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    const filtered = all.filter((v) => (this.data.showArchivedVersions ? true : !v.isArchived));

    const stored = safeGetStorage(this.storageKeyVersionsOrder(docId), []);
    const idxMap = new Map();
    (Array.isArray(stored) ? stored : []).forEach((id, i) => idxMap.set(String(id), i));

    const vers = filtered
      .map((v) => {
        const picked = pickFileForDisplay((v && v.filesByLang) || {}, (v && v.defaultLang) || "", "eng");
        const f = picked.file || {};
        return {
          _id: v._id,
          isArchived: !!v.isArchived,
          versionName: String(v.versionName || ""),
          defaultLang: String(v.defaultLang || ""),
          filesByLang: (v && v.filesByLang) || {},
          titleByLang: (v && v.titleByLang) || {},
          createdAtText: fmtTime(v.created_at || 0),
          fileHash: String((f && f.fileHash) || ""),
          _idx: idxMap.has(String(v._id)) ? idxMap.get(String(v._id)) : 1e9
        };
      })
      .sort((a, b) => (a._idx - b._idx) || (a._id > b._id ? 1 : -1))
      .map(({ _idx, ...rest }) => rest);

    this.setData({ manageVersions: vers });
  },

  onToggleArchivedVersions(e) {
    this.setData({ showArchivedVersions: !!(e && e.detail && e.detail.value) }, () => this.refreshManageVersions());
  },

  onEditAdminTitle(e) {
    this.setData({ editAdminTitle: (e && e.detail && e.detail.value) || "" });
  },

  async saveAdminTitle() {
    const docId = this.data.manageDocId;
    const title = String(this.data.editAdminTitle || "").trim();
    if (!docId || !title) {
      wx.showToast({ title: this.data.i18n.toastMissingTitle, icon: "none" });
      return;
    }
    try {
      await callFunction({ name: "adminSafetyDocRenameTitle", data: { docId, adminTitle: title } });
      wx.showToast({ title: this.data.i18n.toastSaved, icon: "success" });
      await this.load();
      this.openDocManage(docId);
    } catch (e) {
      wx.showToast({ title: (e && e.message) || this.data.i18n.toastSaveFail, icon: "none" });
    }
  },

  /* ========= Versions header more / reorder ========= */

  openVersionsHeaderMore() {
    this.setData({ versionsHeaderMoreOpen: true });
  },
  closeVersionsHeaderMore() {
    this.setData({ versionsHeaderMoreOpen: false });
  },
  startReorderVersions() {
    this.closeVersionsHeaderMore();
    this.setData({ reorderVersions: true });
  },
  doneReorderVersions() {
    const docId = this.data.manageDocId;
    if (docId) {
      const ids = (this.data.manageVersions || []).map((v) => String(v._id));
      safeSetStorage(this.storageKeyVersionsOrder(docId), ids);
    }
    this.setData({ reorderVersions: false });
  },

  moveVersionItem(e) {
    const vid = String(e.currentTarget.dataset.vid || "").trim();
    const dir = String(e.currentTarget.dataset.dir || "").trim(); // up/down
    if (!vid || !dir) return;

    const arr = (this.data.manageVersions || []).slice();
    const idx = arr.findIndex((x) => x && x._id === vid);
    if (idx < 0) return;

    const to = dir === "up" ? idx - 1 : idx + 1;
    if (to < 0 || to >= arr.length) return;

    const moved = moveInArray(arr, idx, to);
    this.setData({ manageVersions: moved });
  },

  /* ========= Version actions ========= */

  previewVersion(e) {
    if (this.data.reorderVersions) return;
    const vid = String(e.currentTarget.dataset.vid || "").trim();
    const v = (this.data.manageVersions || []).find((x) => x && x._id === vid);
    if (!v) return;
    this.openLangPick({ type: "manageVer", versionId: vid }, v.filesByLang || {}, v.titleByLang || {});
  },

  openVersionMore(e) {
    if (this.data.reorderVersions) return;
    const vid = String(e.currentTarget.dataset.vid || "").trim();
    if (!vid) return;

    const docId = this.data.manageDocId;
    const cur = (this.data.draftPublish || []).find((x) => x && x.docId === docId);
    const selectedVersionId = String((cur && cur.versionId) || "");
    this.setData({
      verMoreOpen: true,
      verMoreVersionId: vid,
      verMoreArchiveDisabled: (vid === selectedVersionId)
    });
  },

  closeVerMore() {
    this.setData({ verMoreOpen: false, verMoreVersionId: "", verMoreArchiveDisabled: false });
  },

  /* ========= Choose version ========= */

  async openChooseVersion(docId) {
    const docsRaw = this.data.serverDocsRaw || [];
    const versionsByDoc = this.data.serverVersionsByDocRaw || {};
    const doc = docsRaw.find((d) => d && d._id === docId);

    const chosen = (this.data.draftPublish || []).find((x) => x && x.docId === docId);
    const selectedId = String((chosen && chosen.versionId) || "");

    const all = (versionsByDoc[docId] || []).slice();
    const list = all
      .filter((v) => (this.data.chooseVerShowArchived ? true : !v.isArchived))
      .sort((a, b) => (b.created_at || 0) - (a.created_at || 0))
      .map((v) => {
        const picked = pickFileForDisplay((v && v.filesByLang) || {}, (v && v.defaultLang) || "", "eng");
        const f = picked.file || {};
        return {
          _id: v._id,
          createdAtText: fmtTime(v.created_at || 0),
          isArchived: !!v.isArchived,
          versionName: String(v.versionName || ""),
          defaultLang: String(v.defaultLang || ""),
          fileHash: String((f && f.fileHash) || ""),
          filesByLang: (v && v.filesByLang) || {},
          titleByLang: (v && v.titleByLang) || {}
        };
      });

    this.setData({
      chooseVerOpen: true,
      chooseVerDocId: docId,
      chooseVerDocTitle: String((doc && doc.adminTitle) || docId),
      chooseVerSelectedId: selectedId,
      chooseVerList: list
    });
  },

  closeChooseVer() {
    this.setData({
      chooseVerOpen: false,
      chooseVerDocId: "",
      chooseVerDocTitle: "",
      chooseVerList: [],
      chooseVerSelectedId: ""
    });
  },

  onToggleChooseVerArchived(e) {
    const checked = !!(e && e.detail && e.detail.value);
    this.setData({ chooseVerShowArchived: checked });
    const docId = this.data.chooseVerDocId;
    if (docId) this.openChooseVersion(docId);
  },

  previewChooseVer(e) {
    const vid = String(e.currentTarget.dataset.vid || "").trim();
    const item = (this.data.chooseVerList || []).find((x) => x && x._id === vid);
    if (!item) return;
    this.openLangPick({ type: "chooseVer", versionId: vid }, item.filesByLang || {}, item.titleByLang || {});
  },

  selectChooseVer(e) {
    const vid = String(e.currentTarget.dataset.vid || "").trim();
    if (!vid) return;

    const item = (this.data.chooseVerList || []).find((x) => x && x._id === vid);
    if (!item || item.isArchived) return;

    const docId = this.data.chooseVerDocId;
    const next = (this.data.draftPublish || []).map((p) => {
      if (!p || p.docId !== docId) return p;
      const picked = pickFileForDisplay(item.filesByLang || {}, item.defaultLang || "", "eng");
      const f = picked.file || {};
      return {
        ...p,
        versionId: vid,
        versionName: item.versionName || "",
        defaultLang: item.defaultLang || "",
        filesByLang: item.filesByLang || {},
        titleByLang: item.titleByLang || {},
        fileHash: String((f && f.fileHash) || ""),
        localPath: String((f && f.localPath) || "")
      };
    });

    this.setData({ draftPublish: next, chooseVerSelectedId: vid });
    this.recomputeDirty(next);
  },

  /* ========= Library ========= */

  toggleApply(e) {
    const docId = String(e.currentTarget.dataset.docid || "").trim();
    if (!docId) return;

    const doc = (this.data.docs || []).find((d) => d && d._id === docId);
    if (!doc || doc.isArchived || doc.applied) return;

    const versionsByDoc = this.data.serverVersionsByDocRaw || {};
    const vers = (versionsByDoc[docId] || []).slice().sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    const latest = vers.find((v) => v && !v.isArchived);
    if (!latest) {
      wx.showToast({ title: this.data.i18n.toastNoVersion, icon: "none" });
      return;
    }

    const picked = pickFileForDisplay((latest && latest.filesByLang) || {}, (latest && latest.defaultLang) || "", "eng");
    const f = picked.file || {};

    const order = this.nextOrder();
    const next = (this.data.draftPublish || []).concat([
      {
        docId,
        versionId: latest._id,
        order,

        adminTitle: doc.adminTitle || docId,

        versionName: String(latest.versionName || ""),
        defaultLang: String(latest.defaultLang || ""),
        filesByLang: (latest && latest.filesByLang) || {},
        titleByLang: (latest && latest.titleByLang) || {},

        fileHash: String((f && f.fileHash) || ""),
        localPath: String((f && f.localPath) || "")
      }
    ]);

    next.sort((a, b) => (a.order - b.order) || (a.docId > b.docId ? 1 : -1));

    const docs = (this.data.docs || []).map((d) => (d._id === docId ? { ...d, applied: true } : d));

    this.setData({ draftPublish: next, docs });
    this.recomputeDirty(next);
  },

  nextOrder() {
    const arr = this.data.draftPublish || [];
    const max = arr.reduce((m, x) => Math.max(m, Number((x && x.order) || 0)), 0);
    return (max || 0) + 10;
  },

  openDocMore(e) {
    const docId = String(e.currentTarget.dataset.docid || "").trim();
    if (!docId) return;

    const doc = (this.data.docs || []).find((d) => d && d._id === docId);
    if (!doc) return;

    const applied = (this.data.draftPublish || []).some((x) => x && x.docId === docId);
    const isArchived = !!doc.isArchived;

    this.setData({
      docMoreOpen: true,
      docMoreDocId: docId,
      docMoreArchiveDisabled: applied,
      docMoreIsArchived: isArchived,
      docMoreArchiveText: isArchived ? this.data.i18n.unarchive : this.data.i18n.archive
    });
  },

  closeDocMore() {
    this.setData({
      docMoreOpen: false,
      docMoreDocId: "",
      docMoreArchiveDisabled: false,
      docMoreIsArchived: false,
      docMoreArchiveText: ""
    });
  },

  async onDocMoreAct(e) {
    const act = String(e.currentTarget.dataset.act || "").trim();
    const docId = this.data.docMoreDocId;
    const archiveDisabled = !!this.data.docMoreArchiveDisabled;
    const isArchived = !!this.data.docMoreIsArchived;

    this.closeDocMore();
    if (!docId) return;

    if (act === "manage") {
      this.openDocManage(docId);
      return;
    }

    if (act === "archive") {
      if (archiveDisabled) return;
      await this.setDocArchived(docId, !isArchived);
      return;
    }
  },

  /* ========= Publish / Reset ========= */

  async publish() {
    if (this.data.publishing || !this.data.dirty) return;

    const draft = normalizePublishList(this.data.draftPublish || []);
    this.setData({ publishing: true });
    try {
      await callFunction({
        name: "adminSafetyDocsPublishSet",
        data: {
          role: this.data.role,
          publish: draft.map((x) => ({ docId: x.docId, versionId: x.versionId, order: Number(x.order || 0) }))
        }
      });

      wx.showToast({ title: this.data.i18n.toastPublished, icon: "success" });
      await this.load();
    } catch (e) {
      wx.showToast({ title: (e && e.message) || this.data.i18n.toastPublishFail, icon: "none" });
    } finally {
      // ✅ fix: 不論成功失敗都要放掉 publishing
      this.setData({ publishing: false });
    }
  },

  async resetDraft() {
    await this.load();
  },

  /* ========= Create doc ========= */

  toggleCreateDoc() {
    const open = !this.data.createDocOpen;
    this.setData({
      createDocOpen: open,
      newAdminTitle: open ? (this.data.newAdminTitle || "") : "",
      createDocCanSubmit: open ? !!String(this.data.newAdminTitle || "").trim() : false
    });
  },

  onNewAdminTitle(e) {
    const v = String((e && e.detail && e.detail.value) || "");
    this.setData({ newAdminTitle: v, createDocCanSubmit: !!v.trim() });
  },

  async createDoc() {
    if (this.data.creatingDoc) return;
    const title = String(this.data.newAdminTitle || "").trim();
    if (!title) {
      wx.showToast({ title: this.data.i18n.toastMissingTitle, icon: "none" });
      return;
    }

    this.setData({ creatingDoc: true });
    try {
      await callFunction({ name: "adminSafetyDocCreate", data: { adminTitle: title } });
      wx.showToast({ title: this.data.i18n.toastCreated, icon: "success" });
      this.setData({ newAdminTitle: "", createDocOpen: false, createDocCanSubmit: false });
      await this.load();
    } catch (e) {
      wx.showToast({ title: (e && e.message) || this.data.i18n.toastCreateFail, icon: "none" });
    } finally {
      this.setData({ creatingDoc: false });
    }
  },

  async setDocArchived(docId, archived) {
    const id = String(docId || "").trim();
    if (!id) return;

    try {
      await callFunction({ name: "adminSafetyDocSetArchived", data: { docId: id, archived: !!archived } });
      wx.showToast({ title: archived ? this.data.i18n.toastArchived : this.data.i18n.toastUnarchived, icon: "success" });

      const keepManage = this.data.manageOpen && this.data.manageDocId === id;
      await this.load();
      if (keepManage) this.openDocManage(id);
    } catch (err) {
      wx.showToast({ title: (err && err.message) || this.data.i18n.toastOpFail, icon: "none" });
    }
  },

  /* ========= Manage doc ========= */

  openDocManage(docId) {
    const id = String(docId || "").trim();
    const docsRaw = this.data.serverDocsRaw || [];
    const docRaw = docsRaw.find((d) => d && d._id === id);
    if (!docRaw) return;

    this.setData(
      {
        manageOpen: true,
        manageDocId: id,
        manageTitle: String(docRaw.adminTitle || id),

        editAdminTitle: String(docRaw.adminTitle || ""),
        showArchivedVersions: false,

        createVerOpen: false,
        createVerCanSubmit: false,
        newVersionName: "",
        pickedFilesByLang: {},
        pickedTitlesByLang: {},
        pickedLangSummary: [],
        pickedLangCount: 0,
        defaultLangPick: "",
        defaultLangPickerLabels: [],
        defaultLangPickerIndex: 0,
        creatingVer: false
      },
      () => this.refreshManageVersions()
    );
  },

  closeManage() { this.setData({ manageOpen: false }); },
  noop() {},

  refreshManageVersions() {
    const docId = this.data.manageDocId;
    if (!docId) return;

    const versionsByDoc = this.data.serverVersionsByDocRaw || {};
    const vers = (versionsByDoc[docId] || [])
      .slice()
      .sort((a, b) => (b.created_at || 0) - (a.created_at || 0))
      .filter((v) => (this.data.showArchivedVersions ? true : !v.isArchived))
      .map((v) => {
        const picked = pickFileForDisplay((v && v.filesByLang) || {}, (v && v.defaultLang) || "", "eng");
        const f = picked.file || {};
        return {
          _id: v._id,
          isArchived: !!v.isArchived,
          versionName: String(v.versionName || ""),
          defaultLang: String(v.defaultLang || ""),
          createdAtText: fmtTime(v.created_at || 0),

          filesByLang: (v && v.filesByLang) || {},
          titleByLang: (v && v.titleByLang) || {},

          fileHash: String((f && f.fileHash) || "")
        };
      });

    this.setData({ manageVersions: vers });
  },

  onToggleArchivedVersions(e) {
    this.setData({ showArchivedVersions: !!(e && e.detail && e.detail.value) }, () => this.refreshManageVersions());
  },

  onEditAdminTitle(e) { this.setData({ editAdminTitle: (e && e.detail && e.detail.value) || "" }); },

  async saveAdminTitle() {
    const docId = this.data.manageDocId;
    const title = String(this.data.editAdminTitle || "").trim();
    if (!docId || !title) {
      wx.showToast({ title: this.data.i18n.toastMissingTitle, icon: "none" });
      return;
    }
    try {
      await callFunction({ name: "adminSafetyDocRenameTitle", data: { docId, adminTitle: title } });
      wx.showToast({ title: this.data.i18n.toastSaved, icon: "success" });
      await this.load();
      this.openDocManage(docId);
    } catch (e) {
      wx.showToast({ title: (e && e.message) || this.data.i18n.toastSaveFail, icon: "none" });
    }
  },

  /* ========= Versions ========= */

  previewVersion(e) {
    const vid = String(e.currentTarget.dataset.vid || "").trim();
    const v = (this.data.manageVersions || []).find((x) => x && x._id === vid);
    if (!v) return;
    this.openLangPick({ type: "manageVer", versionId: vid }, v.filesByLang || {}, v.titleByLang || {});
  },

  openVersionMore(e) {
    const vid = String(e.currentTarget.dataset.vid || "").trim();
    if (!vid) return;

    const docId = this.data.manageDocId;
    const cur = (this.data.draftPublish || []).find((x) => x && x.docId === docId);
    const selectedVersionId = String((cur && cur.versionId) || "");
    this.setData({
      verMoreOpen: true,
      verMoreVersionId: vid,
      verMoreArchiveDisabled: (vid === selectedVersionId)
    });
  },

  closeVerMore() {
    this.setData({ verMoreOpen: false, verMoreVersionId: "", verMoreArchiveDisabled: false });
  },

  onVerMoreAct(e) {
    const act = String(e.currentTarget.dataset.act || "").trim();
    const vid = this.data.verMoreVersionId;
    const disableArchive = !!this.data.verMoreArchiveDisabled;
    this.closeVerMore();
    if (!vid) return;

    if (act === "rename") {
      const v = (this.data.manageVersions || []).find((x) => x && x._id === vid);
      this.setData({
        renameOpen: true,
        renameVersionId: vid,
        renameValue: String((v && v.versionName) || "")
      });
      return;
    }

    if (act === "archive") {
      if (disableArchive) return;
      this.archiveVersion(vid);
      return;
    }

    if (act === "editFiles") {
      this.openEditVersionFiles(vid);
      return;
    }
  },

  closeRename() {
    this.setData({ renameOpen: false, renameVersionId: "", renameValue: "", renaming: false });
  },

  onRenameInput(e) {
    this.setData({ renameValue: (e && e.detail && e.detail.value) || "" });
  },

  async confirmRename() {
    if (this.data.renaming) return;
    const versionId = this.data.renameVersionId;
    const name = String(this.data.renameValue || "").trim();
    if (!versionId) return;

    this.setData({ renaming: true });
    try {
      await callFunction({ name: "adminSafetyDocVersionRename", data: { versionId, versionName: name } });
      wx.showToast({ title: this.data.i18n.toastSaved, icon: "success" });
      this.closeRename();
      await this.load();
      if (this.data.manageDocId) this.openDocManage(this.data.manageDocId);
    } catch (e) {
      wx.showToast({ title: (e && e.message) || this.data.i18n.toastSaveFail, icon: "none" });
      this.setData({ renaming: false });
    }
  },

  async archiveVersion(versionId) {
    const vid = String(versionId || "").trim();
    if (!vid) return;

    try {
      await callFunction({ name: "adminSafetyDocVersionSetArchived", data: { versionId: vid, archived: true } });
      wx.showToast({ title: this.data.i18n.toastArchived, icon: "success" });
      await this.load();
      if (this.data.manageDocId) this.openDocManage(this.data.manageDocId);
    } catch (err) {
      wx.showToast({ title: (err && err.message) || this.data.i18n.toastOpFail, icon: "none" });
    }
  },

  /* ========= Create version modal ========= */

  openCreateVersion() {
    this.setData({ createVerOpen: true }, () => this.recomputeCreateVerCanSubmit());
  },

  closeCreateVersion() {
    this.setData({ createVerOpen: false });
  },

  recomputeCreateVerCanSubmit() {
    const map = this.data.pickedFilesByLang || {};
    const langs = Object.keys(map).filter((k) => map[k] && map[k].tempPath);
    if (!langs.length) return this.setData({ createVerCanSubmit: false });

    const titles = this.data.pickedTitlesByLang || {};
    for (const lang of langs) {
      if (!String(titles[lang] || "").trim()) return this.setData({ createVerCanSubmit: false });
    }
    this.setData({ createVerCanSubmit: true });
  },

  onNewVersionName(e) {
    this.setData({ newVersionName: (e && e.detail && e.detail.value) || "" });
  },

  onPickedTitleInput(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    const v = String((e && e.detail && e.detail.value) || "");
    if (!lang) return;
    const next = { ...(this.data.pickedTitlesByLang || {}) };
    next[lang] = v;
    this.setData({ pickedTitlesByLang: next }, () => this.recomputeCreateVerCanSubmit());
  },

  async pickPdfForLang(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    if (!lang) return;

    try {
      const chooseRes = await new Promise((resolve, reject) => {
        wx.chooseMessageFile({
          count: 1,
          type: "file",
          extension: ["pdf"],
          success: resolve,
          fail: reject
        });
      });

      const file = chooseRes && chooseRes.tempFiles && chooseRes.tempFiles[0];
      if (!file || !file.path) return;

      const name = String(file.name || "file.pdf");
      const size = Number(file.size || 0);
      if (size > 10 * 1024 * 1024) {
        wx.showToast({ title: this.data.i18n.toastFileTooLarge, icon: "none" });
        return;
      }

      const next = { ...(this.data.pickedFilesByLang || {}) };
      next[lang] = { tempPath: file.path, name };

      let def = String(this.data.defaultLangPick || "").trim();
      if (!def) def = lang;

      this.setData({ pickedFilesByLang: next, defaultLangPick: def }, () => {
        this.refreshPickedSummaryAndPicker();
        this.recomputeCreateVerCanSubmit();
      });
    } catch (err) {
      const msg = (err && (err.errMsg || err.message)) || "";
      if (msg.includes("cancel")) return;
      wx.showToast({ title: this.data.i18n.toastChooseFail, icon: "none" });
    }
  },

  refreshPickedSummaryAndPicker() {
    const opts = this.data.contentLangOptions || [];
    const map = this.data.pickedFilesByLang || {};

    const langs = Object.keys(map).filter((k) => map[k] && map[k].tempPath);
    const pickedLangCount = langs.length;

    const summary = langs.map((lang) => {
      const o = opts.find((x) => x.code === lang);
      return { lang, label: (o && o.label) || lang, fileName: String((map[lang] && map[lang].name) || "") };
    });

    const labels = langs.map((lang) => labelOfLang(opts, lang));

    const def = String(this.data.defaultLangPick || "").trim();
    let idx = Math.max(0, langs.indexOf(def));
    if (idx < 0) idx = 0;

    this.setData({
      pickedLangSummary: summary,
      pickedLangCount,
      defaultLangPickerLabels: labels,
      defaultLangPickerIndex: idx
    });
  },

  onDefaultLangPick(e) {
    const idx = Number((e && e.detail && e.detail.value) || 0);
    const map = this.data.pickedFilesByLang || {};
    const langs = Object.keys(map).filter((k) => map[k] && map[k].tempPath).sort((a, b) => (a > b ? 1 : -1));

    const picked = langs[idx] || langs[0] || "";
    if (!picked) return;

    this.setData({ defaultLangPick: picked, defaultLangPickerIndex: idx });
  },

  async createVersionMultiLang() {
    if (this.data.creatingVer) return;
    const docId = this.data.manageDocId;
    if (!docId) return;

    this.recomputeCreateVerCanSubmit();
    if (!this.data.createVerCanSubmit) {
      wx.showToast({ title: this.data.i18n.toastMissingPdfOrTitle, icon: "none" });
      return;
    }

    const map = this.data.pickedFilesByLang || {};
    const langs = Object.keys(map).filter((k) => map[k] && map[k].tempPath);

    this.setData({ creatingVer: true });
    try {
      const filesByLang = {};
      for (const lang of langs) {
        const temp = String(map[lang].tempPath || "").trim();
        const name = String(map[lang].name || "file.pdf");

        const savedPath = await persistPdf(temp, docId);
        const fileHash = await hashFile(savedPath);
        const uploaded = await uploadPdfToCloud(savedPath, docId, lang);

        filesByLang[lang] = {
          localPath: savedPath,
          fileId: String(uploaded.fileId || ""),
          fileName: name,
          fileHash
        };
      }

      const def = String(this.data.defaultLangPick || "").trim() || langs[0];
      const titles = this.data.pickedTitlesByLang || {};

      await callFunction({
        name: "adminSafetyDocVersionCreate",
        data: {
          docId,
          versionName: String(this.data.newVersionName || "").trim(),
          defaultLang: def,
          filesByLang,
          titleByLang: titles
        }
      });

      wx.showToast({ title: this.data.i18n.toastCreated, icon: "success" });

      this.setData({
        createVerOpen: false,
        createVerCanSubmit: false,
        newVersionName: "",
        pickedFilesByLang: {},
        pickedTitlesByLang: {},
        pickedLangSummary: [],
        pickedLangCount: 0,
        defaultLangPick: "",
        defaultLangPickerLabels: [],
        defaultLangPickerIndex: 0
      });

      await this.load();
      if (docId) this.openDocManage(docId);
    } catch (e) {
      wx.showToast({ title: (e && e.message) || this.data.i18n.toastCreateFail, icon: "none" });
    } finally {
      this.setData({ creatingVer: false });
    }
  },

  /* ========= Edit version files ========= */

  openEditVersionFiles(versionId) {
    const vid = String(versionId || "").trim();
    if (!vid) return;

    const docId = this.data.manageDocId;
    const versionsByDoc = this.data.serverVersionsByDocRaw || {};
    const ver = (versionsByDoc[docId] || []).find((v) => v && v._id === vid);
    if (!ver) return;

    const opts = this.data.contentLangOptions || [];
    const files = (ver && ver.filesByLang) || {};
    const titles = (ver && ver.titleByLang) || {};
    const def = String((ver && ver.defaultLang) || "").trim();

    const existLangs = Object.keys(files).filter((k) => filePresent(files[k]));
    const onlyOne = (existLangs.length <= 1);

    const rows = opts.map((o) => {
      const lang = String(o.code || "").trim();
      const f = files[lang] || {};
      const hasFile = filePresent(f);
      const isDefault = (lang === def && hasFile);

      return {
        lang,
        label: String(o.label || lang),
        hasFile,
        isDefault,

        fileName: String(f.fileName || ""),
        fileHash: String(f.fileHash || ""),
        title: String(titles[lang] || ""),

        canDelete: hasFile && !onlyOne,
        canSetDefault: hasFile && (existLangs.length > 1) && !isDefault
      };
    });

    this.setData({
      editVerOpen: true,
      editVerVersionId: vid,
      editVerTitle: `${this.data.manageTitle || ""}`,
      editVerVersionIdText: vid,
      editVerDefaultLang: def,
      editVerDefaultLabel: labelOfLang(opts, def) || "",
      editVerLangRows: rows,
      editVerOnlyOneFile: onlyOne,

      editVerMoreOpen: false,
      editVerMoreLang: ""
    });
  },

  closeEditVer() {
    this.setData({
      editVerOpen: false,
      editVerVersionId: "",
      editVerTitle: "",
      editVerVersionIdText: "",
      editVerDefaultLang: "",
      editVerDefaultLabel: "",
      editVerLangRows: [],
      editVerOnlyOneFile: false,
      editVerMoreOpen: false
    });
  },

  async editVerPreviewLang(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    const vid = String(this.data.editVerVersionId || "").trim();
    if (!lang || !vid) return;

    const docId = this.data.manageDocId;
    const versionsByDoc = this.data.serverVersionsByDocRaw || {};
    const ver = (versionsByDoc[docId] || []).find((v) => v && v._id === vid);
    if (!ver) return;

    const picked = pickFileForDisplay((ver && ver.filesByLang) || {}, (ver && ver.defaultLang) || "", lang);
    const f = picked.file || {};
    if (!f || (!f.fileId && !f.localPath)) {
      wx.showToast({ title: this.data.i18n.toastNoPdf, icon: "none" });
      return;
    }

    try {
      await this.openPdfFileObj(f);
    } catch (_) {
      wx.showToast({ title: this.data.i18n.toastOpenFail, icon: "none" });
    }
  },

  openEditVerMore(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    if (!lang) return;

    const row = (this.data.editVerLangRows || []).find((x) => x && x.lang === lang);
    if (!row) return;

    this.setData({
      editVerMoreOpen: true,
      editVerMoreLang: lang,
      editVerMoreHasFile: !!row.hasFile,
      editVerMoreCanDelete: !!row.canDelete,
      editVerMoreCanSetDefault: !!row.canSetDefault
    });
  },

  closeEditVerMore() {
    this.setData({
      editVerMoreOpen: false,
      editVerMoreLang: "",
      editVerMoreHasFile: false,
      editVerMoreCanDelete: false,
      editVerMoreCanSetDefault: false
    });
  },

  async onEditVerMoreAct(e) {
    const act = String(e.currentTarget.dataset.act || "").trim();
    const lang = String(this.data.editVerMoreLang || "").trim();
    const vid = String(this.data.editVerVersionId || "").trim();
    this.closeEditVerMore();

    if (!act || !lang || !vid) return;

    if (act === "replace") return this.editVerPickReplace(lang);
    if (act === "setDefault") return this.editVerSetDefault(lang);
    if (act === "editTitle") return this.openEditLangTitle(lang);

    if (act === "delete") {
      const ok = await new Promise((resolve) => {
        wx.showModal({
          title: this.data.i18n.confirmTitle,
          content: `${this.data.i18n.confirmDeletePdfPrefix} ${lang} PDF?`,
          confirmText: this.data.i18n.delete,
          cancelText: this.data.i18n.cancel,
          success: (r) => resolve(!!(r && r.confirm)),
          fail: () => resolve(false)
        });
      });
      if (!ok) return;
      return this.editVerDeleteLang(lang);
    }
  },

  async editVerPickReplace(lang) {
    const vid = String(this.data.editVerVersionId || "").trim();
    if (!lang || !vid) return;

    try {
      const chooseRes = await new Promise((resolve, reject) => {
        wx.chooseMessageFile({
          count: 1,
          type: "file",
          extension: ["pdf"],
          success: resolve,
          fail: reject
        });
      });

      const file = chooseRes && chooseRes.tempFiles && chooseRes.tempFiles[0];
      if (!file || !file.path) return;

      const name = String(file.name || "file.pdf");
      const size = Number(file.size || 0);
      if (size > 10 * 1024 * 1024) {
        wx.showToast({ title: this.data.i18n.toastFileTooLarge, icon: "none" });
        return;
      }

      const docId = this.data.manageDocId;
      const savedPath = await persistPdf(file.path, docId);
      const fileHash = await hashFile(savedPath);
      const uploaded = await uploadPdfToCloud(savedPath, docId, lang);

      await callFunction({
        name: "adminSafetyDocVersionUpsertLangFile",
        data: {
          versionId: vid,
          lang,
          file: {
            localPath: savedPath,
            fileId: String(uploaded.fileId || ""),
            fileName: name,
            fileHash
          }
        }
      });

      wx.showToast({ title: this.data.i18n.toastSaved, icon: "success" });
      await this.load();
      if (this.data.manageDocId) this.openDocManage(this.data.manageDocId);
      this.openEditVersionFiles(vid);
    } catch (err) {
      const msg = (err && (err.errMsg || err.message)) || "";
      if (msg.includes("cancel")) return;
      wx.showToast({ title: msg || this.data.i18n.toastOpFail, icon: "none" });
    }
  },

  async editVerSetDefault(lang) {
    const vid = String(this.data.editVerVersionId || "").trim();
    if (!lang || !vid) return;

    try {
      await callFunction({ name: "adminSafetyDocVersionSetDefaultLang", data: { versionId: vid, defaultLang: lang } });
      wx.showToast({ title: this.data.i18n.toastUpdated, icon: "success" });
      await this.load();
      if (this.data.manageDocId) this.openDocManage(this.data.manageDocId);
      this.openEditVersionFiles(vid);
    } catch (err) {
      wx.showToast({ title: (err && err.message) || this.data.i18n.toastOpFail, icon: "none" });
    }
  },

  async editVerDeleteLang(lang) {
    const vid = String(this.data.editVerVersionId || "").trim();
    if (!lang || !vid) return;

    try {
      await callFunction({ name: "adminSafetyDocVersionDeleteLangFile", data: { versionId: vid, lang } });
      wx.showToast({ title: this.data.i18n.toastDeleted, icon: "success" });
      await this.load();
      if (this.data.manageDocId) this.openDocManage(this.data.manageDocId);
      this.openEditVersionFiles(vid);
    } catch (err) {
      wx.showToast({ title: (err && err.message) || this.data.i18n.toastOpFail, icon: "none" });
    }
  },

  /* ========= Edit title per language ========= */

  openEditLangTitle(lang) {
    const opts = this.data.contentLangOptions || [];
    const row = (this.data.editVerLangRows || []).find((x) => x && x.lang === lang);
    this.setData({
      editLangTitleOpen: true,
      editLangTitleLang: lang,
      editLangTitleLabel: labelOfLang(opts, lang),
      editLangTitleValue: String((row && row.title) || ""),
      editLangTitleSaving: false
    });
  },

  closeEditLangTitle() {
    this.setData({
      editLangTitleOpen: false,
      editLangTitleLang: "",
      editLangTitleLabel: "",
      editLangTitleValue: "",
      editLangTitleSaving: false
    });
  },

  onEditLangTitleInput(e) {
    this.setData({ editLangTitleValue: (e && e.detail && e.detail.value) || "" });
  },

  async saveEditLangTitle() {
    if (this.data.editLangTitleSaving) return;
    const vid = String(this.data.editVerVersionId || "").trim();
    const lang = String(this.data.editLangTitleLang || "").trim();
    const title = String(this.data.editLangTitleValue || "").trim();
    if (!vid || !lang || !title) {
      wx.showToast({ title: this.data.i18n.toastMissingTitle, icon: "none" });
      return;
    }

    this.setData({ editLangTitleSaving: true });
    try {
      await callFunction({ name: "adminSafetyDocVersionSetTitleByLang", data: { versionId: vid, titleByLang: { [lang]: title } } });
      wx.showToast({ title: this.data.i18n.toastSaved, icon: "success" });
      this.closeEditLangTitle();
      await this.load();
      if (this.data.manageDocId) this.openDocManage(this.data.manageDocId);
      this.openEditVersionFiles(vid);
    } catch (e) {
      wx.showToast({ title: (e && e.message) || this.data.i18n.toastSaveFail, icon: "none" });
      this.setData({ editLangTitleSaving: false });
    }
  }
});