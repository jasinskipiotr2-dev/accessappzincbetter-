// miniprogram/pages/admin_safety_rules/admin_safety_rules.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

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

Page({
  data: {
    i18n: buildI18n("admin_safety_rules"),
    common: buildI18n("common"),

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

    newTitle: "",
    newSubtitle: "",
    creatingDoc: false,

    publishMoreOpen: false,
    publishMoreDocId: "",

    docMoreOpen: false,
    docMoreDocId: "",
    docMoreArchiveDisabled: false,
    docMoreIsArchived: false,
    docMoreArchiveText: "Archive",

  manageOpen: false,
    manageDocId: "",
    manageTitle: "",
    manageDocApplied: false,
    manageDocIsArchived: false,
    manageArchiveBtnText: "Archive",

    editTitle: "",
    editSubtitle: "",
    showArchivedVersions: false,
    manageVersions: [],
    pickedPdfTempPath: "",
    pickedPdfName: "",
    newVersionName: "",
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
    chooseVerSelectedId: ""
  },

  async onShow() {
    this.setData({ i18n: buildI18n("admin_safety_rules"), common: buildI18n("common") });
    await this.load();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("admin_safety_rules"), common: buildI18n("common") });
  },

  onLogout() {},

  async setRole(e) {
    const role = String(e.currentTarget.dataset.role || "").trim();
    if (!role || role === this.data.role) return;
    this.setData({
      role,
      showArchivedDocs: false,
      showArchivedVersions: false,
      publishMoreOpen: false,
      docMoreOpen: false,
      manageOpen: false
    });
    await this.load();
  },

  async onToggleArchivedDocs(e) {
    this.setData({ showArchivedDocs: !!(e && e.detail && e.detail.value) });
    await this.load();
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
      wx.showToast({ title: e.message || "Load failed", icon: "none" });
      this.setData({
        serverDocsRaw: [],
        serverVersionsByDocRaw: {},
        serverPublishRaw: [],
        docs: [],
        draftPublish: [],
        dirty: false
      });
    } finally {
      this.setData({ loading: false });
    }
  },

  buildDraftPublishFromServer(publishRaw, docsRaw, versionsByDocRaw) {
    const base = normalizePublishList(publishRaw);
    return base
      .map((p) => {
        const doc = docsRaw.find((d) => d && d._id === p.docId);
        const vers = versionsByDocRaw[p.docId] || [];
        const ver = vers.find((v) => v && v._id === p.versionId);
        const f = ver && ver.filesByLang && ver.filesByLang.eng;

        return {
          docId: p.docId,
          versionId: p.versionId,
          order: Number(p.order || 0),

          title: String((doc && doc.titleByLang && doc.titleByLang.eng) || ""),
          adminSubtitle: String((doc && doc.adminSubtitle) || ""),

          versionName: String((ver && ver.versionName) || ""),
          fileName: String((f && f.fileName) || ""),
          fileHash: String((f && f.fileHash) || ""),
          localPath: String((f && f.localPath) || "")
        };
      })
      .filter((x) => x && x.docId && x.versionId);
  },

  buildDocsLibrary(docsRaw, draftPublish) {
    const appliedSet = new Set((draftPublish || []).map((x) => String(x.docId)));
    return docsRaw.map((d) => ({
      _id: d._id,
      title: String((d.titleByLang && d.titleByLang.eng) || ""),
      adminSubtitle: String(d.adminSubtitle || ""),
      isArchived: !!d.isArchived,
      applied: appliedSet.has(String(d._id))
    }));
  },

  recomputeDirty(nextDraft) {
    const server = normalizePublishList(this.data.serverPublishRaw || []);
    const draft = normalizePublishList(nextDraft || []);
    const dirty = !samePublish(server, draft);
    this.setData({ dirty });
  },

  /* ========= Published ========= */

  async previewPublished(e) {
    const docId = String(e.currentTarget.dataset.docid || "").trim();
    const item = (this.data.draftPublish || []).find((x) => x && x.docId === docId);
    if (!item) return;

    const p = String(item.localPath || "").trim();
    if (!p) {
      wx.showToast({ title: "PDF not available in fake.", icon: "none" });
      return;
    }
    try {
      await new Promise((resolve, reject) => {
        wx.openDocument({ filePath: p, showMenu: true, success: resolve, fail: reject });
      });
    } catch (_) {
      wx.showToast({ title: "Open failed", icon: "none" });
    }
  },

  openPublishMore(e) {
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

    if (act === "remove") {
      const next = (this.data.draftPublish || []).filter((x) => x && x.docId !== docId);
      const docs = (this.data.docs || []).map((d) => (d._id === docId ? { ...d, applied: false } : d));
      this.setData({ draftPublish: next, docs });
      this.recomputeDirty(next);
      return;
    }

    if (act === "versions") {
      await this.openChooseVersion(docId);
      return;
    }
  },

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
        const f = v.filesByLang && v.filesByLang.eng;
        return {
          _id: v._id,
          createdAtText: fmtTime(v.created_at || 0),
          isArchived: !!v.isArchived,
          versionName: String(v.versionName || ""),
          fileName: String((f && f.fileName) || ""),
          fileHash: String((f && f.fileHash) || ""),
          localPath: String((f && f.localPath) || "")
        };
      });

    this.setData({
      chooseVerOpen: true,
      chooseVerDocId: docId,
      chooseVerDocTitle: String((doc && doc.titleByLang && doc.titleByLang.eng) || docId),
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

  async previewChooseVer(e) {
    const vid = String(e.currentTarget.dataset.vid || "").trim();
    const item = (this.data.chooseVerList || []).find((x) => x && x._id === vid);
    if (!item || !item.localPath) return;
    try {
      await new Promise((resolve, reject) => {
        wx.openDocument({ filePath: item.localPath, showMenu: true, success: resolve, fail: reject });
      });
    } catch (_) {
      wx.showToast({ title: "Open failed", icon: "none" });
    }
  },

  selectChooseVer(e) {
    const vid = String(e.currentTarget.dataset.vid || "").trim();
    if (!vid) return;

    const item = (this.data.chooseVerList || []).find((x) => x && x._id === vid);
    if (!item || item.isArchived) return;

    const docId = this.data.chooseVerDocId;
    const next = (this.data.draftPublish || []).map((p) => {
      if (!p || p.docId !== docId) return p;
      return {
        ...p,
        versionId: vid,
        versionName: item.versionName || "",
        fileName: item.fileName || "",
        fileHash: item.fileHash || "",
        localPath: item.localPath || ""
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
    if (!doc || doc.isArchived) return;

    // ✅ 已套用：完全不可操作（避免誤觸）
    if (doc.applied) return;

    const versionsByDoc = this.data.serverVersionsByDocRaw || {};
    const vers = (versionsByDoc[docId] || []).slice().sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    const latest = vers.find((v) => v && !v.isArchived);
    if (!latest) {
      wx.showToast({ title: "No available version", icon: "none" });
      return;
    }

    const f = latest.filesByLang && latest.filesByLang.eng;
    const order = this.nextOrder();

    const next = (this.data.draftPublish || []).concat([
      {
        docId,
        versionId: latest._id,
        order,

        title: doc.title || docId,
        adminSubtitle: doc.adminSubtitle || "",

        versionName: String(latest.versionName || ""),
        fileName: String((f && f.fileName) || ""),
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
      docMoreArchiveText: isArchived ? "Unarchive" : "Archive"
    });
  },

  closeDocMore() {
    this.setData({
      docMoreOpen: false,
      docMoreDocId: "",
      docMoreArchiveDisabled: false,
      docMoreIsArchived: false,
      docMoreArchiveText: "Archive"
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

      wx.showToast({ title: "Published", icon: "success" });
      await this.load();
    } catch (e) {
      wx.showToast({ title: e.message || "Publish failed", icon: "none" });
      this.setData({ publishing: false });
    }
  },

  async resetDraft() {
    const serverPublish = normalizePublishList(this.data.serverPublishRaw || []);
    const affectedDocIds = new Set(serverPublish.map((x) => x.docId));
    const affectedVerIds = new Set(serverPublish.map((x) => x.versionId));
    await this.unarchiveIfNeeded(Array.from(affectedDocIds), Array.from(affectedVerIds));
    await this.load();
  },

  async unarchiveIfNeeded(docIds, verIds) {
    const docsRaw = this.data.serverDocsRaw || [];
    const versionsByDoc = this.data.serverVersionsByDocRaw || {};

    for (const docId of docIds) {
      const d = docsRaw.find((x) => x && x._id === docId);
      if (d && d.isArchived) {
        try {
          await callFunction({ name: "adminSafetyDocSetArchived", data: { docId, archived: false } });
        } catch (_) {}
      }
    }

    for (const vid of verIds) {
      let found = null;
      Object.keys(versionsByDoc).forEach((k) => {
        if (found) return;
        const v = (versionsByDoc[k] || []).find((x) => x && x._id === vid);
        if (v) found = v;
      });

      if (found && found.isArchived) {
        try {
          await callFunction({ name: "adminSafetyDocVersionSetArchived", data: { versionId: vid, archived: false } });
        } catch (_) {}
      }
    }
  },

  /* ========= Create doc ========= */

  onNewTitle(e) { this.setData({ newTitle: (e && e.detail && e.detail.value) || "" }); },
  onNewSubtitle(e) { this.setData({ newSubtitle: (e && e.detail && e.detail.value) || "" }); },

  async createDoc() {
    if (this.data.creatingDoc) return;
    const title = String(this.data.newTitle || "").trim();
    const subtitle = String(this.data.newSubtitle || "").trim();
    if (!title) {
      wx.showToast({ title: "Missing title", icon: "none" });
      return;
    }

    this.setData({ creatingDoc: true });
    try {
      await callFunction({
        name: "adminSafetyDocCreate",
        data: { titleByLang: { eng: title }, adminSubtitle: subtitle }
      });
      wx.showToast({ title: "Created", icon: "success" });
      this.setData({ newTitle: "", newSubtitle: "" });
      await this.load();
    } catch (e) {
      wx.showToast({ title: e.message || "Create failed", icon: "none" });
    } finally {
      this.setData({ creatingDoc: false });
    }
  },

  async setDocArchived(docId, archived) {
    const id = String(docId || "").trim();
    if (!id) return;

    try {
      await callFunction({ name: "adminSafetyDocSetArchived", data: { docId: id, archived: !!archived } });
      wx.showToast({ title: archived ? "Archived" : "Unarchived", icon: "success" });

      const keepManage = this.data.manageOpen && this.data.manageDocId === id;
      await this.load();
      if (keepManage) this.openDocManage(id);
    } catch (err) {
      wx.showToast({ title: err.message || "Operation failed", icon: "none" });
    }
  },

  /* ========= Manage doc ========= */

  openDocManage(docId) {
    const id = String(docId || "").trim();
    const docsRaw = this.data.serverDocsRaw || [];
    const docRaw = docsRaw.find((d) => d && d._id === id);
    if (!docRaw) return;

    const applied = (this.data.draftPublish || []).some((x) => x && x.docId === id);
    const isArchived = !!docRaw.isArchived;

    this.setData(
      {
        manageOpen: true,
        manageDocId: id,
        manageTitle: String((docRaw.titleByLang && docRaw.titleByLang.eng) || id),
        manageDocApplied: applied,
        manageDocIsArchived: isArchived,
        manageArchiveBtnText: isArchived ? "Unarchive document" : "Archive document",
        editTitle: String((docRaw.titleByLang && docRaw.titleByLang.eng) || ""),
        editSubtitle: String(docRaw.adminSubtitle || ""),
        showArchivedVersions: false,
        pickedPdfTempPath: "",
        pickedPdfName: "",
        newVersionName: "",
        creatingVer: false
      },
      () => {
        this.refreshManageVersions();
      }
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
        const f = v.filesByLang && v.filesByLang.eng;
        return {
          _id: v._id,
          isArchived: !!v.isArchived,
          versionName: String(v.versionName || ""),
          createdAtText: fmtTime(v.created_at || 0),
          localPath: String((f && f.localPath) || ""),
          fileName: String((f && f.fileName) || ""),
          fileHash: String((f && f.fileHash) || "")
        };
      });

    this.setData({ manageVersions: vers });
  },

  onToggleArchivedVersions(e) {
    this.setData({ showArchivedVersions: !!(e && e.detail && e.detail.value) }, () => this.refreshManageVersions());
  },

  onEditTitle(e) { this.setData({ editTitle: (e && e.detail && e.detail.value) || "" }); },
  onEditSubtitle(e) { this.setData({ editSubtitle: (e && e.detail && e.detail.value) || "" }); },

  async saveTitle() {
    const docId = this.data.manageDocId;
    const title = String(this.data.editTitle || "").trim();
    if (!docId || !title) {
      wx.showToast({ title: "Missing title", icon: "none" });
      return;
    }
    try {
      await callFunction({ name: "adminSafetyDocRenameTitle", data: { docId, titleByLang: { eng: title } } });
      wx.showToast({ title: "Saved", icon: "success" });
      await this.load();
      this.openDocManage(docId);
    } catch (e) {
      wx.showToast({ title: e.message || "Save failed", icon: "none" });
    }
  },

  async saveSubtitle() {
    const docId = this.data.manageDocId;
    const subtitle = String(this.data.editSubtitle || "").trim();
    if (!docId) return;

    try {
      await callFunction({ name: "adminSafetyDocSetSubtitle", data: { docId, adminSubtitle: subtitle } });
      wx.showToast({ title: "Saved", icon: "success" });
      await this.load();
      this.openDocManage(docId);
    } catch (e) {
      wx.showToast({ title: e.message || "Save failed", icon: "none" });
    }
  },

  async toggleArchiveDocFromManage() {
    const docId = this.data.manageDocId;
    if (!docId) return;
    if (this.data.manageDocApplied) return;
    await this.setDocArchived(docId, !this.data.manageDocIsArchived);
  },

  /* ========= Versions ========= */

  async previewVersion(e) {
    const vid = String(e.currentTarget.dataset.vid || "").trim();
    if (!vid) return;
    const v = (this.data.manageVersions || []).find((x) => x && x._id === vid);
    if (!v || !v.localPath) {
      wx.showToast({ title: "PDF not available", icon: "none" });
      return;
    }
    try {
      await new Promise((resolve, reject) => {
        wx.openDocument({ filePath: v.localPath, showMenu: true, success: resolve, fail: reject });
      });
    } catch (_) {
      wx.showToast({ title: "Open failed", icon: "none" });
    }
  },

  openVersionMore(e) {
    const vid = String(e.currentTarget.dataset.vid || "").trim();
    if (!vid) return;

    const docId = this.data.manageDocId;
    const cur = (this.data.draftPublish || []).find((x) => x && x.docId === docId);
    const selectedVersionId = String((cur && cur.versionId) || "");
    const disableArchive = (vid === selectedVersionId);

    this.setData({
      verMoreOpen: true,
      verMoreVersionId: vid,
      verMoreArchiveDisabled: disableArchive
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
      // ✅ 改用 alias action，避免你目前 dispatcher 沒掛上 adminSafetyDocVersionRename
      await callFunction({
        name: "adminSafetyDocVersionRenameName",
        data: { versionId, versionName: name }
      });
      wx.showToast({ title: "Saved", icon: "success" });
      this.closeRename();
      await this.load();
      if (this.data.manageDocId) this.openDocManage(this.data.manageDocId);
    } catch (e) {
      wx.showToast({ title: e.message || "Save failed", icon: "none" });
      this.setData({ renaming: false });
    }
  },

  async archiveVersion(versionId) {
    const vid = String(versionId || "").trim();
    if (!vid) return;

    try {
      await callFunction({ name: "adminSafetyDocVersionSetArchived", data: { versionId: vid, archived: true } });
      wx.showToast({ title: "Archived", icon: "success" });
      await this.load();
      if (this.data.manageDocId) this.openDocManage(this.data.manageDocId);
    } catch (err) {
      wx.showToast({ title: err.message || "Archive failed", icon: "none" });
    }
  },

  /* ========= Create version ========= */

  onNewVersionName(e) {
    this.setData({ newVersionName: (e && e.detail && e.detail.value) || "" });
  },

  async pickPdf() {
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
        wx.showToast({ title: "File too large (>10MB)", icon: "none" });
        return;
      }

      this.setData({ pickedPdfTempPath: file.path, pickedPdfName: name });
    } catch (e) {
      const msg = (e && (e.errMsg || e.message)) || "";
      if (msg.includes("cancel")) return;
      wx.showToast({ title: "Choose failed", icon: "none" });
    }
  },

  async createVersion() {
    if (this.data.creatingVer) return;
    const docId = this.data.manageDocId;
    if (!docId) return;

    const temp = String(this.data.pickedPdfTempPath || "").trim();
    if (!temp) {
      wx.showToast({ title: "Choose a PDF first", icon: "none" });
      return;
    }

    this.setData({ creatingVer: true });
    try {
      const savedPath = await persistPdf(temp, docId);
      const fileHash = await hashFile(savedPath);

      await callFunction({
        name: "adminSafetyDocVersionCreate",
        data: {
          docId,
          versionName: String(this.data.newVersionName || "").trim(),
          filesByLang: {
            eng: {
              localPath: savedPath,
              fileName: this.data.pickedPdfName || "file.pdf",
              fileHash
            }
          }
        }
      });

      wx.showToast({ title: "Created", icon: "success" });
      this.setData({ pickedPdfTempPath: "", pickedPdfName: "", newVersionName: "" });

      await this.load();
      if (docId) this.openDocManage(docId);
    } catch (e) {
      wx.showToast({ title: e.message || "Create failed", icon: "none" });
    } finally {
      this.setData({ creatingVer: false });
    }
  }
});