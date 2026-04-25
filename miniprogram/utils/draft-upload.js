// miniprogram/utils/draft-upload.js

/* =========================
 * Storage
 * ========================= */
function readJsonStorage(key, fallback = null) {
  try {
    const raw = wx.getStorageSync(key);
    if (!raw) return fallback;
    return (typeof raw === "string") ? JSON.parse(raw) : raw;
  } catch (_) {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  wx.setStorageSync(key, JSON.stringify(value));
}

function removeStorage(key) {
  wx.removeStorageSync(key);
}

/* =========================
 * Cloud upload
 * ========================= */
function canUseWxCloudUpload() {
  try {
    const app = getApp();
    const useFake = !!(app && app.globalData && app.globalData.useFakeCloud);
    if (useFake) return false;
    return !!(wx.cloud && typeof wx.cloud.uploadFile === "function");
  } catch (_) {
    return false;
  }
}

function safeFileName(name) {
  return String(name || "file")
    .replace(/[^\w.\-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
}

async function uploadLocalFileToCloud(localPath, cloudPath) {
  const res = await wx.cloud.uploadFile({ cloudPath, filePath: localPath });
  const fileID = res && res.fileID ? String(res.fileID) : "";
  if (!fileID) throw new Error("uploadFile failed: missing fileID");
  return fileID;
}

async function getTempUrlByFileId(fileId) {
  const fid = String(fileId || "").trim();
  if (!fid) throw new Error("Missing fileId");

  const r = await wx.cloud.getTempFileURL({ fileList: [fid] });
  const list = (r && r.fileList) || [];
  const first = list[0] || {};

  const url = String((first && (first.tempFileURL || first.tempFileUrl)) || "");
  if (url) return url;

  const status = first && first.status != null ? `status=${first.status}` : "status=unknown";
  const errMsg = String((first && (first.errMsg || first.errmsg)) || "").trim();

  throw new Error(errMsg ? `No temp url (${status}, ${errMsg})` : `No temp url (${status})`);
}

/* =========================
 * Path / name / hash
 * ========================= */
function basenameFromPath(p) {
  const s = String(p || "").replace(/\\/g, "/");
  const arr = s.split("/");
  return String(arr[arr.length - 1] || "").trim();
}

function extFromNameOrPath(nameOrPath, fallbackExt = "") {
  const s = String(nameOrPath || "").trim();
  const m = s.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/);
  return m ? `.${m[1].toLowerCase()}` : String(fallbackExt || "");
}

function inferFileExt(nameOrUrl) {
  const s = String(nameOrUrl || "").trim().toLowerCase();
  if (!s) return "";
  const clean = s.split("?")[0].split("#")[0];
  const idx = clean.lastIndexOf(".");
  return idx >= 0 ? clean.slice(idx + 1) : "";
}

function isImageExt(ext) {
  return ["jpg", "jpeg", "png", "gif", "webp", "bmp"].includes(String(ext || "").toLowerCase());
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

async function hashLocalFile(localPath) {
  const p = String(localPath || "").trim();
  if (!p) return "";

  try {
    const fs = wx.getFileSystemManager();
    const ab = await new Promise((resolve, reject) => {
      fs.readFile({
        filePath: p,
        success: (r) => resolve(r.data),
        fail: reject
      });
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

/* =========================
 * Local file persistence
 * ========================= */
async function ensureUserDataDir(dirPath) {
  const dir = String(dirPath || "").trim();
  if (!dir) return;
  const fs = wx.getFileSystemManager();
  await new Promise((resolve) => {
    fs.mkdir({
      dirPath: dir,
      recursive: true,
      complete: () => resolve()
    });
  });
}

async function persistLocalTempFile(tempPath, targetPath) {
  const p = String(tempPath || "").trim();
  const dst = String(targetPath || "").trim();
  if (!p) return "";
  if (!dst) return p;

  if (
    p.indexOf(wx.env.USER_DATA_PATH) === 0 ||
    p.indexOf("wxfile://usr") === 0
  ) {
    return p;
  }

  const fs = wx.getFileSystemManager();
  const lastSlash = dst.lastIndexOf("/");
  const dir = lastSlash >= 0 ? dst.slice(0, lastSlash) : "";

  if (dir) {
    try {
      await ensureUserDataDir(dir);
    } catch (_) {}
  }

  try {
    const copied = await new Promise((resolve, reject) => {
      fs.copyFile({
        srcPath: p,
        destPath: dst,
        success: () => resolve(dst),
        fail: reject
      });
    });
    return String(copied || dst);
  } catch (_) {
    try {
      const savedPath = await new Promise((resolve, reject) => {
        fs.saveFile({
          tempFilePath: p,
          filePath: dst,
          success: (res) => resolve(res.savedFilePath || dst),
          fail: reject
        });
      });
      return String(savedPath || dst);
    } catch (_) {
      return p;
    }
  }
}

async function persistTempFileToUserData(tempPath, baseDir, subdir, preferredName, fallbackExt = "") {
  const src = String(tempPath || "").trim();
  if (!src) return "";

  if (
    src.indexOf(wx.env.USER_DATA_PATH) === 0 ||
    src.indexOf("wxfile://usr") === 0
  ) {
    return src;
  }

  const root = String(baseDir || "draft_files").trim() || "draft_files";
  const sub = String(subdir || "common").trim() || "common";
  const rawName = safeFileName(preferredName || "");
  const ext = extFromNameOrPath(rawName || src, fallbackExt);
  const fileName = rawName || `${Date.now()}_${Math.floor(Math.random() * 10000)}${ext}`;

  const dir = `${wx.env.USER_DATA_PATH}/${root}/${sub}`;
  const targetPath = `${dir}/${Date.now()}_${Math.floor(Math.random() * 10000)}_${fileName}`;

  return persistLocalTempFile(src, targetPath);
}

/* =========================
 * File stat / open
 * ========================= */
async function statLocalFileSize(filePath) {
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

async function downloadToTempFile(tempUrl) {
  const url = String(tempUrl || "").trim();
  if (!url) throw new Error("File is not ready yet.");

  const dl = await new Promise((resolve, reject) => {
    wx.downloadFile({
      url,
      success: resolve,
      fail: reject
    });
  });

  const statusCode = Number(dl && dl.statusCode);
  const filePath = String((dl && dl.tempFilePath) || "").trim();

  if (statusCode && statusCode !== 200) {
    throw new Error(`Download failed (HTTP ${statusCode})`);
  }
  if (!filePath) throw new Error("Download failed");

  const size = await statLocalFileSize(filePath);
  if (size > 0 && size < 500) {
    throw new Error(`Downloaded file is too small (${size} bytes)`);
  }

  return filePath;
}

async function openDocumentFile(filePath, fileType = "") {
  const p = String(filePath || "").trim();
  if (!p) throw new Error("File is not ready yet.");

  await new Promise((resolve, reject) => {
    wx.openDocument({
      filePath: p,
      fileType: String(fileType || "").trim() || undefined,
      showMenu: true,
      success: resolve,
      fail: reject
    });
  });
}

async function openImageUrl(url, currentUrlList) {
  const cur = String(url || "").trim();
  if (!cur) throw new Error("Image is not ready yet.");

  const urls = Array.isArray(currentUrlList) && currentUrlList.length ? currentUrlList : [cur];

  await new Promise((resolve, reject) => {
    wx.previewImage({
      current: cur,
      urls,
      success: resolve,
      fail: reject
    });
  });
}

/* =========================
 * Draft attachment upload
 * ========================= */
async function uploadDraftAttachmentList(list, buildCloudPath) {
  const arr = Array.isArray(list) ? list.slice() : [];
  const patched = [];

  for (let i = 0; i < arr.length; i++) {
    const it = arr[i] || {};
    const url = String(it.url || "").trim();
    const name = String(it.name || `file_${Date.now()}_${i}`);
    const type = String(it.type || "file");
    const existingFileId = String(it.fileId || it.fileID || "").trim();

    if (existingFileId) {
      patched.push({ ...it, fileId: existingFileId });
      continue;
    }

    if (!url) {
      patched.push({ ...it });
      continue;
    }

    const cloudPath = String(buildCloudPath(it, i) || "").trim();
    if (!cloudPath) throw new Error("Missing cloudPath for upload");

    const fileId = await uploadLocalFileToCloud(url, cloudPath);
    patched.push({
      name,
      type,
      fileId,
      url: ""
    });
  }

  return patched;
}

module.exports = {
  readJsonStorage,
  writeJsonStorage,
  removeStorage,

  canUseWxCloudUpload,
  safeFileName,
  uploadLocalFileToCloud,
  getTempUrlByFileId,

  basenameFromPath,
  extFromNameOrPath,
  inferFileExt,
  isImageExt,
  fnv1a32,
  hashLocalFile,

  ensureUserDataDir,
  persistLocalTempFile,
  persistTempFileToUserData,

  statLocalFileSize,
  downloadToTempFile,
  openDocumentFile,
  openImageUrl,

  uploadDraftAttachmentList
};