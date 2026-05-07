// miniprogram/pages/entry_info/entry_info.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const { parseMarkdown } = require("../../utils/md");
const {
  getTempUrlByFileId,
  downloadToTempFile,
  openDocumentFile,
  openImageUrl,
  inferFileExt,
  isImageExt
} = require("../../utils/draft-upload");

function pad2(n) {
  return String(n).padStart(2, "0");
}

function fmtTime(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  const hh = pad2(d.getHours());
  const mm = pad2(d.getMinutes());

  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function fmtLiveClock(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  const hh = pad2(d.getHours());
  const mm = pad2(d.getMinutes());
  const ss = pad2(d.getSeconds());

  return {
    dateText: `${y}-${m}-${day}`,
    timeText: `${hh}:${mm}:${ss}`,
    subText: "Live time refreshes every second"
  };
}

function statusMeta(status, i18n) {
  const map = {
    entry_pending: { text: i18n.statusEntryPending || "Entry pending review", class: "pending" },
    entry_approved: { text: i18n.statusEntryApproved || "Entry approved", class: "ok" },
    exit_pending: { text: i18n.statusExitPending || "Exit pending review", class: "pending" },
    exit_approved: { text: i18n.statusExitApproved || "Exit approved", class: "ok" },
    entry_rejected: { text: i18n.statusEntryRejected || "Entry rejected", class: "reject" },
    exit_rejected: { text: i18n.statusExitRejected || "Exit rejected", class: "reject" },
    cancelled: { text: i18n.statusCancelled || "Cancelled", class: "cancel" },
    submitted: { text: i18n.statusEntryPending || "Entry pending review", class: "pending" }
  };

  return map[status] || { text: i18n.statusUnknown || "Unknown status", class: "pending" };
}

function pickFontSizeByLen(text, rules, fallback) {
  const s = String(text || "");
  const n = s.length;

  for (const r of rules) {
    if (n <= r.max) return r.size;
  }

  return fallback;
}

function computeApplyExitBtnFontSize(i18n) {
  const text = (i18n && i18n.applyExit) || "Apply Exit";

  return pickFontSizeByLen(
    text,
    [
      { max: 6, size: 46 },
      { max: 10, size: 40 },
      { max: 14, size: 34 },
      { max: 99, size: 30 }
    ],
    30
  );
}

function safeStr(x) {
  return String(x || "").trim();
}

function safeArr(x) {
  return Array.isArray(x) ? x : [];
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

function normalizeContents(contents) {
  if (Array.isArray(contents)) {
    return contents.map((x) => safeStr(x)).filter(Boolean);
  }

  const s = safeStr(contents);
  return s ? [s] : [];
}

function pickItemFileId(it) {
  return safeStr(
    (it && (
      it.fileId ||
      it.fileID
    )) || ""
  );
}

function pickItemName(it, fallback) {
  return safeStr(
    (it && (
      it.name ||
      it.fileName ||
      it.title
    )) || fallback || ""
  );
}

function normalizeImageItems(items) {
  return safeArr(items)
    .map((it) => {
      if (typeof it === "string") {
        return {
          url: safeStr(it),
          fileId: "",
          name: ""
        };
      }

      return {
        url: safeStr(it && it.url),
        fileId: pickItemFileId(it),
        name: pickItemName(it, ""),
        desc: safeStr(it && it.desc)
      };
    })
    .filter((it) => it.url || it.fileId);
}

function normalizeFileItems(items) {
  return safeArr(items)
    .map((it) => {
      if (typeof it === "string") {
        return {
          url: safeStr(it),
          fileId: "",
          name: safeStr(it)
        };
      }

      return {
        url: safeStr(it && it.url),
        fileId: pickItemFileId(it),
        name: pickItemName(it, safeStr(it && it.url)),
        desc: safeStr(it && it.desc)
      };
    })
    .filter((it) => it.url || it.fileId);
}

function normalizeEntryBlocks(rawBlocks, fallbackBlocks) {
  const src = safeArr(rawBlocks);
  const out = [];

  src.forEach((b, blockIndex) => {
    const type = safeStr(b && b.type).toLowerCase();
    const title = safeStr(b && b.title);
    const blockId = safeStr(b && b._id) || `legacy_block_${blockIndex}_${Date.now()}`;

    if (type === "text") {
      const contents = normalizeContents(b && b.contents);
      const items = contents.map((text, idx) => ({
        _id: `${blockId}_text_${idx}`,
        type: "text",
        text,
        mdBlocks: parseMarkdown(text)
      }));

      if (title || items.length) {
        out.push({ _id: blockId, title, items });
      }

      return;
    }

    if (type === "images" || type === "image") {
      const items = normalizeImageItems((b && b.items) || (b && b.images))
        .map((it, idx) => ({
          _id: `${blockId}_image_${idx}`,
          type: "image",
          url: it.url,
          fileId: it.fileId,
          name: it.name,
          desc: it.desc
        }));

      if (title || items.length) {
        out.push({ _id: blockId, title, items });
      }

      return;
    }

    if (type === "files" || type === "file") {
      const items = normalizeFileItems((b && b.items) || (b && b.files))
        .map((it, idx) => ({
          _id: `${blockId}_file_${idx}`,
          type: "file",
          url: it.url,
          fileId: it.fileId,
          name: it.name,
          desc: it.desc
        }));

      if (title || items.length) {
        out.push({ _id: blockId, title, items });
      }
    }
  });

  return out.length ? out : fallbackBlocks;
}

function pickLangTextMap(mapObj, lang, defaultLang) {
  const map = mapObj || {};
  const want = safeStr(lang) || "eng";
  const def = safeStr(defaultLang) || "eng";

  return safeStr(
    map[want] ||
    map[def] ||
    map.eng ||
    map.cht ||
    map.chs ||
    ""
  );
}

function normalizeGuideBlocksForView(guide, lang, fallbackBlocks) {
  const g = guide || {};
  const defaultLang = safeStr(g.defaultLang) || "eng";
  const blocks = safeArr(g.blocks);
  const out = [];

  blocks.forEach((b) => {
    const title = pickLangTextMap(b && b.titleByLang, lang, defaultLang);
    const items = [];

    safeArr(b && b.items).forEach((it) => {
      const type = safeStr(it && it.type).toLowerCase();

      if (type === "text") {
        const text = pickLangTextMap(it && it.textByLang, lang, defaultLang);

        if (text) {
          items.push({
            _id: safeStr(it && it._id),
            type: "text",
            text,
            mdBlocks: parseMarkdown(text)
          });
        }

        return;
      }

      if (type === "image") {
        const url = safeStr(it && it.url);
        const fileId = pickItemFileId(it);
        const name = pickItemName(it, "");

        if (url || fileId) {
          items.push({
            _id: safeStr(it && it._id),
            type: "image",
            url,
            fileId,
            name
          });
        }

        return;
      }

      if (type === "file") {
        const url = safeStr(it && it.url);
        const fileId = pickItemFileId(it);
        const name = pickItemName(it, url);

        if (url || fileId) {
          items.push({
            _id: safeStr(it && it._id),
            type: "file",
            url,
            fileId,
            name
          });
        }
      }
    });

    if (title || items.length) {
      out.push({
        _id: safeStr(b && b._id),
        title,
        items
      });
    }
  });

  return out.length ? out : fallbackBlocks;
}

function buildFallbackBlocks(ev, i18n) {
  const blocks = [];

  if (safeStr(ev.entryGateText)) {
    blocks.push({
      _id: `fb_${Date.now()}_1`,
      title: i18n.gateTitle || "Entry Gate",
      items: [
        {
          _id: `fbi_${Date.now()}_1`,
          type: "text",
          text: ev.entryGateText,
          mdBlocks: parseMarkdown(ev.entryGateText)
        }
      ]
    });
  }

  if (safeStr(ev.entryNoteText)) {
    blocks.push({
      _id: `fb_${Date.now()}_2`,
      title: i18n.noteTitle || "Notes",
      items: [
        {
          _id: `fbi_${Date.now()}_2`,
          type: "text",
          text: ev.entryNoteText,
          mdBlocks: parseMarkdown(ev.entryNoteText)
        }
      ]
    });
  }

  if (safeStr(ev.entryMapUrl)) {
    blocks.push({
      _id: `fb_${Date.now()}_3`,
      title: i18n.mapTitle || "Map",
      items: [
        {
          _id: `fbi_${Date.now()}_3`,
          type: "image",
          url: ev.entryMapUrl,
          fileId: "",
          name: ""
        }
      ]
    });
  }

  if (!blocks.length) {
    const fallbackText = i18n.noteFallback || "Please follow on-site instructions and show this page at the gate.";

    blocks.push({
      _id: `fb_${Date.now()}_4`,
      title: i18n.entryGuideTitle || "Entry Guide",
      items: [
        {
          _id: `fbi_${Date.now()}_4`,
          type: "text",
          text: fallbackText,
          mdBlocks: parseMarkdown(fallbackText)
        }
      ]
    });
  }

  return blocks;
}

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    eventId: "",
    i18n: buildI18n("entryInfo"),
    eventsI18n: buildI18n("events"),

    canSwitchAdmin: false,
    appVersion: APP_VERSION,

    loading: false,
    event: null,
    entryBlocks: [],

    canApplyExit: false,
    showExitPendingHint: false,

    applyExitBtnFontSize: 46,

    clockDateText: "",
    clockTimeText: "",
    clockSubText: "Live time refreshes every second"
  },

  _clockTimer: null,

  onLoad(options) {
    const role = options.role || "logistics";
    const eventId = String(options.eventId || "").trim();
    const i18n = buildI18n("entryInfo");
    const eventsI18n = buildI18n("events");
    const auth = wx.getStorageSync("auth");

    this.setData({
      role,
      eventId,
      i18n,
      eventsI18n,
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION,
      applyExitBtnFontSize: computeApplyExitBtnFontSize(i18n)
    });

    this.updateClock();
  },

  onShow() {
    const i18n = buildI18n("entryInfo");
    const eventsI18n = buildI18n("events");
    const auth = wx.getStorageSync("auth");

    this.setData({
      i18n,
      eventsI18n,
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION,
      applyExitBtnFontSize: computeApplyExitBtnFontSize(i18n)
    });

    this.startClock();
    this.loadEvent();
  },

  onHide() {
    this.stopClock();
  },

  onUnload() {
    this.stopClock();
  },

  onPageScroll(e) {
    const topbar = this.selectComponent("#topbar");

    if (topbar && topbar.onPageScroll) {
      topbar.onPageScroll(e.scrollTop);
    }
  },

  onTopbarLayoutChange(e) {
    applyTopbarLayout(this, e);
  },

  onLangChange() {
    const i18n = buildI18n("entryInfo");
    const eventsI18n = buildI18n("events");
    const auth = wx.getStorageSync("auth");

    this.setData({
      i18n,
      eventsI18n,
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION,
      applyExitBtnFontSize: computeApplyExitBtnFontSize(i18n)
    });

    this.updateClock();
    this.loadEvent();
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  startClock() {
    this.stopClock();
    this.updateClock();

    this._clockTimer = setInterval(() => {
      this.updateClock();
    }, 1000);
  },

  stopClock() {
    if (this._clockTimer) {
      clearInterval(this._clockTimer);
      this._clockTimer = null;
    }
  },

  updateClock() {
    const lang = wx.getStorageSync("lang") || "eng";
    const i18n = this.data.i18n || {};
    const live = fmtLiveClock(Date.now());

    let subText = i18n.liveClockHint || "Live time refreshes every second";

    if (lang === "chs") {
      subText = i18n.liveClockHint || "The current time updates every second";
    } else if (lang === "cht") {
      subText = i18n.liveClockHint || "The current time updates every second";
    }

    this.setData({
      clockDateText: live.dateText,
      clockTimeText: live.timeText,
      clockSubText: subText
    });
  },

  async loadEvent() {
    const { role, eventId } = this.data;

    if (!eventId) {
      this.setData({
        event: null,
        entryBlocks: []
      });
      return;
    }

    this.setData({ loading: true });

    try {
      const res = await callFunction({
        name: "eventGet",
        data: { role, eventId }
      });
      const ev = res && res.event;

      if (!ev) {
        this.setData({
          event: null,
          entryBlocks: [],
          canApplyExit: false,
          showExitPendingHint: false
        });
        return;
      }

      const st = String(ev.status || "entry_pending");
      const meta = statusMeta(st, this.data.eventsI18n);
      const lang = wx.getStorageSync("lang") || "eng";

      const gateText =
        (ev.entry_gate_i18n && ev.entry_gate_i18n[lang]) ||
        ev.entry_gate ||
        "";
      const noteText =
        (ev.entry_note_i18n && ev.entry_note_i18n[lang]) ||
        ev.entry_note ||
        "";

      const mapped = {
        ...ev,
        status: st,
        statusText: meta.text,
        statusClass: meta.class,
        isApproved: st === "entry_approved",
        createdAtText: fmtTime(ev.created_at || Date.now()),

        entryGateText: safeStr(gateText),
        entryNoteText: safeStr(noteText),
        entryMapUrl: safeStr(ev.entry_map_url)
      };

      const fallbackBlocks = buildFallbackBlocks(mapped, this.data.i18n);

      let entryBlocks = [];

      try {
        const guideRes = await callFunction({
          name: "entryGuideGet",
          data: { role }
        });
        const guide = guideRes && guideRes.guide;

        if (guide) {
          entryBlocks = normalizeGuideBlocksForView(guide, lang, fallbackBlocks);
        } else {
          entryBlocks = normalizeEntryBlocks(ev.entry_blocks, fallbackBlocks);
        }
      } catch (_) {
        entryBlocks = normalizeEntryBlocks(ev.entry_blocks, fallbackBlocks);
      }

      this.setData({
        event: mapped,
        entryBlocks,
        canApplyExit: st === "entry_approved",
        showExitPendingHint: st === "exit_pending"
      });
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.i18n.loadFail || "Load failed",
        icon: "none"
      });

      this.setData({
        event: null,
        entryBlocks: [],
        canApplyExit: false,
        showExitPendingHint: false
      });
    } finally {
      this.setData({ loading: false });
    }
  },

  async onTapFile(e) {
    const url = safeStr(e.currentTarget.dataset.url);
    const fileId = safeStr(e.currentTarget.dataset.fileid);
    const name = safeStr(e.currentTarget.dataset.name);

    try {
      if (url) {
        const tempPath = await downloadToTempFile(url);
        await openDocumentFile(tempPath, inferFileExt(name || url || "") || "");
        return;
      }

      if (fileId) {
        const tempUrl = await getTempUrlByFileId(fileId);
        const tempPath = await downloadToTempFile(tempUrl);

        await openDocumentFile(tempPath, inferFileExt(name || tempUrl || "") || "");
        return;
      }

      wx.showToast({
        title: this.data.i18n.openFail || "Open failed",
        icon: "none"
      });
    } catch (e2) {
      wx.showToast({
        title: e2.message || this.data.i18n.openFail || "Open failed",
        icon: "none"
      });
    }
  },

  async onPreviewImage(e) {
    const url = safeStr(e.currentTarget.dataset.url);
    const fileId = safeStr(e.currentTarget.dataset.fileid);
    const name = safeStr(e.currentTarget.dataset.name);

    try {
      if (url) {
        const ext = inferFileExt(name || url);
        const isLocalOrRemote =
          /^https?:\/\//i.test(url) ||
          url.indexOf("wxfile://") === 0 ||
          url.indexOf(wx.env.USER_DATA_PATH) === 0;

        if (isImageExt(ext) || isLocalOrRemote) {
          await openImageUrl(url, [url]);
          return;
        }
      }

      if (fileId) {
        const tempUrl = await getTempUrlByFileId(fileId);

        await openImageUrl(tempUrl, [tempUrl]);
        return;
      }

      throw new Error("Open failed");
    } catch (_) {
      const i18n = this.data.i18n || {};

      wx.showToast({
        title: i18n.openFail || "Open failed",
        icon: "none"
      });
    }
  },

  openMarkdownLink(rawUrl) {
    const url = safeStr(rawUrl);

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
          title: this.data.i18n.fileLinkCopied || "Link copied",
          icon: "none"
        });
      }
    });
  },

  onTapMarkdownInlineLink(e) {
    const url = safeStr(e.currentTarget.dataset.url);

    if (!url) return;

    this.openMarkdownLink(url);
  },

  goOffboarding() {
    wx.navigateTo({
      url: `/pages/offboarding/offboarding?role=${this.data.role}&eventId=${this.data.eventId}`
    });
  }
});