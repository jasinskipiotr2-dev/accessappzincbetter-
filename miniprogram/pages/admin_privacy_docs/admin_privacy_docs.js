// miniprogram/pages/admin_privacy_docs/admin_privacy_docs.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getContentLangOptions } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const {
  canUseWxCloudUpload,
  uploadLocalFileToCloud,
  getTempUrlByFileId,
  hashLocalFile,
  openDocumentFile
} = require("../../utils/draft-upload");

const DOC_KEYS = ["terms", "privacy"];
const VERSION_COLLAPSED_COUNT = 5;

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj || null));
}

function fmtTime(ts) {
  const d = new Date(Number(ts || 0));
  if (!Number.isFinite(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function normalizeVersionItem(item, current, activeDocKey) {
  const isPublished = activeDocKey === "terms"
    ? String((current && current.termsVersionId) || "") === String((item && item._id) || "")
    : String((current && current.privacyVersionId) || "") === String((item && item._id) || "");

  return {
    ...item,
    _isPublished: isPublished,
    _isArchived: !!item.isArchived
  };
}

function getFilteredVersionListFromMap(versionsByDoc, docKey, showArchived) {
  const list = (versionsByDoc && versionsByDoc[docKey]) || [];
  if (showArchived) return list;
  return list.filter((x) => !x.isArchived);
}

function pickDefaultEditVersionFromMap(versionsByDoc, docKey, showArchived, preferredId, current) {
  const list = getFilteredVersionListFromMap(versionsByDoc, docKey, showArchived);
  if (!list.length) return { editVersionId: "", editVersion: null };

  let hit = null;

  if (preferredId) {
    hit = list.find((x) => String(x._id) === String(preferredId)) || null;
  }

  if (!hit) {
    const publishedId = docKey === "terms"
      ? String((current && current.termsVersionId) || "")
      : String((current && current.privacyVersionId) || "");

    if (publishedId) {
      hit = list.find((x) => String(x._id) === publishedId) || null;
    }
  }

  if (!hit) {
    hit = list.find((x) => !x.isArchived) || list[0] || null;
  }

  return {
    editVersionId: hit ? hit._id : "",
    editVersion: hit ? deepClone(hit) : null
  };
}

function buildVersionUiState(versionsByDoc, docKey, showArchived, expanded) {
  const list = getFilteredVersionListFromMap(versionsByDoc, docKey, showArchived);
  const hasMoreVersions = list.length > VERSION_COLLAPSED_COUNT;
  const visibleVersions = expanded ? list : list.slice(0, VERSION_COLLAPSED_COUNT);
  return { visibleVersions, hasMoreVersions };
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_privacy_docs"),

    loading: false,
    saving: false,

    langOptions: [],
    activeDocKey: "terms",

    current: {
      termsVersionId: "",
      privacyVersionId: "",
      updated_at: 0
    },

    versionsByDoc: {
      terms: [],
      privacy: []
    },

    visibleVersions: [],
    hasMoreVersions: false,

    editVersionId: "",
    editVersion: null,

    showArchived: false,
    versionListExpanded: false,

    versionMenuOpen: false,
    versionMenuTarget: null,

    langMenuOpen: false,
    langMenuTarget: null
  },

  onLoad() {
    this.setData({
      langOptions: getContentLangOptions()
    });
  },

  async onShow() {
    this.setData({
      i18n: buildI18n("admin_privacy_docs")
    });
    await this.load();
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.setData({
      i18n: buildI18n("admin_privacy_docs")
    });
  },

  rebuildVersionUi(versionsByDoc, current, activeDocKey, showArchived, expanded, preferredVersionId) {
    const picked = pickDefaultEditVersionFromMap(
      versionsByDoc,
      activeDocKey,
      showArchived,
      preferredVersionId,
      current
    );

    const ui = buildVersionUiState(
      versionsByDoc,
      activeDocKey,
      showArchived,
      expanded
    );

    return {
      editVersionId: picked.editVersionId,
      editVersion: picked.editVersion,
      visibleVersions: ui.visibleVersions,
      hasMoreVersions: ui.hasMoreVersions
    };
  },

  async load(preferredVersionId = "") {
    this.setData({ loading: true });

    try {
      const r = await callFunction({ name: "adminPrivacyDocsGet", data: {} });
      const current = (r && r.current) || { termsVersionId: "", privacyVersionId: "", updated_at: 0 };
      const raw = (r && r.versionsByDoc) || { terms: [], privacy: [] };

      const versionsByDoc = {
        terms: (raw.terms || []).map((x) => normalizeVersionItem(x, current, "terms")),
        privacy: (raw.privacy || []).map((x) => normalizeVersionItem(x, current, "privacy"))
      };

      const activeDocKey = DOC_KEYS.includes(this.data.activeDocKey) ? this.data.activeDocKey : "terms";

      const rebuilt = this.rebuildVersionUi(
        versionsByDoc,
        current,
        activeDocKey,
        this.data.showArchived,
        this.data.versionListExpanded,
        preferredVersionId || this.data.editVersionId
      );

      this.setData({
        current,
        versionsByDoc,
        activeDocKey,
        visibleVersions: rebuilt.visibleVersions,
        hasMoreVersions: rebuilt.hasMoreVersions,
        editVersionId: rebuilt.editVersionId,
        editVersion: rebuilt.editVersion,
        versionMenuOpen: false,
        versionMenuTarget: null,
        langMenuOpen: false,
        langMenuTarget: null
      });
    } catch (e) {
      wx.showToast({ title: e.message || this.data.i18n.loadFail, icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },

  switchDoc(e) {
    const docKey = String(e.currentTarget.dataset.docKey || "").trim();
    if (!DOC_KEYS.includes(docKey)) return;

    const rebuilt = this.rebuildVersionUi(
      this.data.versionsByDoc,
      this.data.current,
      docKey,
      this.data.showArchived,
      false,
      ""
    );

    this.setData({
      activeDocKey: docKey,
      versionListExpanded: false,
      visibleVersions: rebuilt.visibleVersions,
      hasMoreVersions: rebuilt.hasMoreVersions,
      editVersionId: rebuilt.editVersionId,
      editVersion: rebuilt.editVersion,
      versionMenuOpen: false,
      versionMenuTarget: null,
      langMenuOpen: false,
      langMenuTarget: null
    });
  },

  selectVersion(e) {
    const versionId = String(e.currentTarget.dataset.versionId || "").trim();

    const rebuilt = this.rebuildVersionUi(
      this.data.versionsByDoc,
      this.data.current,
      this.data.activeDocKey,
      this.data.showArchived,
      this.data.versionListExpanded,
      versionId
    );

    this.setData({
      visibleVersions: rebuilt.visibleVersions,
      hasMoreVersions: rebuilt.hasMoreVersions,
      editVersionId: rebuilt.editVersionId,
      editVersion: rebuilt.editVersion,
      versionMenuOpen: false,
      versionMenuTarget: null
    });
  },

  toggleShowArchived(e) {
    const next = !!(e && e.detail && e.detail.value);

    const rebuilt = this.rebuildVersionUi(
      this.data.versionsByDoc,
      this.data.current,
      this.data.activeDocKey,
      next,
      false,
      this.data.editVersionId
    );

    this.setData({
      showArchived: next,
      versionListExpanded: false,
      visibleVersions: rebuilt.visibleVersions,
      hasMoreVersions: rebuilt.hasMoreVersions,
      editVersionId: rebuilt.editVersionId,
      editVersion: rebuilt.editVersion
    });
  },

  toggleVersionListExpanded() {
    const next = !this.data.versionListExpanded;

    const rebuilt = this.rebuildVersionUi(
      this.data.versionsByDoc,
      this.data.current,
      this.data.activeDocKey,
      this.data.showArchived,
      next,
      this.data.editVersionId
    );

    this.setData({
      versionListExpanded: next,
      visibleVersions: rebuilt.visibleVersions,
      hasMoreVersions: rebuilt.hasMoreVersions
    });
  },

  noop() {},

  async createVersion() {
    try {
      const r = await callFunction({
        name: "adminPrivacyDocVersionCreate",
        data: { docKey: this.data.activeDocKey }
      });

      await this.load(r && r.versionId ? r.versionId : "");
      wx.showToast({ title: this.data.i18n.created, icon: "success" });
    } catch (e) {
      wx.showToast({ title: e.message || this.data.i18n.createFail, icon: "none" });
    }
  },

  openVersionMenu(e) {
    const versionId = String(e.currentTarget.dataset.versionId || "").trim();
    const list = (this.data.versionsByDoc && this.data.versionsByDoc[this.data.activeDocKey]) || [];
    const hit = list.find((x) => String(x._id) === versionId);
    if (!hit) return;

    const isPublished = !!hit._isPublished;

    this.setData({
      versionMenuOpen: true,
      versionMenuTarget: {
        ...deepClone(hit),
        _canPublish: !isPublished,
        _canArchive: !isPublished,
        _canDelete: !isPublished
      },
      langMenuOpen: false,
      langMenuTarget: null
    });
  },

  closeVersionMenu() {
    this.setData({
      versionMenuOpen: false,
      versionMenuTarget: null
    });
  },

  async publishVersionFromMenu() {
    const item = this.data.versionMenuTarget;
    if (!item || !item._id || !item._canPublish) return;

    try {
      await callFunction({
        name: "adminPrivacyDocPublishSet",
        data: {
          docKey: this.data.activeDocKey,
          versionId: item._id
        }
      });

      this.closeVersionMenu();
      await this.load(item._id);
      wx.showToast({ title: this.data.i18n.published, icon: "success" });
    } catch (e) {
      wx.showToast({ title: e.message || this.data.i18n.publishFail, icon: "none" });
    }
  },

  async archiveVersionFromMenu() {
    const item = this.data.versionMenuTarget;
    if (!item || !item._id || !item._canArchive) return;

    try {
      await callFunction({
        name: "adminPrivacyDocVersionSetArchived",
        data: {
          docKey: this.data.activeDocKey,
          versionId: item._id,
          isArchived: !item.isArchived
        }
      });

      this.closeVersionMenu();
      await this.load(this.data.editVersionId);
      wx.showToast({
        title: item.isArchived ? this.data.i18n.unarchived : this.data.i18n.archived,
        icon: "success"
      });
    } catch (e) {
      wx.showToast({ title: e.message || this.data.i18n.archiveFail, icon: "none" });
    }
  },

  async deleteVersionFromMenu() {
    const item = this.data.versionMenuTarget;
    if (!item || !item._id || !item._canDelete) return;

    wx.showModal({
      title: this.data.i18n.deleteConfirmTitle,
      content: this.data.i18n.deleteVersionConfirm,
      confirmText: this.data.i18n.delete,
      cancelText: this.data.i18n.cancel,
      success: async (res) => {
        if (!res.confirm) return;

        try {
          await callFunction({
            name: "adminPrivacyDocVersionDelete",
            data: {
              docKey: this.data.activeDocKey,
              versionId: item._id
            }
          });

          this.closeVersionMenu();
          await this.load("");
          wx.showToast({ title: this.data.i18n.deleted, icon: "success" });
        } catch (e) {
          wx.showToast({ title: e.message || this.data.i18n.deleteFail, icon: "none" });
        }
      }
    });
  },

  openLangMenu(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    const editVersion = this.data.editVersion || {};
    const filesByLang = editVersion.filesByLang || {};
    const file = filesByLang[lang] || null;
    const langOpt = (this.data.langOptions || []).find((x) => String(x.code) === lang) || null;

    const hasFile = !!(file && (file.fileId || file.localPath));
    const isDefault = String(editVersion.defaultLang || "") === lang;

    this.setData({
      langMenuOpen: true,
      langMenuTarget: {
        lang,
        label: langOpt ? langOpt.label : lang,
        hasFile,
        file: deepClone(file),
        isDefault,
        _canSetDefault: hasFile && !isDefault,
        _canDeleteFile: hasFile && !isDefault
      },
      versionMenuOpen: false,
      versionMenuTarget: null
    });
  },

  closeLangMenu() {
    this.setData({
      langMenuOpen: false,
      langMenuTarget: null
    });
  },

  async choosePdfByLang(lang) {
    const editVersion = deepClone(this.data.editVersion || {});
    if (!editVersion || !editVersion._id) {
      wx.showToast({ title: this.data.i18n.noVersion, icon: "none" });
      return;
    }

    wx.chooseMessageFile({
      count: 1,
      type: "file",
      extension: ["pdf"],
      success: async (res) => {
        try {
          const file = (res.tempFiles && res.tempFiles[0]) || null;
          if (!file || !file.path) throw new Error(this.data.i18n.pickFail);

          const localPath = file.path;
          const fileName = file.name || "document.pdf";
          const fileHash = await hashLocalFile(localPath);

          const payload = {
            docKey: this.data.activeDocKey,
            versionId: editVersion._id,
            lang,
            fileName,
            fileHash,
            localPath
          };

          if (canUseWxCloudUpload()) {
            const cloudPath = `privacy_docs/${this.data.activeDocKey}/${editVersion._id}/${lang}/${Date.now()}_${fileName}`;
            const upload = await uploadLocalFileToCloud(localPath, cloudPath);
            payload.fileId = upload.fileID || "";
            payload.cloudPath = cloudPath;
          }

          await callFunction({
            name: "adminPrivacyDocVersionUpsertLangFile",
            data: payload
          });

          this.closeLangMenu();
          await this.load(editVersion._id);
          wx.showToast({ title: this.data.i18n.saved, icon: "success" });
        } catch (err) {
          wx.showToast({ title: err.message || this.data.i18n.pickFail, icon: "none" });
        }
      },
      fail: () => {
        wx.showToast({ title: this.data.i18n.pickFail, icon: "none" });
      }
    });
  },

  async previewPdf(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    const editVersion = this.data.editVersion || {};
    const filesByLang = (editVersion && editVersion.filesByLang) || {};
    const file = filesByLang[lang] || null;
    if (!file || (!file.fileId && !file.localPath)) {
      wx.showToast({ title: this.data.i18n.noAttachment, icon: "none" });
      return;
    }

    try {
      if (file.fileId) {
        const url = await getTempUrlByFileId(file.fileId);
        if (!url) throw new Error(this.data.i18n.openFail);
        await openDocumentFile(url, "pdf");
        return;
      }

      if (file.localPath) {
        await openDocumentFile(file.localPath, "pdf");
      }
    } catch (e2) {
      wx.showToast({ title: e2.message || this.data.i18n.openFail, icon: "none" });
    }
  },

  async setDefaultLangFromMenu() {
    const target = this.data.langMenuTarget;
    const editVersion = this.data.editVersion || {};
    if (!target || !target.lang || !editVersion || !editVersion._id || !target._canSetDefault) return;

    try {
      await callFunction({
        name: "adminPrivacyDocVersionSetDefaultLang",
        data: {
          docKey: this.data.activeDocKey,
          versionId: editVersion._id,
          lang: target.lang
        }
      });

      this.closeLangMenu();
      await this.load(editVersion._id);
      wx.showToast({ title: this.data.i18n.saved, icon: "success" });
    } catch (e) {
      wx.showToast({ title: e.message || this.data.i18n.saveFail, icon: "none" });
    }
  },

  async uploadPdfFromMenu() {
    const target = this.data.langMenuTarget;
    if (!target || !target.lang) return;
    await this.choosePdfByLang(target.lang);
  },

  applyDeleteLangFileLocal(versionId, lang) {
    const versionsByDoc = deepClone(this.data.versionsByDoc || {});
    const list = versionsByDoc[this.data.activeDocKey] || [];

    list.forEach((ver) => {
      if (String(ver._id) !== String(versionId)) return;
      ver.filesByLang = ver.filesByLang || {};
      ver.filesByLang[lang] = null;
    });

    const currentEdit = deepClone(this.data.editVersion || {});
    if (currentEdit && String(currentEdit._id) === String(versionId)) {
      currentEdit.filesByLang = currentEdit.filesByLang || {};
      currentEdit.filesByLang[lang] = null;
    }

    this.setData({
      versionsByDoc,
      editVersion: currentEdit && currentEdit._id ? currentEdit : this.data.editVersion
    });
  },

  async deleteLangFileFromMenu() {
    const target = this.data.langMenuTarget;
    const editVersion = this.data.editVersion || {};
    if (!target || !target.lang || !editVersion || !editVersion._id || !target._canDeleteFile) return;

    try {
      await callFunction({
        name: "adminPrivacyDocVersionDeleteLangFile",
        data: {
          docKey: this.data.activeDocKey,
          versionId: editVersion._id,
          lang: target.lang
        }
      });

      this.applyDeleteLangFileLocal(editVersion._id, target.lang);
      this.closeLangMenu();
      await this.load(editVersion._id);
      wx.showToast({ title: this.data.i18n.deleted, icon: "success" });
    } catch (e) {
      wx.showToast({ title: e.message || this.data.i18n.deleteFail, icon: "none" });
    }
  },

  async saveVersion() {
    const editVersion = deepClone(this.data.editVersion || {});
    if (!editVersion || !editVersion._id) {
      wx.showToast({ title: this.data.i18n.noVersion, icon: "none" });
      return;
    }

    this.setData({ saving: true });
    try {
      await callFunction({
        name: "adminPrivacyDocVersionUpdateContent",
        data: {
          docKey: this.data.activeDocKey,
          versionId: editVersion._id,
          defaultLang: editVersion.defaultLang || ""
        }
      });

      wx.showToast({ title: this.data.i18n.saved, icon: "success" });
      await this.load(editVersion._id);
    } catch (e) {
      wx.showToast({ title: e.message || this.data.i18n.saveFail, icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  formatSwitchText(checked) {
    return checked ? this.data.i18n.on || "On" : this.data.i18n.off || "Off";
  }
});