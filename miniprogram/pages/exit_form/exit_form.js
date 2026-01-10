// miniprogram/pages/exit_form/exit_form.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");

function exitDraftKey(role, eventId) { return `EX_DRAFT_V1_${role}_${eventId}`; }
function exitDoneKey(role, eventId) { return `EX_DONE_V1_${role}_${eventId}`; }
function exitRecordIdKey(role, eventId) { return `EX_RECORD_ID_V1_${role}_${eventId}`; }

function safeTrim(v) { return String(v == null ? "" : v).trim(); }

const DEFAULT_FORM = {
  waybillNo: "",
  cargoOutInfo: "",
  attachments: []
};

function normalizeDraftObject(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  if (parsed.form && typeof parsed.form === "object") return parsed.form;
  return parsed;
}

function validateForm(form, i18n) {
  if (!safeTrim(form.waybillNo)) return i18n.errWaybillNo || "Missing waybill number";
  if (!safeTrim(form.cargoOutInfo)) return i18n.errCargoOutInfo || "Missing cargo info";
  if (!Array.isArray(form.attachments) || form.attachments.length === 0) return i18n.errAttachments || "Missing attachment";
  return "";
}

Page({
  data: {
    role: "logistics",
    eventId: "",
    i18n: buildI18n("exitForm"),

    submitting: false,
    form: { ...DEFAULT_FORM }
  },

  _autosaveTimer: null,

  onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();

    this.setData({
      role,
      eventId,
      i18n: buildI18n("exitForm"),
      form: this.loadDraft(role, eventId)
    });
  },

  onShow() {
    this.setData({ i18n: buildI18n("exitForm") });
  },

  onHide() { this.saveDraftNow(); },
  onUnload() { this.saveDraftNow(); },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");
    if (topbar && topbar.onPageScroll) topbar.onPageScroll(e.scrollTop);
  },

  onLangChange() {
    this.setData({ i18n: buildI18n("exitForm") });
  },

  onLogout() {},

  loadDraft(role, eventId) {
    try {
      const raw = wx.getStorageSync(exitDraftKey(role, eventId));
      if (!raw) return { ...DEFAULT_FORM };

      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      const obj = normalizeDraftObject(parsed);

      return { ...DEFAULT_FORM, ...(obj || {}) };
    } catch (e) {
      return { ...DEFAULT_FORM };
    }
  },

  queueAutosave() {
    if (this._autosaveTimer) clearTimeout(this._autosaveTimer);
    this._autosaveTimer = setTimeout(() => {
      this.saveDraftNow();
      this._autosaveTimer = null;
    }, 600);
  },

  saveDraftNow() {
    try {
      const { role, eventId } = this.data;
      wx.setStorageSync(exitDraftKey(role, eventId), JSON.stringify(this.data.form || {}));
    } catch (e) {}
  },

  clearDraft() {
    try {
      wx.removeStorageSync(exitDraftKey(this.data.role, this.data.eventId));
    } catch (e) {}
  },

  onInput(e) {
    const k = e.currentTarget.dataset.k;
    const v = e.detail.value;
    this.setData({ [`form.${k}`]: v });
    this.queueAutosave();
  },

  async pickImage() {
    try {
      const res = await wx.chooseMedia({ count: 9, mediaType: ["image"], sourceType: ["camera", "album"] });
      const files = (res.tempFiles || []).map((f, idx) => ({
        name: `exit-image-${Date.now()}-${idx + 1}`,
        type: "image",
        url: f.tempFilePath
      }));
      this.setData({ "form.attachments": (this.data.form.attachments || []).concat(files) });
      this.queueAutosave();
    } catch (e) {}
  },

  async pickFile() {
    try {
      const res = await wx.chooseMessageFile({ count: 9, type: "file" });
      const files = (res.tempFiles || []).map((f) => ({
        name: f.name || `exit-file-${Date.now()}`,
        type: "file",
        url: f.path
      }));
      this.setData({ "form.attachments": (this.data.form.attachments || []).concat(files) });
      this.queueAutosave();
    } catch (e) {}
  },

  removeFile(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const arr = (this.data.form.attachments || []).slice();
    if (idx >= 0 && idx < arr.length) arr.splice(idx, 1);
    this.setData({ "form.attachments": arr });
    this.queueAutosave();
  },

  async submit() {
    if (this.data.submitting) return;

    if (this.data.role !== "logistics") return;

    const err = validateForm(this.data.form, this.data.i18n);
    if (err) {
      wx.showToast({ title: err, icon: "none" });
      return;
    }

    this.setData({ submitting: true });
    try {
      const payload = {
        role: this.data.role,
        eventId: this.data.eventId,
        form: this.data.form,
        ts: Date.now()
      };

      const res = await callFunction({ name: "exitFormSubmit", data: payload });

      // ✅ mark done + store record id (per event)
      wx.setStorageSync(exitDoneKey(this.data.role, this.data.eventId), true);
      if (res && res.id) wx.setStorageSync(exitRecordIdKey(this.data.role, this.data.eventId), res.id);

      // ✅ keep draft
      this.saveDraftNow();

      wx.showToast({ title: this.data.i18n.savedOk || "Saved", icon: "success" });
      setTimeout(() => wx.navigateBack({ delta: 1 }), 300);

    } catch (e) {
      wx.showToast({ title: e.message || "Submit failed", icon: "none" });
    } finally {
      this.setData({ submitting: false });
    }
  },

  resetPage() {
    const i18n = this.data.i18n || {};
    wx.showModal({
      title: i18n.resetTitle || "Reset",
      content: i18n.resetConfirm || "Reset all fields on this page?",
      confirmText: i18n.resetOk || "Reset",
      cancelText: i18n.resetCancel || "Cancel",
      success: (res) => {
        if (!res.confirm) return;
        this.setData({ form: { ...DEFAULT_FORM } });
        this.clearDraft();
        wx.showToast({ title: i18n.resetDone || "Reset", icon: "success" });
      }
    });
  }
});
