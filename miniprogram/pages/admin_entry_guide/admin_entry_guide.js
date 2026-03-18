// miniprogram/pages/admin_entry_guide/admin_entry_guide.js
import { callFunction } from "../../cloud/index";
const { buildI18n, getContentLangOptions } = require("../../i18n/index");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const { renderMarkdown } = require("../../utils/md");

function deepClone(x) {
  return JSON.parse(JSON.stringify(x));
}

function buildContentLangOptionsSafe() {
  const opts = (getContentLangOptions && getContentLangOptions()) || [];
  const cleaned = opts
    .map((x) => ({ code: String(x.code || "").trim(), label: String(x.label || "").trim() }))
    .filter((x) => x.code);
  return cleaned.length ? cleaned : [{ code: "eng", label: "English" }];
}

function firstLangCode(opts) {
  const arr = Array.isArray(opts) ? opts : [];
  return String((arr[0] && arr[0].code) || "eng");
}

function emptyLangTextMap(opts) {
  const out = {};
  (opts || []).forEach((x) => { out[x.code] = ""; });
  return out;
}

function makeTextItem(opts) {
  return {
    _id: `egi_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    type: "text",
    textByLang: emptyLangTextMap(opts),
    markdownHtml: ""
  };
}

function makeImageItem() {
  return {
    _id: `egi_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    type: "image",
    url: ""
  };
}

function makeFileItem() {
  return {
    _id: `egi_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    type: "file",
    url: "",
    name: ""
  };
}

function makeBlock(opts) {
  return {
    _id: `egb_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    titleByLang: emptyLangTextMap(opts),
    items: [],
    dirty: true
  };
}

function normalizeGuideBlocks(blocks, opts) {
  return (Array.isArray(blocks) ? blocks : []).map((b) => ({
    _id: String((b && b._id) || `egb_${Date.now()}_${Math.floor(Math.random() * 10000)}`),
    titleByLang: (() => {
      const out = emptyLangTextMap(opts);
      const raw = (b && b.titleByLang) || {};
      Object.keys(out).forEach((k) => { out[k] = String(raw[k] || ""); });
      return out;
    })(),
    items: (Array.isArray(b && b.items) ? b.items : []).map((it) => {
      const type = String((it && it.type) || "").trim();
      if (type === "text") {
        return {
          _id: String((it && it._id) || `egi_${Date.now()}_${Math.floor(Math.random() * 10000)}`),
          type: "text",
          textByLang: (() => {
            const out = emptyLangTextMap(opts);
            const raw = (it && it.textByLang) || {};
            Object.keys(out).forEach((k) => { out[k] = String(raw[k] || ""); });
            return out;
          })(),
          markdownHtml: ""
        };
      }
      if (type === "image") {
        return {
          _id: String((it && it._id) || `egi_${Date.now()}_${Math.floor(Math.random() * 10000)}`),
          type: "image",
          url: String((it && it.url) || ""),
          fileId: String((it && it.fileId) || ""),
          fileName: String((it && it.fileName) || ""),
          fileHash: String((it && it.fileHash) || "")
        };
      }
      return {
        _id: String((it && it._id) || `egi_${Date.now()}_${Math.floor(Math.random() * 10000)}`),
        type: "file",
        url: String((it && it.url) || ""),
        fileId: String((it && it.fileId) || ""),
        fileName: String((it && it.fileName) || ""),
        fileHash: String((it && it.fileHash) || ""),
        name: String((it && it.name) || "")
      };
    }),
    dirty: false
  }));
}

function guidesEqual(a, b) {
  return JSON.stringify(a || {}) === JSON.stringify(b || {});
}

function buildDraftKey(role) {
  return `ADMIN_ENTRY_GUIDE_DRAFT_V3_${String(role || "")}`;
}

function buildPublishedComparable(guide) {
  return {
    defaultLang: String((guide && guide.defaultLang) || ""),
    blocks: deepClone((guide && guide.blocks) || [])
  };
}

function stripUiFields(blocks) {
  return (Array.isArray(blocks) ? blocks : []).map((b) => ({
    _id: String(b._id || ""),
    titleByLang: deepClone(b.titleByLang || {}),
    items: (Array.isArray(b.items) ? b.items : []).map((it) => {
      if (it.type === "text") {
        return {
          _id: String(it._id || ""),
          type: "text",
          textByLang: deepClone(it.textByLang || {})
        };
      }
      if (it.type === "image") {
        return {
          _id: String(it._id || ""),
          type: "image",
          url: String(it.url || ""),
          fileId: String(it.fileId || ""),
          fileName: String(it.fileName || ""),
          fileHash: String(it.fileHash || "")
        };
      }
      return {
        _id: String(it._id || ""),
        type: "file",
        url: String(it.url || ""),
        fileId: String(it.fileId || ""),
        fileName: String(it.fileName || ""),
        fileHash: String(it.fileHash || ""),
        name: String(it.name || "")
      };
    })
  }));
}

