// miniprogram/utils/draft-upload.js

/* =========================
 * Storage
 * ========================= */
function readJsonStorage(key) {
  const raw = wx.getStorageSync(key);
  if (!raw) return null;
  try {
    return (typeof raw === "string") ? JSON.parse(raw) : raw;
  } catch (_) {
    return null;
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
  const url = String((list[0] && (list[0].tempFileURL || list[0].tempFileUrl)) || "");
  if (!url) throw new Error("No temp url");
  return url;
}

/* =========================
 * Local file persistence
 * ========================= */
async function persistLocalTempFile(tempPath, targetPath) {
  const p = String(tempPath || "").trim();
  const dst = String(targetPath || "").trim();
  if (!p) return "";
  if (!dst) return p;
  if (p.indexOf(wx.env.USER_DATA_PATH) === 0) return p;

  const fs = wx.getFileSystemManager();
  const dir = dst.slice(0, dst.lastIndexOf("/"));

  try {
    await new Promise((resolve) => {
      fs.mkdir({ dirPath: dir, recursive: true, complete: () => resolve() });
    });
  } catch (_) {}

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
  persistLocalTempFile,
  uploadDraftAttachmentList
};