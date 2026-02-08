// miniprogram/pages/admin_safety_rules/admin_safety_rules.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { mdToRichNodes } = require("../../utils/md");

/* =========================
 * Utils
 * ========================= */

function fmtTime(ts) {
  const d = new Date(Number(ts || 0));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function normalizeContentLangs(i18n) {
  const langs = (i18n && i18n.contentLangs) || [];
  if (!Array.isArray(langs) || langs.length === 0) {
    return [
      { code: "eng", label: "English" },
      { code: "chs", label: "简体中文" },
      { code: "cht", label: "繁體中文" }
    ];
  }
  return langs;
}

function pickDefaultLang(contentLangs) {
  return (contentLangs && contentLangs[0] && contentLangs[0].code) || "eng";
}

function trimText(x) {
  return String(x || "").replace(/\s+/g, " ").trim();
}

function computeLangCompleteness(contentLangs, contentByLang) {
  const langs = Array.isArray(contentLangs) ? contentLangs : [];
  const map = contentByLang || {};

  const filled = [];
  const missing = [];

  langs.forEach((l) => {
    const code = l.code;
    const v = trimText(map[code] || "");
    if (v) filled.push(code);
    else missing.push(code);
  });

  const hasAnyContent = filled.length > 0;
  const isIncomplete = hasAnyContent && missing.length > 0;

  return { hasAnyContent, isIncomplete, filledCodes: filled, missingCodes: missing };
}

/* =========================
 * Page
 * ========================= */

Page({
  data: {
    i18n: buildI18n("admin_safety_rules"),
    common: buildI18n("common"),

    contentLangs: [],

    role: "logistics",
    loading: false,
    versions: [],
    activeVersionId: "",

    // list options
    showArchived: false,

    // create
    creating: false,
    createTitle: "",
    editLang: "eng",
    contentByLang: {},
    activeEditText: "",

    // ✅ language completeness UI
    langWarnings: {},        // { eng: true/false, ... } 只對缺的語言標紅
    hasAnyContent: false,    // 是否任一語言有內容
    missingLangLabels: [],   // 顯示在 inline hint

    // edit title modal
    editTitleOpen: false,
    editTitleId: "",
    editTitleValue: "",

    // preview
    previewOpen: false,
    previewTitle: "",
    previewLang: "eng",
    previewContentByLang: {},
    previewNodes: [],
    _previewLoading: false,

    // import-from-role
    importRoleOpen: false,
    importSourceRole: "",      // e.g. "supplier"
    importLoading: false,
    importCandidates: [],      // filtered list (not existing in current role)
    importPreviewFromRole: ""  // internal for preview
  },

  /* =========================
   * Lifecycle / Shell
   * ========================= */

  async onShow() {
    const i18n = buildI18n("admin_safety_rules");
    const contentLangs = normalizeContentLangs(i18n);
    const defaultLang = pickDefaultLang(contentLangs);

    const nextEditLang = this.data.editLang || defaultLang;

    this.setData({
      i18n,
      common: buildI18n("common"),
      contentLangs,
      editLang: nextEditLang,
      activeEditText: (this.data.contentByLang && this.data.contentByLang[nextEditLang]) || ""
    });

    this.refreshLangWarnings();
    await this.load();
    this.ensureImportSourceRole();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    const i18n = buildI18n("admin_safety_rules");
    const contentLangs = normalizeContentLangs(i18n);
    const fallbackLang = pickDefaultLang(contentLangs);

    const editLang = this.data.editLang || fallbackLang;
    const previewLang = this.data.previewLang || fallbackLang;

    this.setData({
      i18n,
      common: buildI18n("common"),
      contentLangs,
      editLang,
      activeEditText: (this.data.contentByLang && this.data.contentByLang[editLang]) || "",
      previewLang
    });

    this.refreshLangWarnings();
    if (this.data.previewOpen) this.refreshPreviewNodes();
  },

  onLogout() {},

  /* =========================
   * Data Loading
   * ========================= */

  async setRole(e) {
    const role = e.currentTarget.dataset.role;
    if (!role || role === this.data.role) return;
    this.setData({ role });
    await this.load();
    this.ensureImportSourceRole();
  },

  async onToggleArchived(e) {
    const checked = !!(e && e.detail && e.detail.value);
    this.setData({ showArchived: checked });
    await this.load();
  },

  async load() {
    this.setData({ loading: true });
    try {
      const res = await callFunction({
        name: "adminSafetyRulesList",
        data: { role: this.data.role, includeArchived: this.data.showArchived }
      });

      const list = (res && res.versions) || [];
      const mapped = list.map((x) => ({
        ...x,
        createdAtText: fmtTime(x.created_at || 0)
      }));

      this.setData({
        versions: mapped,
        activeVersionId: String((res && res.activeVersionId) || "")
      });
    } catch (e) {
      wx.showToast({ title: e.message || "Load failed", icon: "none" });
      this.setData({ versions: [], activeVersionId: "" });
    } finally {
      this.setData({ loading: false });
    }
  },

  /* =========================
   * Language Completeness
   * ========================= */

  refreshLangWarnings() {
    const langs = this.data.contentLangs || [];
    const contentByLang = this.data.contentByLang || {};
    const { hasAnyContent, isIncomplete, missingCodes } = computeLangCompleteness(langs, contentByLang);

    const warnings = {};
    if (isIncomplete) {
      missingCodes.forEach((c) => (warnings[c] = true));
    }

    const missingLabels = isIncomplete
      ? missingCodes
          .map((code) => {
            const obj = (langs || []).find((x) => x && x.code === code);
            return obj ? obj.label : code;
          })
          .filter(Boolean)
      : [];

    this.setData({
      langWarnings: warnings,
      hasAnyContent,
      missingLangLabels: missingLabels
    });
  },

  async confirmIncompleteBeforeCreate() {
    const langs = this.data.contentLangs || [];
    const contentByLang = this.data.contentByLang || {};
    const { hasAnyContent, isIncomplete, missingCodes } = computeLangCompleteness(langs, contentByLang);

    // 沒內容 or 已完整：不需要確認
    if (!hasAnyContent || !isIncomplete) return true;

    const missingLabels = missingCodes
      .map((code) => {
        const obj = (langs || []).find((x) => x && x.code === code);
        return obj ? obj.label : code;
      })
      .filter(Boolean);

    const title = this.data.i18n.missingLangTitle || "Missing languages";
    const prefix = this.data.i18n.missingLangMsgPrefix || "Missing content for:";
    const msg = `${prefix}\n${missingLabels.join(" / ")}`;

    try {
      const res = await new Promise((resolve, reject) => {
        wx.showModal({
          title,
          content: msg,
          showCancel: true,
          cancelText: this.data.i18n.missingLangGoFill || "Go fill",
          confirmText: this.data.i18n.missingLangCreateAnyway || "Create anyway",
          success: resolve,
          fail: reject
        });
      });

      if (res && res.confirm) {
        // 使用者選擇仍要建立
        return true;
      }

      // 使用者選擇去補齊：切到第一個缺的語言
      const firstMissing = missingCodes[0];
      if (firstMissing) {
        const nextText = String((contentByLang && contentByLang[firstMissing]) || "");
        this.setData({ editLang: firstMissing, activeEditText: nextText });
      }
      return false;
    } catch (e) {
      // modal fail 或 cancel：視為不建立
      return false;
    }
  },

  /* =========================
   * Version Actions (ActionSheet)
   * ========================= */

  async openActions(e) {
    const id = String(e.currentTarget.dataset.id || "").trim();
    if (!id) return;

    const isArchived = String(e.currentTarget.dataset.arch || "") === "true";
    const isActive = String(e.currentTarget.dataset.active || "") === "true";

    const items = [];
    if (!isArchived) items.push({ key: "publish", label: this.data.i18n.publish || "Publish" });
    items.push({ key: "editTitle", label: this.data.i18n.editTitle || "Edit title" });

    if (!isActive) {
      items.push({
        key: isArchived ? "unarchive" : "archive",
        label: isArchived ? (this.data.i18n.unarchive || "Unarchive") : (this.data.i18n.archive || "Archive")
      });
    }

    items.push({ key: "copyId", label: this.data.i18n.copyId || "Copy ID" });

    const itemList = items.map((x) => x.label);

    try {
      const res = await new Promise((resolve, reject) => {
        wx.showActionSheet({ itemList, success: resolve, fail: reject });
      });

      const tapIndex = res && typeof res.tapIndex === "number" ? res.tapIndex : -1;
      const chosen = items[tapIndex];
      if (!chosen) return;

      if (chosen.key === "publish") return await this.publishById(id);
      if (chosen.key === "editTitle") return this.openEditTitleById(id);
      if (chosen.key === "archive") return await this.setArchivedById(id, true);
      if (chosen.key === "unarchive") return await this.setArchivedById(id, false);
      if (chosen.key === "copyId") return wx.setClipboardData({ data: id });
    } catch (err) {
      const msg = (err && (err.errMsg || err.message)) || "";
      if (msg.includes("cancel")) return;
      wx.showToast({ title: this.data.i18n.actionFail || "Action failed", icon: "none" });
    }
  },

  async publishById(id) {
    try {
      await callFunction({
        name: "adminSafetyRulesPublish",
        data: { role: this.data.role, id }
      });
      wx.showToast({ title: this.data.i18n.published || "Published", icon: "success" });
      await this.load();
    } catch (err) {
      wx.showToast({ title: err.message || "Publish failed", icon: "none" });
    }
  },

  async setArchivedById(id, archived) {
    try {
      await callFunction({
        name: "adminSafetyRulesSetArchived",
        data: { role: this.data.role, id, archived: !!archived }
      });

      wx.showToast({
        title: archived ? (this.data.i18n.archived || "Archived") : (this.data.i18n.unarchived || "Unarchived"),
        icon: "success"
      });

      await this.load();
    } catch (err) {
      wx.showToast({ title: err.message || "Update failed", icon: "none" });
    }
  },

  /* =========================
   * Edit Title Modal
   * ========================= */

  openEditTitleById(id) {
    const v = (this.data.versions || []).find((x) => x && x._id === id);
    this.setData({
      editTitleOpen: true,
      editTitleId: id,
      editTitleValue: (v && (v.title || "")) || ""
    });
  },

  closeEditTitle() {
    this.setData({ editTitleOpen: false, editTitleId: "", editTitleValue: "" });
  },

  onEditTitleInput(e) {
    this.setData({ editTitleValue: (e && e.detail && e.detail.value) || "" });
  },

  async saveEditTitle() {
    const id = String(this.data.editTitleId || "").trim();
    const title = String(this.data.editTitleValue || "").trim();
    if (!id) return;

    if (!title) {
      wx.showToast({ title: this.data.i18n.errNeedTitle || "Missing title", icon: "none" });
      return;
    }

    try {
      await callFunction({
        name: "adminSafetyRulesRenameTitle",
        data: { role: this.data.role, id, title }
      });

      wx.showToast({ title: this.data.i18n.saved || "Saved", icon: "success" });
      this.closeEditTitle();
      await this.load();
    } catch (err) {
      wx.showToast({ title: err.message || "Save failed", icon: "none" });
    }
  },

  /* =========================
   * Import From Another Role
   * ========================= */

  ensureImportSourceRole() {
    const roles = ["logistics", "supplier", "visitor"];
    const cur = this.data.role;
    const pick = roles.find((r) => r !== cur) || "logistics";
    const now = this.data.importSourceRole;
    if (!now || now === cur) {
      this.setData({ importSourceRole: pick });
    }
  },

  openImportRole() {
    this.ensureImportSourceRole();
    this.setData({
      importRoleOpen: true,
      importCandidates: []
    });
    this.refreshImportCandidates();
  },

  closeImportRole() {
    this.setData({
      importRoleOpen: false,
      importLoading: false,
      importCandidates: []
    });
  },

  setImportSourceRole(e) {
    const role = String((e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.role) || "").trim();
    if (!role) return;
    if (role === this.data.role) return;
    if (role === this.data.importSourceRole) return;

    this.setData({ importSourceRole: role, importCandidates: [] });
    this.refreshImportCandidates();
  },

  async refreshImportCandidates() {
    const fromRole = this.data.importSourceRole;
    const toRole = this.data.role;
    if (!fromRole || fromRole === toRole) return;

    // current role existing ids
    const existing = new Set((this.data.versions || []).map((x) => String(x && x._id || "")).filter(Boolean));

    this.setData({ importLoading: true });

    try {
      // ✅ reuse existing list API to list source role versions (includeArchived = false)
      const res = await callFunction({
        name: "adminSafetyRulesList",
        data: { role: fromRole, includeArchived: false }
      });

      const list = (res && res.versions) || [];
      const mapped = list
        .map((x) => ({ ...x, createdAtText: fmtTime(x.created_at || 0) }))
        .filter((x) => x && x._id && !existing.has(String(x._id))); // ✅ filter duplicates

      this.setData({ importCandidates: mapped });
    } catch (e) {
      wx.showToast({ title: e.message || (this.data.i18n.importFromRoleLoadFail || "Load failed"), icon: "none" });
      this.setData({ importCandidates: [] });
    } finally {
      this.setData({ importLoading: false });
    }
  },

  // ✅ preview a version from another role (temporarily switch request role)
  async previewImportCandidate(e) {
    const id = String(e.currentTarget.dataset.id || "").trim();
    const fromRole = String(e.currentTarget.dataset.role || "").trim();
    if (!id || !fromRole) return;

    // call openPreview but with explicit role
    await this.openPreview({ currentTarget: { dataset: { id, role: fromRole } } });
  },

  async confirmImportCandidate(e) {
    const id = String(e.currentTarget.dataset.id || "").trim();
    const fromRole = String(e.currentTarget.dataset.role || "").trim();
    const toRole = this.data.role;

    if (!id || !fromRole || fromRole === toRole) return;

    const title = this.data.i18n.importConfirmTitle || "Import version";
    const msgPrefix = this.data.i18n.importConfirmMsgPrefix || "Import this version to current role?";
    const msg = `${msgPrefix}\n${id}`;

    try {
      const res = await new Promise((resolve, reject) => {
        wx.showModal({
          title,
          content: msg,
          showCancel: true,
          cancelText: this.data.i18n.cancel || "Cancel",
          confirmText: this.data.i18n.import || "Import",
          success: resolve,
          fail: reject
        });
      });

      if (!res || !res.confirm) return;

      await this.importFromRoleById(fromRole, toRole, id);
    } catch (err) {
      // ignore cancel
    }
  },

  async importFromRoleById(fromRole, toRole, id) {
    try {
      await callFunction({
        name: "adminSafetyRulesImportFromRole",
        data: { fromRole, toRole, id }
      });

      wx.showToast({ title: this.data.i18n.imported || "Imported", icon: "success" });

      // refresh current role list
      await this.load();

      // refresh candidates list (so it disappears)
      await this.refreshImportCandidates();
    } catch (e) {
      const msg = e && e.message ? e.message : (this.data.i18n.importFail || "Import failed");
      wx.showToast({ title: msg, icon: "none" });
    }
  },  

  /* =========================
   * Create / Edit Content
   * ========================= */

  onTitle(e) {
    this.setData({ createTitle: e.detail.value });
  },

  setEditLang(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    if (!lang || lang === this.data.editLang) return;

    const contentByLang = this.data.contentByLang || {};
    this.setData({
      editLang: lang,
      activeEditText: String(contentByLang[lang] || "")
    });
  },

  onContent(e) {
    const v = (e && e.detail && e.detail.value) || "";
    const lang = this.data.editLang || "eng";

    const contentByLang = { ...(this.data.contentByLang || {}) };
    contentByLang[lang] = v;

    this.setData({ contentByLang, activeEditText: v });
    this.refreshLangWarnings();
  },

  async importFile() {
    try {
      const lang = this.data.editLang || "eng";

      const chooseRes = await new Promise((resolve, reject) => {
        wx.chooseMessageFile({
          count: 1,
          type: "file",
          extension: ["md", "txt"],
          success: resolve,
          fail: reject
        });
      });

      const file = chooseRes && chooseRes.tempFiles && chooseRes.tempFiles[0];
      if (!file || !file.path) return;

      const name = String(file.name || "");
      const size = Number(file.size || 0);
      if (size > 1024 * 1024) {
        wx.showToast({ title: this.data.i18n.importTooLarge || "File too large", icon: "none" });
        return;
      }

      const ext = (name.split(".").pop() || "").toLowerCase();
      if (ext !== "md" && ext !== "txt") {
        wx.showToast({ title: this.data.i18n.importBadExt || "Only .md/.txt", icon: "none" });
        return;
      }

      const fsm = wx.getFileSystemManager();
      const text = await new Promise((resolve, reject) => {
        fsm.readFile({
          filePath: file.path,
          encoding: "utf8",
          success: (r) => resolve((r && r.data) || ""),
          fail: reject
        });
      });

      const content = String(text || "");
      const contentByLang = { ...(this.data.contentByLang || {}) };
      contentByLang[lang] = content;

      this.setData({ contentByLang, activeEditText: content });
      this.refreshLangWarnings();

      wx.showToast({
        title: (this.data.i18n.importOk || "Imported") + (name ? `: ${name}` : ""),
        icon: "success"
      });
    } catch (e) {
      const msg = (e && (e.errMsg || e.message)) || "";
      if (msg.includes("cancel")) return;
      wx.showToast({ title: this.data.i18n.importFail || "Import failed", icon: "none" });
    }
  },

  async create() {
    if (this.data.creating) return;

    const title = String(this.data.createTitle || "").trim();
    const contentByLang = this.data.contentByLang || {};
    const langs = this.data.contentLangs || [];

    const hasAny = langs.some((x) => trimText(contentByLang[x.code] || ""));
    if (!hasAny) {
      wx.showToast({ title: this.data.i18n.errNeedContent || "Missing content", icon: "none" });
      return;
    }

    // ✅ NEW: language completeness confirm
    const okToCreate = await this.confirmIncompleteBeforeCreate();
    if (!okToCreate) return;

    const payload = { role: this.data.role, title, rulesFormat: "md" };
    payload.contentEng = String(contentByLang.eng || "");
    payload.contentChs = String(contentByLang.chs || "");
    payload.contentCht = String(contentByLang.cht || "");

    this.setData({ creating: true });
    try {
      await callFunction({ name: "adminSafetyRulesCreate", data: payload });

      wx.showToast({ title: this.data.i18n.created || "Created", icon: "success" });

      const cleared = { ...(this.data.contentByLang || {}) };
      (langs || []).forEach((x) => (cleared[x.code] = ""));

      this.setData({
        createTitle: "",
        contentByLang: cleared,
        activeEditText: ""
      });

      this.refreshLangWarnings();
      await this.load();
    } catch (e) {
      wx.showToast({ title: e.message || "Create failed", icon: "none" });
    } finally {
      this.setData({ creating: false });
    }
  },

  /* =========================
   * Preview
   * ========================= */

  async openPreview(e) {
    const id = String(e.currentTarget.dataset.id || "").trim();
    if (!id) return;
    if (this.data._previewLoading) return;

    // ✅ NEW: allow preview from other role
    const reqRole = String(e.currentTarget.dataset.role || "").trim() || this.data.role;

    const v = (this.data.versions || []).find((x) => x && x._id === id);
    const title = (v && (v.title || v._id)) || id;

    const langs = this.data.contentLangs || [];
    const defaultLang = pickDefaultLang(langs);

    this.setData({
      _previewLoading: true,
      previewOpen: true,
      previewTitle: title,
      previewLang: defaultLang,
      previewContentByLang: {},
      previewNodes: []
    });

    try {
      const res = await callFunction({
        name: "adminSafetyRulesGet",
        data: { role: this.data.role, id }
      });

      const ver = res && res.version ? res.version : null;
      const contentByLang = (ver && ver.contentByLang) || {};

      this.setData({ previewContentByLang: contentByLang });
      this.refreshPreviewNodes();
    } catch (err) {
      wx.showToast({
        title:
          (this.data.i18n.errLoadVersionFail || "Load version failed") +
          (err && err.message ? `: ${err.message}` : ""),
        icon: "none"
      });
      this.setData({ previewOpen: false });
    } finally {
      this.setData({ _previewLoading: false });
    }
  },

  setPreviewLang(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    if (!lang || lang === this.data.previewLang) return;
    this.setData({ previewLang: lang });
    this.refreshPreviewNodes();
  },

  refreshPreviewNodes() {
    const lang = this.data.previewLang || "eng";
    const m = this.data.previewContentByLang || {};
    const md = String(m[lang] || "").trim();
    this.setData({ previewNodes: mdToRichNodes(md || "") });
  },

  closePreview() {
    this.setData({ previewOpen: false });
  },

  noop() {}
});