function comparableBlock(block) {
  const clean = stripUiFields([{
    _id: String((block && block._id) || ""),
    titleByLang: deepClone((block && block.titleByLang) || {}),
    items: deepClone((block && block.items) || [])
  }])[0] || { titleByLang: {}, items: [] };

  return {
    titleByLang: clean.titleByLang,
    items: clean.items
  };
}

function findSavedBlock(savedBlocks, blockId) {
  return (savedBlocks || []).find((b) => String(b._id) === String(blockId)) || null;
}

function pickChooseImagePath(res) {
  const p1 = res && res.tempFilePaths && res.tempFilePaths[0];
  if (p1) return String(p1);
  const p2 = res && res.tempFiles && res.tempFiles[0] && (res.tempFiles[0].path || res.tempFiles[0].tempFilePath);
  return String(p2 || "");
}

function pickChooseFileObj(res) {
  const f = res && res.tempFiles && res.tempFiles[0];
  if (!f) return null;
  return {
    path: String(f.path || f.tempFilePath || ""),
    name: String(f.name || "")
  };
}

function ensureUserDataDir(dirPath) {
  return new Promise((resolve) => {
    const fsm = wx.getFileSystemManager();
    fsm.mkdir({
      dirPath,
      recursive: true,
      success: () => resolve(true),
      fail: () => resolve(true)
    });
  });
}

function extFromPath(path, fallbackExt) {
  const p = String(path || "");
  const m = p.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/);
  return m ? `.${m[1].toLowerCase()}` : String(fallbackExt || "");
}

async function persistLocalTempFile(tempPath, subdir, fallbackExt) {
  const src = String(tempPath || "").trim();
  if (!src) return "";

  if (
    src.indexOf(wx.env.USER_DATA_PATH) === 0 ||
    src.indexOf("wxfile://usr") === 0
  ) {
    return src;
  }

  const dir = `${wx.env.USER_DATA_PATH}/admin_entry_guide/${String(subdir || "common")}`;
  await ensureUserDataDir(dir);

  const ext = extFromPath(src, fallbackExt);
  const dst = `${dir}/${Date.now()}_${Math.floor(Math.random() * 10000)}${ext}`;

  const fsm = wx.getFileSystemManager();

  return await new Promise((resolve) => {
    fsm.copyFile({
      srcPath: src,
      destPath: dst,
      success: () => resolve(dst),
      fail: () => {
        fsm.saveFile({
          tempFilePath: src,
          filePath: dst,
          success: (res) => resolve(String((res && res.savedFilePath) || dst)),
          fail: () => resolve(src)
        });
      }
    });
  });
}

function fnv1a32(str) {
  let h = 0x811c9dc5;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return ("00000000" + h.toString(16)).slice(-8);
}

function isCloudFileId(s) {
  return /^cloud:\/\//.test(String(s || "").trim());
}

function isLocalDraftPath(s) {
  const v = String(s || "").trim();
  if (!v) return false;
  if (isCloudFileId(v)) return false;
  return (
    v.indexOf(wx.env.USER_DATA_PATH) === 0 ||
    v.indexOf("wxfile://") === 0 ||
    /^[A-Za-z]:[\\/]/.test(v) ||
    v.startsWith("/")
  );
}

