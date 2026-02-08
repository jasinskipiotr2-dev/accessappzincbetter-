// miniprogram/pages/admin_safety_rules/admin_safety_rules.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { mdToRichNodes } = require("../../utils/md");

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
  // fallback 防呆
  if (!Array.isArray(langs) || langs.length === 0) {
    return [
      { code: "eng", label: "English" },
      { code: "chs", label: "简体中文" },
      { code: "cht", label: "繁體中文" }
    ];
  }
  return langs;
}

Page({
  data: {
    i18n: buildI18n("admin_safety_rules"),
    common: buildI18n("common"),

    // ✅ 動態語言清單（來自 i18n）
    contentLangs: [],

    role: "logistics",
    loading: false,
    versions: [],
    activeVersionId: "",

    creating: false,
    createTitle: "",

    // ✅ 以 map 保存每個語言的輸入
    editLang: "eng",
    contentByLang: {},
    activeEditText: "",

    // ✅ Preview
    previewOpen: false,
    previewTitle: "",
    previewLang: "eng",
    previewContentByLang: {},
    previewNodes: [],

    _previewLoading: false
  },

  async onShow() {
    const i18n = buildI18n("admin_safety_rules");
    const contentLangs = normalizeContentLangs(i18n);
    const defaultLang = contentLangs[0].code;

    // 初始化：第一次進來把 editLang 對齊 defaultLang
    const nextEditLang = this.data.editLang || defaultLang;

    this.setData({
      i18n,
      common: buildI18n("common"),
      contentLangs,
      editLang: nextEditLang,
      activeEditText: (this.data.contentByLang && this.data.contentByLang[nextEditLang]) || ""
    });

    await this.load();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    // UI 語言切換時：label 要更新，但「內容輸入」不能丟
    const i18n = buildI18n("admin_safety_rules");
    const contentLangs = normalizeContentLangs(i18n);
    const fallbackLang = (contentLangs[0] && contentLangs[0].code) || "eng";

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

    // preview modal 若開著，也同步重算 nodes
    if (this.data.previewOpen) {
      this.refreshPreviewNodes();
    }
  },

  onLogout() {},

  async setRole(e) {
    const role = e.currentTarget.dataset.role;
    if (!role || role === this.data.role) return;
    this.setData({ role });
    await this.load();
  },

  async load() {
    this.setData({ loading: true });
    try {
      const res = await callFunction({
        name: "adminSafetyRulesList",
        data: { role: this.data.role }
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

  onTitle(e) {
    this.setData({ createTitle: e.detail.value });
  },

  // ✅ 切換編輯語言：textarea 仍只有一個，但輸入內容保存在 map
  setEditLang(e) {
    const lang = String(e.currentTarget.dataset.lang || "").trim();
    if (!lang || lang === this.data.editLang) return;

    const contentByLang = this.data.contentByLang || {};
    this.setData({
      editLang: lang,
      activeEditText: String(contentByLang[lang] || "")
    });
  },

  // ✅ 單一 textarea input：寫回 contentByLang[editLang]
  onContent(e) {
    const v = (e && e.detail && e.detail.value) || "";
    const lang = this.data.editLang || "eng";

    const contentByLang = { ...(this.data.contentByLang || {}) };
    contentByLang[lang] = v;

    this.setData({
      contentByLang,
      activeEditText: v
    });
  },

  async create() {
    if (this.data.creating) return;

    const title = String(this.data.createTitle || "").trim();
    const contentByLang = this.data.contentByLang || {};
    const langs = this.data.contentLangs || [];

    // ✅ 至少一種語言有內容
    const hasAny = langs.some((x) => String(contentByLang[x.code] || "").trim());
    if (!hasAny) {
      wx.showToast({ title: this.data.i18n.errNeedContent || "Missing content", icon: "none" });
      return;
    }

    // ✅ 送到後端：仍然用 contentEng/contentChs/contentCht 命名（先兼容你現有 handler）
    // 但語言若擴充：你之後可以把後端也改成 contentByLang 直接存
    const payload = {
      role: this.data.role,
      title,
      rulesFormat: "md"
    };

    // 對齊現有 fake handler 的欄位命名：contentEng / contentChs / contentCht
    // （如果未來你新增語言，後端需要一起改成通用 map）
    payload.contentEng = String(contentByLang.eng || "");
    payload.contentChs = String(contentByLang.chs || "");
    payload.contentCht = String(contentByLang.cht || "");

    this.setData({ creating: true });
    try {
      await callFunction({
        name: "adminSafetyRulesCreate",
        data: payload
      });

      wx.showToast({ title: this.data.i18n.created || "Created", icon: "success" });

      // 清空但不影響語言切換
      const cleared = { ...(this.data.contentByLang || {}) };
      (langs || []).forEach((x) => (cleared[x.code] = ""));

      const editLang = this.data.editLang || ((langs[0] && langs[0].code) || "eng");

      this.setData({
        createTitle: "",
        contentByLang: cleared,
        activeEditText: ""
      });

      await this.load();
    } catch (e) {
      wx.showToast({ title: e.message || "Create failed", icon: "none" });
    } finally {
      this.setData({ creating: false });
    }
  },

  async publish(e) {
    const id = String(e.currentTarget.dataset.id || "").trim();
    if (!id) return;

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

  /* ================= Preview (FULL) ================= */

  async openPreview(e) {
    const id = String(e.currentTarget.dataset.id || "").trim();
    if (!id) return;
    if (this.data._previewLoading) return;

    const v = (this.data.versions || []).find((x) => x && x._id === id);
    const title = (v && (v.title || v._id)) || id;

    const langs = this.data.contentLangs || [];
    const defaultLang = (langs[0] && langs[0].code) || "eng";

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

      this.setData({
        previewContentByLang: contentByLang
      });

      this.refreshPreviewNodes();
    } catch (err) {
      wx.showToast({
        title: (this.data.i18n.errLoadVersionFail || "Load version failed") + (err && err.message ? `: ${err.message}` : ""),
        icon: "none"
      });
      // 失敗就關掉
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

    const nodes = mdToRichNodes(md || "");
    this.setData({ previewNodes: nodes });
  },

  closePreview() {
    this.setData({ previewOpen: false });
  },

  noop() {}
});
