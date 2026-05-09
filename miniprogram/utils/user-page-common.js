// miniprogram/utils/user-page-common.js

function safeTrim(v) {
  return String(v == null ? "" : v).trim();
}

function safeStr(v) {
  return String(v || "").trim();
}

function safeArr(x) {
  return Array.isArray(x) ? x : [];
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function fmtTime(ts) {
  if (!ts) return "-";

  const n = Number(ts);
  if (!n) return "-";

  const d = new Date(n);

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function deepClone(x) {
  return JSON.parse(JSON.stringify(x == null ? null : x));
}

function isAdminFromAuth(auth) {
  if (!auth) return false;
  if (auth.isAdmin === true || auth.is_admin === true) return true;

  const role = String(auth.role || "").toUpperCase();

  if (role === "ADMIN" || role === "SUPER_ADMIN" || role === "SENIOR_ADMIN") {
    return true;
  }

  const roles = Array.isArray(auth.roles) ? auth.roles : [];
  return roles.map((x) => String(x).toUpperCase()).includes("ADMIN");
}

function is11Digits(v) {
  return /^\d{11}$/.test(String(v || "").trim());
}

function isPhone11(v) {
  const s = String(v || "").replace(/\s+/g, "");

  return s.length === 11;
}

function pickFontSizeByLen(text, rules, fallback) {
  const s = String(text || "");
  const n = s.length;

  for (const r of rules || []) {
    if (n <= r.max) return r.size;
  }

  return fallback;
}

function statusMeta(status, i18n) {
  const t = i18n || {};

  const map = {
    entry_pending: { text: t.statusEntryPending || "Entry pending review", class: "pending" },
    entry_approved: { text: t.statusEntryApproved || "Entry approved", class: "ok" },
    exit_pending: { text: t.statusExitPending || "Exit pending review", class: "pending" },
    exit_approved: { text: t.statusExitApproved || "Exit approved", class: "ok" },
    entry_rejected: { text: t.statusEntryRejected || "Entry rejected", class: "reject" },
    exit_rejected: { text: t.statusExitRejected || "Exit rejected", class: "reject" },
    cancelled: { text: t.statusCancelled || "Cancelled", class: "cancel" },
    submitted: { text: t.statusEntryPending || "Entry pending review", class: "pending" }
  };

  return map[status] || { text: t.statusUnknown || "Unknown status", class: "pending" };
}

function adminRoleToText(role, i18n) {
  const t = i18n || {};

  if (role === "SUPER_ADMIN") return t.roleSuper || "Super Admin";
  if (role === "SENIOR_ADMIN") return t.roleSenior || "Senior Admin";
  if (role === "ADMIN") return t.roleAdmin || "Admin";

  return t.roleAdmin || "Admin";
}

function userRoleToText(role, i18n) {
  const t = i18n || {};

  if (role === "logistics") return t.roleLogistics || "Logistics";
  if (role === "supplier") return t.roleSupplier || "Supplier";
  if (role === "visitor") return t.roleVisitor || "Visitor";

  return t.roleUnknown || "Unknown";
}

function managedRolesText(arr, i18n) {
  const list = safeArr(arr);
  const t = i18n || {};

  if (list.length === 0) {
    return t.allManagedRoles || "All";
  }

  return list.map((x) => {
    if (x === "logistics") return t.roleLogistics || "Logistics";
    if (x === "supplier") return t.roleSupplier || "Supplier";
    if (x === "visitor") return t.roleVisitor || "Visitor";

    return x;
  }).join(" / ");
}

function sceneText(scene, i18n) {
  const t = i18n || {};

  if (scene === "entry") return t.sceneEntry || "Entry";
  if (scene === "exit") return t.sceneExit || "Exit";

  return t.unknown || "Unknown";
}

function decisionText(decision, i18n) {
  const t = i18n || {};

  if (decision === "approve") return t.decisionApprove || "Approve";
  if (decision === "reject") return t.decisionReject || "Reject";

  return t.unknown || "Unknown";
}

function normalizeDraftObject(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  if (parsed.form && typeof parsed.form === "object") return parsed.form;

  return parsed;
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

function pickAttachmentPath(item) {
  const it = item || {};

  return String(
    it.url ||
    it.path ||
    it.tempFilePath ||
    it.localPath ||
    ""
  ).trim();
}

function pickAttachmentFileId(item) {
  const it = item || {};
  const direct = String(it.fileId || it.fileID || "").trim();

  if (direct) return direct;

  const url = String(it.url || "").trim();

  if (isCloudFileId(url)) return url;

  return "";
}

function pickAttachmentName(item, fallbackKey) {
  const it = item || {};

  return String(it.name || it.fileName || `${fallbackKey || "file"}-${Date.now()}`).trim();
}

function normalizeContentLangOptions(opts) {
  const cleaned = safeArr(opts)
    .map((x) => ({
      code: String((x && x.code) || "").trim(),
      label: String((x && x.label) || "").trim()
    }))
    .filter((x) => x.code);

  return cleaned.length ? cleaned : [{ code: "eng", label: "English" }];
}

function firstLangCode(opts) {
  const arr = safeArr(opts);

  return String((arr[0] && arr[0].code) || "eng");
}

function emptyLangTextMap(opts) {
  const out = {};

  safeArr(opts).forEach((x) => {
    if (x && x.code) out[x.code] = "";
  });

  return out;
}

function guidesEqual(a, b) {
  return JSON.stringify(a || {}) === JSON.stringify(b || {});
}

module.exports = {
  safeTrim,
  safeStr,
  safeArr,
  pad2,
  fmtTime,
  deepClone,

  isAdminFromAuth,
  is11Digits,
  isPhone11,
  pickFontSizeByLen,

  statusMeta,
  adminRoleToText,
  userRoleToText,
  managedRolesText,
  sceneText,
  decisionText,

  normalizeDraftObject,
  isCloudFileId,
  isLocalDraftPath,
  pickAttachmentPath,
  pickAttachmentFileId,
  pickAttachmentName,

  normalizeContentLangOptions,
  firstLangCode,
  emptyLangTextMap,
  guidesEqual
};