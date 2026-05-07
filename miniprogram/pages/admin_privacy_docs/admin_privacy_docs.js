// miniprogram/pages/admin_privacy_docs/admin_privacy_docs.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getContentLangOptions } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const {
  canUseWxCloudUpload,
  uploadLocalFileToCloud,
  getTempUrlByFileId,
  hashLocalFile,
  downloadToTempFile,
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

function fileExists(file) {
  return !!(
    file &&
    (
      String(file.fileId || "").trim() ||
      String(file.cloudPath || "").trim() ||
      String(file.localPath || "").trim() ||
      String(file.fileName || "").trim()
    )
  );
}

function simplifyFile(file) {
  if (!fileExists(file)) return null;

  return {
    fileId: String(file.fileId || "").trim(),
    cloudPath: String(file.cloudPath || "").trim(),
    fileName: String(file.fileName || "").trim(),
    fileHash: String(file.fileHash || "").trim(),
    localPath: String(file.localPath || "").trim()
  };
}

function normalizeVersionItem(item) {
  return {
    ...item,
    isArchived: !!item.isArchived,
    hasEverPublished: !!item.hasEverPublished,
    isCurrentPublished: !!item.isCurrentPublished
  };
}

function getFilteredVersionListFromMap(versionsByDoc, docKey, showArchived) {
  const list = (versionsByDoc && versionsByDoc[docKey]) || [];

  if (showArchived) return list;

  return list.filter((x) => !x.isArchived);
}

function getAllVersionListFromMap(versionsByDoc, docKey) {
  return (versionsByDoc && versionsByDoc[docKey]) || [];
}