function safeFileName(name) {
  const s = String(name || "").trim();
  return s.replace(/[\\/:*?"<>|#%&{}]/g, "_");
}

function basenameFromPath(p) {
  const s = String(p || "").replace(/\\/g, "/");
  const arr = s.split("/");
  return String(arr[arr.length - 1] || "").trim();
}

function extFromNameOrPath(nameOrPath, fallbackExt) {
  const s = String(nameOrPath || "").trim();
  const m = s.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/);
  return m ? `.${m[1].toLowerCase()}` : String(fallbackExt || "");
}

function buildEntryGuideCloudPath(role, kind, preferredName, fallbackExt) {
  const cleanRole = String(role || "common").trim() || "common";
  const cleanKind = String(kind || "files").trim() || "files";
  const rawName = safeFileName(preferredName || "");
  const ext = extFromNameOrPath(rawName, fallbackExt);
  const ts = Date.now();
  const hash = fnv1a32(`${cleanRole}|${cleanKind}|${rawName}|${ts}|${Math.random()}`);

  if (cleanKind === "images") {
    return `admin/entry_guides/${cleanRole}/images/${ts}_${hash}${ext || ".jpg"}`;
  }

  const baseName = rawName || `file${ext || ".dat"}`;
  return `admin/entry_guides/${cleanRole}/files/${ts}_${hash}_${baseName}`;
}

function isCloudUnavailableError(err) {
  const msg = String((err && err.errMsg) || (err && err.message) || err || "").toLowerCase();
  return (
    msg.includes("cloud upload is not available") ||
    msg.includes("cloud not initialized") ||
    msg.includes("wx.cloud") ||
    msg.includes("uploadfile:fail") ||
    msg.includes("function not found") ||
    msg.includes("not a function") ||
    msg.includes("no such file or directory") === false && (
      msg.includes("not in current miniprogram") ||
      msg.includes("please init cloud") ||
      msg.includes("invalid scope") ||
      msg.includes("env") && msg.includes("not found")
    )
  );
}

async function uploadEntryGuideAsset(localPath, role, kind, preferredName, fallbackExt) {
  const filePath = String(localPath || "").trim();
  if (!filePath) throw new Error("Missing local file path");

  if (!wx.cloud || typeof wx.cloud.uploadFile !== "function") {
    throw new Error("Cloud upload is not available");
  }

  const cloudPath = buildEntryGuideCloudPath(role, kind, preferredName, fallbackExt);
  const res = await wx.cloud.uploadFile({
    cloudPath,
    filePath
  });

  const fileId = String((res && res.fileID) || "").trim();
  if (!fileId) throw new Error("Upload failed");

  const finalName = safeFileName(preferredName || basenameFromPath(filePath) || basenameFromPath(cloudPath));
  return {
    fileId,
    fileName: finalName,
    fileHash: fnv1a32(`${fileId}|${finalName}`),
    url: fileId
  };
}

function attachMarkdownPreview(blocks, lang) {
  const editLang = String(lang || "eng");
  return (Array.isArray(blocks) ? blocks : []).map((block) => ({
    ...block,
    items: (Array.isArray(block.items) ? block.items : []).map((it) => {
      if (String(it.type || "") !== "text") return it;
      const text = String(((it.textByLang || {})[editLang]) || "");
      return {
        ...it,
        markdownHtml: renderMarkdown(text)
      };
    })
  }));
}

Page({
  data: {
    topbarHeightPx: 98,
    i18n: buildI18n("adminEntryGuide"),
    common: buildI18n("common"),

    contentLangOptions: buildContentLangOptionsSafe(),

    loading: true,
    loadFail: false,
    publishing: false,

    role: "logistics",
    defaultLang: "eng",
    editLang: "eng",
    editLangLabel: "English",

    blocks: [],
    savedGuide: null,
    publishedGuide: null,
    dirty: false,

    modifiedLangs: [],
    langRows: [],

    langMoreOpen: false,
    langMoreLang: "",

    addItemMenuOpen: false,
    addItemMenuBlockIndex: -1
  },

  decorateBlocks(blocks, lang) {
    return attachMarkdownPreview(deepClone(blocks || []), lang || this.data.editLang);
  },

  onLoad(options) {
    const contentLangOptions = buildContentLangOptionsSafe();
    const initLang = firstLangCode(contentLangOptions);
    const hit = contentLangOptions.find((x) => x.code === initLang);

    this._hasLoadedOnce = false;
    this._disableCloudUploadForSession = false;

    this.setData({
      role: String(options.role || "logistics").trim() || "logistics",
      contentLangOptions,
      defaultLang: initLang,
      editLang: initLang,
      editLangLabel: String((hit && hit.label) || initLang)
    });
  },

  async onShow() {
    const contentLangOptions = buildContentLangOptionsSafe();
    const editLang = this.data.editLang || firstLangCode(contentLangOptions);
    const hit = contentLangOptions.find((x) => x.code === editLang);

    this.setData({
      i18n: buildI18n("adminEntryGuide"),
      common: buildI18n("common"),
      contentLangOptions,
      editLangLabel: String((hit && hit.label) || editLang)
    });

    if (!this._hasLoadedOnce) {
      await this.loadGuide();
      this._hasLoadedOnce = true;
    } else {
      this.setData({
        blocks: this.decorateBlocks(this.data.blocks, editLang)
      });
      this.refreshLangRows();
    }
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    const contentLangOptions = buildContentLangOptionsSafe();
    const editLang = this.data.editLang || firstLangCode(contentLangOptions);
    const hit = contentLangOptions.find((x) => x.code === editLang);

    this.setData({
      i18n: buildI18n("adminEntryGuide"),
      common: buildI18n("common"),
      contentLangOptions,
      editLangLabel: String((hit && hit.label) || editLang),
      blocks: this.decorateBlocks(this.data.blocks, editLang)
    });
    this.refreshLangRows();
  },

  onLogout() {},
  noop() {},

  recomputeBlockDirty() {
    const savedGuide = this.data.savedGuide || { blocks: [] };
    const savedBlocks = (savedGuide && savedGuide.blocks) || [];
    const blocks = deepClone(this.data.blocks);

    blocks.forEach((block) => {
      const savedBlock = findSavedBlock(savedBlocks, block._id);
      if (!savedBlock) {
        block.dirty = true;
      } else {
        block.dirty = !guidesEqual(
          comparableBlock(block),
          comparableBlock(savedBlock)
        );
      }
    });

    this.setData({ blocks });
  },

  recomputePageDirty() {
    const publishedGuide = this.data.publishedGuide || { defaultLang: "", blocks: [] };
    const savedGuide = this.data.savedGuide || { defaultLang: "", blocks: [] };

    const dirty = !guidesEqual(
      buildPublishedComparable({
        defaultLang: savedGuide.defaultLang,
        blocks: stripUiFields(savedGuide.blocks)
      }),
      buildPublishedComparable({
        defaultLang: publishedGuide.defaultLang,
        blocks: stripUiFields(publishedGuide.blocks)
      })
    );

    this.setData({ dirty });
  },

  refreshLangRows() {
    const opts = this.data.contentLangOptions || [];
    const modifiedSet = new Set((this.data.modifiedLangs || []).map((x) => String(x)));

    const rows = opts.map((opt) => ({
      code: opt.code,
      label: opt.label,
      isDefault: this.data.defaultLang === opt.code,
      isModified: modifiedSet.has(opt.code)
    }));

    this.setData({ langRows: rows });
  },

  persistLocalDraft() {
    const payload = {
      role: this.data.role,
      defaultLang: this.data.defaultLang,
      blocks: stripUiFields(this.data.savedGuide && this.data.savedGuide.blocks),
      modifiedLangs: this.data.modifiedLangs || []
    };
    wx.setStorageSync(buildDraftKey(this.data.role), payload);
    this.recomputeBlockDirty();
    this.recomputePageDirty();
    this.refreshLangRows();
  },

  async prepareBlocksForPublish(blocks) {
    const role = String(this.data.role || "logistics").trim() || "logistics";
    const out = deepClone(blocks || []);

    if (this._disableCloudUploadForSession) {
      return out;
    }

    if (!wx.cloud || typeof wx.cloud.uploadFile !== "function") {
      this._disableCloudUploadForSession = true;
      return out;
    }

    for (let bi = 0; bi < out.length; bi++) {
      const block = out[bi] || {};
      const items = Array.isArray(block.items) ? block.items : [];

      for (let ii = 0; ii < items.length; ii++) {
        const item = items[ii] || {};
        const type = String(item.type || "").trim();

        if (type === "image") {
          const rawUrl = String(item.url || "").trim();

          if (rawUrl && isLocalDraftPath(rawUrl)) {
            try {
              const uploaded = await uploadEntryGuideAsset(
                rawUrl,
                role,
                "images",
                basenameFromPath(rawUrl) || "image.jpg",
                ".jpg"
              );

              items[ii].url = uploaded.fileId;
              items[ii].fileId = uploaded.fileId;
              items[ii].fileName = uploaded.fileName;
              items[ii].fileHash = uploaded.fileHash;
            } catch (err) {
              if (isCloudUnavailableError(err)) {
                this._disableCloudUploadForSession = true;
                return out;
              }
              throw err;
            }
          }
        }

        if (type === "file") {
          const rawUrl = String(item.url || "").trim();
          const displayName = String(item.name || "").trim();

          if (rawUrl && isLocalDraftPath(rawUrl)) {
            try {
              const uploaded = await uploadEntryGuideAsset(
                rawUrl,
                role,
                "files",
                displayName || basenameFromPath(rawUrl) || "file.pdf",
                ".pdf"
              );

              items[ii].url = uploaded.fileId;
              items[ii].fileId = uploaded.fileId;
              items[ii].fileName = uploaded.fileName;
              items[ii].fileHash = uploaded.fileHash;
              items[ii].name = displayName || uploaded.fileName;
            } catch (err) {
              if (isCloudUnavailableError(err)) {
                this._disableCloudUploadForSession = true;
                return out;
              }
              throw err;
            }
          }
        }
      }

      out[bi].items = items;
    }

    return out;
  },

  async loadGuide() {
    this.setData({
      loading: true,
      loadFail: false,
      langMoreOpen: false,
      addItemMenuOpen: false
    });

    try {
      const r = await callFunction({
        name: "adminEntryGuideGet",
        data: { role: this.data.role }
      });

      const contentLangOptions = this.data.contentLangOptions || buildContentLangOptionsSafe();
      const fallbackLang = firstLangCode(contentLangOptions);
      const guide = (r && r.guide) || {};

      const publishedGuide = {
        defaultLang: String(guide.defaultLang || fallbackLang) || fallbackLang,
        blocks: normalizeGuideBlocks(guide.blocks, contentLangOptions)
      };

      const draftKey = buildDraftKey(this.data.role);
      const localDraft = wx.getStorageSync(draftKey);

      let savedGuide = publishedGuide;
      let modifiedLangs = [];

      if (
        localDraft &&
        String(localDraft.role || "") === String(this.data.role) &&
        Array.isArray(localDraft.blocks)
      ) {
        savedGuide = {
          defaultLang: String(localDraft.defaultLang || publishedGuide.defaultLang) || publishedGuide.defaultLang,
          blocks: normalizeGuideBlocks(localDraft.blocks, contentLangOptions)
        };
        modifiedLangs = Array.isArray(localDraft.modifiedLangs) ? localDraft.modifiedLangs.map((x) => String(x)) : [];
      }

      const nextEditLang = contentLangOptions.some((x) => x.code === this.data.editLang)
        ? this.data.editLang
        : savedGuide.defaultLang;
      const hit = contentLangOptions.find((x) => x.code === nextEditLang);

      this.setData({
        publishedGuide: deepClone(publishedGuide),
        savedGuide: deepClone(savedGuide),
        defaultLang: savedGuide.defaultLang,
        editLang: nextEditLang,
        editLangLabel: String((hit && hit.label) || nextEditLang),
        blocks: this.decorateBlocks(savedGuide.blocks, nextEditLang),
        modifiedLangs
      });

      this.recomputeBlockDirty();
      this.recomputePageDirty();
      this.refreshLangRows();
    } catch (e) {
      wx.showToast({ title: e.message || "Load failed", icon: "none" });
      this.setData({ loadFail: true });
    } finally {
      this.setData({ loading: false });
    }
  },

  async publishGuide() {
    if (!this.data.dirty || this.data.publishing) return;

    this.setData({ publishing: true });
    try {
      const uploadedBlocks = await this.prepareBlocksForPublish(this.data.savedGuide.blocks || []);

      await callFunction({
        name: "adminEntryGuideSave",
        data: {
          role: this.data.role,
          defaultLang: this.data.savedGuide.defaultLang,
          blocks: uploadedBlocks
        }
      });

      wx.removeStorageSync(buildDraftKey(this.data.role));

      await this.loadGuide();

      wx.showToast({ title: this.data.i18n.published || "Published", icon: "success" });
    } catch (e) {
      wx.showToast({ title: e.message || "Publish failed", icon: "none" });
    } finally {
      this.setData({ publishing: false });
    }
  },

  resetDraft() {
    if (!this.data.dirty) return;

    const publishedGuide = this.data.publishedGuide || {};
    const nextDefaultLang = String((publishedGuide && publishedGuide.defaultLang) || firstLangCode(this.data.contentLangOptions));
    const nextEditLang = this.data.editLang || nextDefaultLang;

    this.setData({
      defaultLang: nextDefaultLang,
      savedGuide: deepClone(publishedGuide),
      blocks: this.decorateBlocks((publishedGuide && publishedGuide.blocks) || [], nextEditLang),
      modifiedLangs: []
    });

    wx.removeStorageSync(buildDraftKey(this.data.role));
    this.recomputeBlockDirty();
    this.recomputePageDirty();
    this.refreshLangRows();
  },

  async setRole(e) {
    const role = String(e.currentTarget.dataset.role || "").trim();
    if (!role || role === this.data.role) return;
    this.setData({ role });
    await this.loadGuide();
    this._hasLoadedOnce = true;
  },

  setEditLang(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    if (!lang) return;
    const hit = (this.data.contentLangOptions || []).find((x) => x.code === lang);
    this.setData({
      editLang: lang,
      editLangLabel: String((hit && hit.label) || lang),
      blocks: this.decorateBlocks(this.data.blocks, lang)
    });
  },

  openLangMore(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    if (!lang) return;
    this.setData({ langMoreOpen: true, langMoreLang: lang });
  },

  closeLangMore() {
    this.setData({ langMoreOpen: false, langMoreLang: "" });
  },

  setLangMoreAsDefault() {
    const lang = String(this.data.langMoreLang || "").trim();
    if (!lang) return;

    const savedGuide = deepClone(this.data.savedGuide || { defaultLang: "", blocks: [] });
    savedGuide.defaultLang = lang;

    this.setData({
      defaultLang: lang,
      savedGuide
    });

    this.closeLangMore();
    this.persistLocalDraft();
  },

  addBlock() {
    const blocks = deepClone(this.data.blocks);
    blocks.push(makeBlock(this.data.contentLangOptions));
    this.setData({ blocks: this.decorateBlocks(blocks, this.data.editLang) });
    this.recomputeBlockDirty();
  },

  removeBlock(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const blocks = deepClone(this.data.blocks);
    const target = blocks[idx];
    if (!target) return;

    const savedGuide = deepClone(this.data.savedGuide || {
      defaultLang: this.data.defaultLang,
      blocks: []
    });

    blocks.splice(idx, 1);
    savedGuide.blocks = (savedGuide.blocks || []).filter(
      (b) => String(b._id) !== String(target._id)
    );

    const modified = Array.from(new Set([...(this.data.modifiedLangs || []), this.data.editLang]));

    this.setData({
      blocks: this.decorateBlocks(blocks, this.data.editLang),
      savedGuide,
      modifiedLangs: modified
    });

    this.persistLocalDraft();
  },

  moveBlockUp(e) {
    const idx = Number(e.currentTarget.dataset.index);
    if (idx <= 0) return;
    const blocks = deepClone(this.data.blocks);
    const t = blocks[idx - 1];
    blocks[idx - 1] = blocks[idx];
    blocks[idx] = t;
    this.setData({ blocks: this.decorateBlocks(blocks, this.data.editLang) });
    this.recomputeBlockDirty();
  },

  moveBlockDown(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const blocks = deepClone(this.data.blocks);
    if (idx < 0 || idx >= blocks.length - 1) return;
    const t = blocks[idx + 1];
    blocks[idx + 1] = blocks[idx];
    blocks[idx] = t;
    this.setData({ blocks: this.decorateBlocks(blocks, this.data.editLang) });
    this.recomputeBlockDirty();
  },

  onInputBlockTitle(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const value = String(e.detail.value || "");
    const lang = this.data.editLang;
    const blocks = deepClone(this.data.blocks);
    if (!blocks[idx]) return;
    blocks[idx].titleByLang[lang] = value;
    this.setData({ blocks: this.decorateBlocks(blocks, lang) });
    this.recomputeBlockDirty();
  },

  openAddItemMenu(e) {
    const blockIndex = Number(e.currentTarget.dataset.index);
    if (blockIndex < 0) return;
    this.setData({
      addItemMenuOpen: true,
      addItemMenuBlockIndex: blockIndex
    });
  },

  closeAddItemMenu() {
    this.setData({
      addItemMenuOpen: false,
      addItemMenuBlockIndex: -1
    });
  },

  chooseAddItemType(e) {
    const type = String(e.currentTarget.dataset.type || "").trim();
    const blockIndex = Number(this.data.addItemMenuBlockIndex);
    if (!type || blockIndex < 0) return;

    const blocks = deepClone(this.data.blocks);
    if (!blocks[blockIndex]) return;

    blocks[blockIndex].items = blocks[blockIndex].items || [];

    if (type === "text") {
      blocks[blockIndex].items.push(makeTextItem(this.data.contentLangOptions));
    } else if (type === "image") {
      blocks[blockIndex].items.push(makeImageItem());
    } else if (type === "file") {
      blocks[blockIndex].items.push(makeFileItem());
    } else {
      return;
    }

    this.setData({ blocks: this.decorateBlocks(blocks, this.data.editLang) });
    this.closeAddItemMenu();
    this.recomputeBlockDirty();
  },

  onInputTextItem(e) {
    const blockIndex = Number(e.currentTarget.dataset.blockIndex);
    const itemIndex = Number(e.currentTarget.dataset.itemIndex);
    const value = String(e.detail.value || "");
    const lang = this.data.editLang;
    const blocks = deepClone(this.data.blocks);

    if (!blocks[blockIndex] || !blocks[blockIndex].items || !blocks[blockIndex].items[itemIndex]) return;

    blocks[blockIndex].items[itemIndex].textByLang =
      blocks[blockIndex].items[itemIndex].textByLang || emptyLangTextMap(this.data.contentLangOptions);
    blocks[blockIndex].items[itemIndex].textByLang[lang] = value;

    this.setData({ blocks: this.decorateBlocks(blocks, lang) });
    this.recomputeBlockDirty();
  },

  pickFileForDraftEditor() {},

  pickImageForItem(e) {
    const blockIndex = Number(e.currentTarget.dataset.blockIndex);
    const itemIndex = Number(e.currentTarget.dataset.itemIndex);

    wx.chooseImage({
      count: 1,
      sizeType: ["compressed"],
      sourceType: ["album", "camera"],
      success: async (res) => {
        const rawPath = pickChooseImagePath(res);
        if (!rawPath) {
          wx.showToast({ title: this.data.i18n.pickImageFail, icon: "none" });
          return;
        }

        const localPath = await persistLocalTempFile(rawPath, "images", ".jpg");
        if (!localPath) {
          wx.showToast({ title: this.data.i18n.pickImageFail, icon: "none" });
          return;
        }

        const blocks = deepClone(this.data.blocks);
        if (!blocks[blockIndex] || !blocks[blockIndex].items || !blocks[blockIndex].items[itemIndex]) {
          wx.showToast({ title: this.data.i18n.pickImageFail, icon: "none" });
          return;
        }

        blocks[blockIndex].items[itemIndex].url = localPath;
        blocks[blockIndex].items[itemIndex].fileId = "";
        blocks[blockIndex].items[itemIndex].fileName = basenameFromPath(localPath) || "image.jpg";
        blocks[blockIndex].items[itemIndex].fileHash = "";

        this.setData({ blocks: this.decorateBlocks(blocks, this.data.editLang) });
        this.recomputeBlockDirty();
      },
      fail: () => {
        wx.showToast({ title: this.data.i18n.pickImageFail, icon: "none" });
      }
    });
  },

  pickFileForItem(e) {
    const blockIndex = Number(e.currentTarget.dataset.blockIndex);
    const itemIndex = Number(e.currentTarget.dataset.itemIndex);

    wx.chooseMessageFile({
      count: 1,
      type: "file",
      success: async (res) => {
        const file = pickChooseFileObj(res);
        if (!file || !file.path) {
          wx.showToast({ title: this.data.i18n.pickFileFail, icon: "none" });
          return;
        }

        const localPath = await persistLocalTempFile(file.path, "files", ".pdf");
        if (!localPath) {
          wx.showToast({ title: this.data.i18n.pickFileFail, icon: "none" });
          return;
        }

        const blocks = deepClone(this.data.blocks);
        if (!blocks[blockIndex] || !blocks[blockIndex].items || !blocks[blockIndex].items[itemIndex]) {
          wx.showToast({ title: this.data.i18n.pickFileFail, icon: "none" });
          return;
        }

        blocks[blockIndex].items[itemIndex].url = localPath;
        blocks[blockIndex].items[itemIndex].fileId = "";
        blocks[blockIndex].items[itemIndex].fileName = file.name || basenameFromPath(localPath) || "file.pdf";
        blocks[blockIndex].items[itemIndex].fileHash = "";
        blocks[blockIndex].items[itemIndex].name = file.name || blocks[blockIndex].items[itemIndex].name || "";

        this.setData({ blocks: this.decorateBlocks(blocks, this.data.editLang) });
        this.recomputeBlockDirty();
      },
      fail: () => {
        wx.showToast({ title: this.data.i18n.pickFileFail, icon: "none" });
      }
    });
  },

  onInputFileName(e) {
    const blockIndex = Number(e.currentTarget.dataset.blockIndex);
    const itemIndex = Number(e.currentTarget.dataset.itemIndex);
    const value = String(e.detail.value || "");
    const blocks = deepClone(this.data.blocks);

    if (!blocks[blockIndex] || !blocks[blockIndex].items || !blocks[blockIndex].items[itemIndex]) return;

    blocks[blockIndex].items[itemIndex].name = value;
    this.setData({ blocks: this.decorateBlocks(blocks, this.data.editLang) });
    this.recomputeBlockDirty();
  },

  moveItemUp(e) {
    const blockIndex = Number(e.currentTarget.dataset.blockIndex);
    const itemIndex = Number(e.currentTarget.dataset.itemIndex);
    if (itemIndex <= 0) return;

    const blocks = deepClone(this.data.blocks);
    const t = blocks[blockIndex].items[itemIndex - 1];
    blocks[blockIndex].items[itemIndex - 1] = blocks[blockIndex].items[itemIndex];
    blocks[blockIndex].items[itemIndex] = t;

    this.setData({ blocks: this.decorateBlocks(blocks, this.data.editLang) });
    this.recomputeBlockDirty();
  },

  moveItemDown(e) {
    const blockIndex = Number(e.currentTarget.dataset.blockIndex);
    const itemIndex = Number(e.currentTarget.dataset.itemIndex);
    const blocks = deepClone(this.data.blocks);
    const items = blocks[blockIndex].items || [];
    if (itemIndex < 0 || itemIndex >= items.length - 1) return;

    const t = items[itemIndex + 1];
    items[itemIndex + 1] = items[itemIndex];
    items[itemIndex] = t;

    this.setData({ blocks: this.decorateBlocks(blocks, this.data.editLang) });
    this.recomputeBlockDirty();
  },

  removeItem(e) {
    const blockIndex = Number(e.currentTarget.dataset.blockIndex);
    const itemIndex = Number(e.currentTarget.dataset.itemIndex);
    const blocks = deepClone(this.data.blocks);

    if (!blocks[blockIndex] || !blocks[blockIndex].items) return;

    blocks[blockIndex].items.splice(itemIndex, 1);
    this.setData({ blocks: this.decorateBlocks(blocks, this.data.editLang) });
    this.recomputeBlockDirty();
  },

  saveBlockEdit(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const blocks = deepClone(this.data.blocks);
    const savedGuide = deepClone(this.data.savedGuide || { defaultLang: this.data.defaultLang, blocks: [] });
    const target = blocks[idx];
    if (!target || !target.dirty) return;

    const savedIdx = savedGuide.blocks.findIndex((b) => String(b._id) === String(target._id));
    const cleanBlock = deepClone(target);
    cleanBlock.dirty = false;

    if (savedIdx >= 0) savedGuide.blocks[savedIdx] = cleanBlock;
    else savedGuide.blocks.push(cleanBlock);

    const modified = Array.from(new Set([...(this.data.modifiedLangs || []), this.data.editLang]));

    blocks[idx].dirty = false;

    this.setData({
      blocks: this.decorateBlocks(blocks, this.data.editLang),
      savedGuide,
      modifiedLangs: modified
    });

    this.persistLocalDraft();
    wx.showToast({ title: this.data.i18n.saved, icon: "success" });
  },

  cancelBlockEdit(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const blocks = deepClone(this.data.blocks);
    const target = blocks[idx];
    if (!target || !target.dirty) return;

    const savedGuide = this.data.savedGuide || { blocks: [] };
    const savedBlock = findSavedBlock(savedGuide.blocks, target._id);

    if (savedBlock) {
      blocks[idx] = deepClone(savedBlock);
      blocks[idx].dirty = false;
    } else {
      blocks.splice(idx, 1);
    }

    this.setData({ blocks: this.decorateBlocks(blocks, this.data.editLang) });
    this.recomputeBlockDirty();
  },

  previewDraftImage(e) {
    const url = String(e.currentTarget.dataset.url || "").trim();
    if (!url) return;
    wx.previewImage({ urls: [url], current: url });
  },

  openDraftFile(e) {
    const url = String(e.currentTarget.dataset.url || "").trim();
    if (!url) return;

    if (isCloudFileId(url)) {
      wx.showToast({ title: this.data.i18n.openFileFail || "Open file failed", icon: "none" });
      return;
    }

    wx.openDocument({
      filePath: url,
      showMenu: true,
      fail: () => {
        wx.showToast({ title: this.data.i18n.openFileFail || "Open file failed", icon: "none" });
      }
    });
  },

  openMarkdownLink(rawUrl) {
    const url = String(rawUrl || "").trim();
    if (!url) return;

    if (/^https?:\/\//i.test(url)) {
      wx.navigateTo({
        url: `/pages/webview/webview?url=${encodeURIComponent(url)}`
      });
      return;
    }

    if (/^mailto:/i.test(url)) {
      wx.setClipboardData({
        data: url.replace(/^mailto:/i, ""),
        success: () => {
          wx.showToast({
            title: this.data.i18n.emailCopied || "Email copied",
            icon: "none"
          });
        }
      });
      return;
    }

    wx.setClipboardData({
      data: url,
      success: () => {
        wx.showToast({
          title: this.data.i18n.linkCopied || "Link copied",
          icon: "none"
        });
      }
    });
  },

  onTapMarkdownLink(e) {
    const url =
      String((e.target && e.target.dataset && e.target.dataset.href) || "").trim() ||
      String((e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.href) || "").trim();

    if (!url) return;
    this.openMarkdownLink(url);
  }
});