function pickDefaultEditVersionFromMap(versionsByDoc, docKey, showArchived, preferredId, current) {
  const list = getFilteredVersionListFromMap(versionsByDoc, docKey, showArchived);

  if (!list.length) {
    return { editVersionId: "", editVersion: null };
  }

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

function buildVersionUiState(versionsByDoc, docKey, showArchived, expanded, reorderMode) {
  const list = reorderMode
    ? getAllVersionListFromMap(versionsByDoc, docKey)
    : getFilteredVersionListFromMap(versionsByDoc, docKey, showArchived);

  const hasMoreVersions = !reorderMode && list.length > VERSION_COLLAPSED_COUNT;
  const visibleVersions = reorderMode
    ? list
    : (expanded ? list : list.slice(0, VERSION_COLLAPSED_COUNT));

  return {
    visibleVersions,
    hasMoreVersions
  };
}

function getDraftFileMap(version) {
  return deepClone((version && version.filesByLang) || {});
}

function computePendingFileOps(originalVersion, draftVersion) {
  const out = {};
  const originalFiles = getDraftFileMap(originalVersion);
  const draftFiles = getDraftFileMap(draftVersion);
  const allLangs = new Set([
    ...Object.keys(originalFiles || {}),
    ...Object.keys(draftFiles || {})
  ]);

  Array.from(allLangs).forEach((lang) => {
    const oldFile = simplifyFile(originalFiles[lang]);
    const newFile = simplifyFile(draftFiles[lang]);

    if (!oldFile && !newFile) return;

    if (newFile && newFile.localPath) {
      out[lang] = { type: "upload", file: newFile };
      return;
    }

    if (oldFile && !newFile) {
      out[lang] = { type: "delete" };
      return;
    }

    if (!oldFile && newFile) {
      out[lang] = { type: "upload", file: newFile };
    }
  });

  return out;
}

function computeHasDirty(originalVersion, draftVersion) {
  if (!originalVersion || !draftVersion) return false;
  if (String(originalVersion.defaultLang || "") !== String(draftVersion.defaultLang || "")) return true;

  const ops = computePendingFileOps(originalVersion, draftVersion);
  return Object.keys(ops).length > 0;
}

function buildVersionMenuState(item) {
  const isCurrent = !!item.isCurrentPublished;
  const hasEverPublished = !!item.hasEverPublished;
  const hasAnyFile = versionHasAnyFile(item);

  return {
    ...deepClone(item),
    _canPublish: !isCurrent && !hasEverPublished && hasAnyFile,
    _canArchive: !isCurrent,
    _canDelete: !isCurrent && !hasEverPublished
  };
}

function buildLangMenuState(editVersion, lang, langOptions) {
  const filesByLang = (editVersion && editVersion.filesByLang) || {};
  const file = filesByLang[lang] || null;
  const langOpt = (langOptions || []).find((x) => String(x.code) === String(lang)) || null;

  const hasFile = fileExists(file);
  const isDefault = String(editVersion && editVersion.defaultLang || "") === String(lang);
  const isReadOnly = !!(editVersion && editVersion.hasEverPublished);

  return {
    lang,
    label: langOpt ? langOpt.label : lang,
    hasFile,
    file: deepClone(file),
    isDefault,
    _canUpload: !isReadOnly,
    _canSetDefault: !isReadOnly && hasFile && !isDefault,
    _canDeleteFile: !isReadOnly && hasFile && !isDefault
  };
}

function getPickedFileInfo(file) {
  const localPath = String((file && (file.path || file.tempFilePath)) || "").trim();
  const fileName = String((file && file.name) || "").trim() || (
    localPath ? localPath.split("/").pop() : "document.pdf"
  );

  return {
    localPath,
    fileName
  };
}

function savePickedPdfToDraftLocal(tempPath, fileName) {
  const src = String(tempPath || "").trim();
  const name = String(fileName || "").trim() || "document.pdf";

  if (!src) {
    return Promise.reject(new Error("empty temp path"));
  }

  return Promise.resolve({
    localPath: src,
    fileName: name
  });
}

async function uploadPdfToCloud(localPath, docKey, versionId, lang, fileName) {
  const p = String(localPath || "").trim();

  if (!p) throw new Error("Missing pdf path");

  const safeDocKey = String(docKey || "doc").replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeVersionId = String(versionId || "ver").replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeLang = String(lang || "eng").replace(/[^a-zA-Z0-9_-]/g, "_");
  const finalName = String(fileName || `${safeLang}.pdf`).trim() || `${safeLang}.pdf`;

  if (!canUseWxCloudUpload()) {
    return {
      fileId: "",
      cloudPath: "",
      localOnly: true,
      localPath: p,
      fileName: finalName
    };
  }

  const cloudPath = `admin/privacy_docs/${safeDocKey}/${safeVersionId}/${Date.now()}_${safeLang}_${finalName}`;
  const fileId = await uploadLocalFileToCloud(p, cloudPath);

  return {
    fileId: String(fileId || "").trim(),
    cloudPath,
    localOnly: false,
    localPath: "",
    fileName: finalName
  };
}

function versionHasAnyFile(version) {
  const filesByLang = (version && version.filesByLang) || {};
  return Object.keys(filesByLang).some((lang) => fileExists(filesByLang[lang]));
}

function versionHasNoFile(version) {
  return !versionHasAnyFile(version);
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("admin_privacy_docs"),
    appVersion: APP_VERSION,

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
    originalEditVersion: null,

    showArchived: false,
    versionListExpanded: false,
    reorderMode: false,

    hasDirty: false,

    headerMenuOpen: false,
    versionMenuOpen: false,
    versionMenuTarget: null,

    langMenuOpen: false,
    langMenuTarget: null
  },

  onLoad() {
    this.refreshI18n();
  },

  async onShow() {
    this.refreshI18n();

    if (this._skipNextOnShowReload) {
      this._skipNextOnShowReload = false;
      return;
    }

    await this.load();
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    this.refreshI18n();
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  refreshI18n() {
    this.setData({
      i18n: buildI18n("admin_privacy_docs"),
      appVersion: APP_VERSION,
      langOptions: getContentLangOptions()
    });
  },

  rebuildVersionUi(versionsByDoc, current, activeDocKey, showArchived, expanded, reorderMode, preferredVersionId) {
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
      expanded,
      reorderMode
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
      const r = await callFunction({
        name: "adminPrivacyDocsGet",
        data: {}
      });
      const current = (r && r.current) || { termsVersionId: "", privacyVersionId: "", updated_at: 0 };
      const raw = (r && r.versionsByDoc) || { terms: [], privacy: [] };

      const versionsByDoc = {
        terms: (raw.terms || []).map((x) => normalizeVersionItem(x)),
        privacy: (raw.privacy || []).map((x) => normalizeVersionItem(x))
      };

      const activeDocKey = DOC_KEYS.includes(this.data.activeDocKey) ? this.data.activeDocKey : "terms";

      const rebuilt = this.rebuildVersionUi(
        versionsByDoc,
        current,
        activeDocKey,
        this.data.showArchived,
        this.data.versionListExpanded,
        this.data.reorderMode,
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
        originalEditVersion: rebuilt.editVersion ? deepClone(rebuilt.editVersion) : null,
        hasDirty: false,
        headerMenuOpen: false,
        versionMenuOpen: false,
        versionMenuTarget: null,
        langMenuOpen: false,
        langMenuTarget: null
      });
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.i18n.loadFail,
        icon: "none"
      });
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
      false,
      ""
    );

    this.setData({
      activeDocKey: docKey,
      versionListExpanded: false,
      reorderMode: false,
      visibleVersions: rebuilt.visibleVersions,
      hasMoreVersions: rebuilt.hasMoreVersions,
      editVersionId: rebuilt.editVersionId,
      editVersion: rebuilt.editVersion,
      originalEditVersion: rebuilt.editVersion ? deepClone(rebuilt.editVersion) : null,
      hasDirty: false,
      headerMenuOpen: false,
      versionMenuOpen: false,
      versionMenuTarget: null,
      langMenuOpen: false,
      langMenuTarget: null
    });
  },

  selectVersion(e) {
    if (this.data.reorderMode) return;

    const versionId = String(e.currentTarget.dataset.versionId || "").trim();

    const rebuilt = this.rebuildVersionUi(
      this.data.versionsByDoc,
      this.data.current,
      this.data.activeDocKey,
      this.data.showArchived,
      this.data.versionListExpanded,
      false,
      versionId
    );

    this.setData({
      visibleVersions: rebuilt.visibleVersions,
      hasMoreVersions: rebuilt.hasMoreVersions,
      editVersionId: rebuilt.editVersionId,
      editVersion: rebuilt.editVersion,
      originalEditVersion: rebuilt.editVersion ? deepClone(rebuilt.editVersion) : null,
      hasDirty: false,
      headerMenuOpen: false,
      versionMenuOpen: false,
      versionMenuTarget: null,
      langMenuOpen: false,
      langMenuTarget: null
    });
  },

  toggleShowArchived(e) {
    const next = !!(e && e.detail && e.detail.value);

    if (this.data.reorderMode) return;

    const rebuilt = this.rebuildVersionUi(
      this.data.versionsByDoc,
      this.data.current,
      this.data.activeDocKey,
      next,
      false,
      false,
      this.data.editVersionId
    );

    this.setData({
      showArchived: next,
      versionListExpanded: false,
      visibleVersions: rebuilt.visibleVersions,
      hasMoreVersions: rebuilt.hasMoreVersions,
      editVersionId: rebuilt.editVersionId,
      editVersion: rebuilt.editVersion,
      originalEditVersion: rebuilt.editVersion ? deepClone(rebuilt.editVersion) : null,
      hasDirty: false
    });
  },

  toggleVersionListExpanded() {
    if (this.data.reorderMode) return;

    const next = !this.data.versionListExpanded;

    const rebuilt = this.rebuildVersionUi(
      this.data.versionsByDoc,
      this.data.current,
      this.data.activeDocKey,
      this.data.showArchived,
      next,
      false,
      this.data.editVersionId
    );

    this.setData({
      versionListExpanded: next,
      visibleVersions: rebuilt.visibleVersions,
      hasMoreVersions: rebuilt.hasMoreVersions
    });
  },

  noop() {},

  openHeaderMenu() {
    if (this.data.reorderMode) return;

    this.setData({
      headerMenuOpen: true,
      versionMenuOpen: false,
      langMenuOpen: false
    });
  },

  closeHeaderMenu() {
    this.setData({ headerMenuOpen: false });
  },

  beginReorderMode() {
    const ui = buildVersionUiState(
      this.data.versionsByDoc,
      this.data.activeDocKey,
      this.data.showArchived,
      true,
      true
    );

    this.setData({
      reorderMode: true,
      versionListExpanded: true,
      visibleVersions: ui.visibleVersions,
      hasMoreVersions: false,
      headerMenuOpen: false,
      versionMenuOpen: false,
      langMenuOpen: false
    });
  },

  cancelReorderMode() {
    const rebuilt = this.rebuildVersionUi(
      this.data.versionsByDoc,
      this.data.current,
      this.data.activeDocKey,
      this.data.showArchived,
      this.data.versionListExpanded,
      false,
      this.data.editVersionId
    );

    this.setData({
      reorderMode: false,
      visibleVersions: rebuilt.visibleVersions,
      hasMoreVersions: rebuilt.hasMoreVersions,
      headerMenuOpen: false
    });
  },

  async finishReorderMode() {
    const ids = (this.data.visibleVersions || []).map((x) => x && x._id).filter(Boolean);

    if (!ids.length) {
      this.cancelReorderMode();
      return;
    }

    try {
      await callFunction({
        name: "adminPrivacyDocVersionsReorder",
        data: {
          docKey: this.data.activeDocKey,
          orderedVersionIds: ids
        }
      });

      this.setData({ reorderMode: false });
      await this.load(this.data.editVersionId);

      wx.showToast({
        title: this.data.i18n.saved,
        icon: "success"
      });
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.i18n.saveFail,
        icon: "none"
      });
    }
  },

  moveVersionUp(e) {
    const versionId = String(e.currentTarget.dataset.versionId || "").trim();
    const list = deepClone(this.data.visibleVersions || []);
    const idx = list.findIndex((x) => String(x && x._id) === versionId);

    if (idx <= 0) return;

    const currentItem = list[idx];

    if (!currentItem || currentItem.isCurrentPublished) return;
    if (list[0] && list[0].isCurrentPublished && idx === 1) return;

    const prevItem = list[idx - 1];

    if (prevItem && prevItem.isCurrentPublished) return;

    const tmp = list[idx - 1];

    list[idx - 1] = list[idx];
    list[idx] = tmp;

    this.setData({ visibleVersions: list });
  },

  moveVersionDown(e) {
    const versionId = String(e.currentTarget.dataset.versionId || "").trim();
    const list = deepClone(this.data.visibleVersions || []);
    const idx = list.findIndex((x) => String(x && x._id) === versionId);

    if (idx < 0 || idx >= list.length - 1) return;

    const currentItem = list[idx];

    if (!currentItem || currentItem.isCurrentPublished) return;

    const tmp = list[idx + 1];

    list[idx + 1] = list[idx];
    list[idx] = tmp;

    this.setData({ visibleVersions: list });
  },

  async createVersion() {
    if (this.data.reorderMode) return;

    try {
      const r = await callFunction({
        name: "adminPrivacyDocVersionCreate",
        data: { docKey: this.data.activeDocKey }
      });

      await this.load(r && r.versionId ? r.versionId : "");

      wx.showToast({
        title: this.data.i18n.created,
        icon: "success"
      });
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.i18n.createFail,
        icon: "none"
      });
    }
  },

  openVersionMenu(e) {
    const versionId = String(e.currentTarget.dataset.versionId || "").trim();
    const list = (this.data.versionsByDoc && this.data.versionsByDoc[this.data.activeDocKey]) || [];
    const hit = list.find((x) => String(x._id) === versionId);

    if (!hit) return;

    this.setData({
      versionMenuOpen: true,
      versionMenuTarget: buildVersionMenuState(hit),
      headerMenuOpen: false,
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

      wx.showToast({
        title: this.data.i18n.published,
        icon: "success"
      });
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.i18n.publishFail,
        icon: "none"
      });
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
      wx.showToast({
        title: e.message || this.data.i18n.archiveFail,
        icon: "none"
      });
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

          wx.showToast({
            title: this.data.i18n.deleted,
            icon: "success"
          });
        } catch (e) {
          wx.showToast({
            title: e.message || this.data.i18n.deleteFail,
            icon: "none"
          });
        }
      }
    });
  },

  openLangMenu(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    const editVersion = this.data.editVersion || {};

    if (!editVersion || editVersion.hasEverPublished) return;

    this.setData({
      langMenuOpen: true,
      langMenuTarget: buildLangMenuState(editVersion, lang, this.data.langOptions),
      headerMenuOpen: false,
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

  markDraftChanged(nextEditVersion) {
    const original = this.data.originalEditVersion || null;
    const draft = nextEditVersion || null;

    this.setData({
      editVersion: draft,
      hasDirty: computeHasDirty(original, draft)
    });
  },

  async choosePdfByLang(lang) {
    const editVersion = deepClone(this.data.editVersion || {});
    const originalEditVersion = deepClone(this.data.originalEditVersion || {});

    if (!editVersion || !editVersion._id || editVersion.hasEverPublished) {
      wx.showToast({
        title: this.data.i18n.noVersion,
        icon: "none"
      });
      return;
    }

    const wasEmptyBeforePick = versionHasNoFile(editVersion);

    this.setData({
      langMenuOpen: false,
      langMenuTarget: null
    });

    this._skipNextOnShowReload = true;

    wx.chooseMessageFile({
      count: 1,
      type: "file",
      extension: ["pdf"],
      success: async (res) => {
        try {
          const picked = (res.tempFiles && res.tempFiles[0]) || null;
          const info = getPickedFileInfo(picked);

          if (!info.localPath) throw new Error(this.data.i18n.pickFail);

          const saved = await savePickedPdfToDraftLocal(info.localPath, info.fileName);

          editVersion.filesByLang = editVersion.filesByLang || {};
          editVersion.filesByLang[lang] = {
            fileId: "",
            cloudPath: "",
            fileName: saved.fileName || info.fileName || "document.pdf",
            fileHash: "",
            localPath: saved.localPath
          };

          if (wasEmptyBeforePick) {
            editVersion.defaultLang = lang;
          }

          this.setData({
            editVersion,
            hasDirty: computeHasDirty(originalEditVersion, editVersion)
          });

          wx.showToast({
            title: this.data.i18n.pickSuccess,
            icon: "success"
          });
        } catch (err) {
          wx.showToast({
            title: err.message || this.data.i18n.pickFail,
            icon: "none"
          });
        }
      },
      fail: () => {
        wx.showToast({
          title: this.data.i18n.pickFail,
          icon: "none"
        });
      }
    });
  },

  async previewPdf(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    const editVersion = this.data.editVersion || {};
    const filesByLang = (editVersion && editVersion.filesByLang) || {};
    const file = filesByLang[lang] || null;

    if (!file || (!file.fileId && !file.localPath)) {
      wx.showToast({
        title: this.data.i18n.noAttachment,
        icon: "none"
      });
      return;
    }

    try {
      if (file.fileId) {
        const tempUrl = await getTempUrlByFileId(file.fileId);
        const tempPath = await downloadToTempFile(tempUrl);

        await openDocumentFile(tempPath, "pdf");
        return;
      }

      if (file.localPath) {
        await openDocumentFile(file.localPath, "pdf");
        return;
      }

      wx.showToast({
        title: this.data.i18n.noAttachment,
        icon: "none"
      });
    } catch (e2) {
      wx.showToast({
        title: e2.message || this.data.i18n.openFail,
        icon: "none"
      });
    }
  },

  setDefaultLangFromMenu() {
    const target = this.data.langMenuTarget;
    const editVersion = deepClone(this.data.editVersion || {});

    if (!target || !target.lang || !editVersion || !editVersion._id || !target._canSetDefault) return;

    editVersion.defaultLang = target.lang;
    this.markDraftChanged(editVersion);
    this.setData({
      langMenuTarget: buildLangMenuState(editVersion, target.lang, this.data.langOptions)
    });
  },

  async uploadPdfFromMenu() {
    const target = this.data.langMenuTarget;

    if (!target || !target.lang || !target._canUpload) return;

    await this.choosePdfByLang(target.lang);
  },

  deleteLangFileFromMenu() {
    const target = this.data.langMenuTarget;
    const editVersion = deepClone(this.data.editVersion || {});

    if (!target || !target.lang || !editVersion || !editVersion._id || !target._canDeleteFile) return;

    editVersion.filesByLang = editVersion.filesByLang || {};
    editVersion.filesByLang[target.lang] = null;

    this.markDraftChanged(editVersion);

    this.setData({
      langMenuOpen: false,
      langMenuTarget: null
    });
  },

  cancelEditChanges() {
    if (!this.data.originalEditVersion || !this.data.hasDirty) return;

    const restored = deepClone(this.data.originalEditVersion);

    this.setData({
      editVersion: restored,
      hasDirty: false,
      langMenuOpen: false,
      langMenuTarget: null
    });
  },

  async saveVersion() {
    const editVersion = deepClone(this.data.editVersion || {});
    const originalEditVersion = deepClone(this.data.originalEditVersion || {});

    if (!editVersion || !editVersion._id) {
      wx.showToast({
        title: this.data.i18n.noVersion,
        icon: "none"
      });
      return;
    }

    if (editVersion.hasEverPublished) return;
    if (!this.data.hasDirty) return;

    const pendingFileOps = computePendingFileOps(originalEditVersion, editVersion);

    this.setData({ saving: true });

    try {
      const langs = Object.keys(pendingFileOps);

      for (let i = 0; i < langs.length; i += 1) {
        const lang = langs[i];
        const op = pendingFileOps[lang];

        if (op.type === "delete") {
          await callFunction({
            name: "adminPrivacyDocVersionDeleteLangFile",
            data: {
              docKey: this.data.activeDocKey,
              versionId: editVersion._id,
              lang
            }
          });
          continue;
        }

        if (op.type === "upload") {
          const localFile = op.file || {};
          const localPath = String(localFile.localPath || "").trim();
          const fileName = String(localFile.fileName || "document.pdf").trim() || "document.pdf";

          if (!localPath) {
            throw new Error(this.data.i18n.pickFail);
          }

          const fileHash = await hashLocalFile(localPath);
          const upload = await uploadPdfToCloud(
            localPath,
            this.data.activeDocKey,
            editVersion._id,
            lang,
            fileName
          );

          const payload = {
            docKey: this.data.activeDocKey,
            versionId: editVersion._id,
            lang,
            fileName: upload.fileName || fileName,
            fileHash: fileHash || "",
            fileId: upload.fileId || "",
            cloudPath: upload.cloudPath || "",
            localPath: upload.localOnly ? localPath : ""
          };

          await callFunction({
            name: "adminPrivacyDocVersionUpsertLangFile",
            data: payload
          });
        }
      }

      await callFunction({
        name: "adminPrivacyDocVersionUpdateContent",
        data: {
          docKey: this.data.activeDocKey,
          versionId: editVersion._id,
          defaultLang: editVersion.defaultLang || ""
        }
      });

      wx.showToast({
        title: this.data.i18n.saved,
        icon: "success"
      });

      await this.load(editVersion._id);
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.i18n.saveFail,
        icon: "none"
      });
    } finally {
      this.setData({ saving: false });
    }
  },

  fmtTime
});