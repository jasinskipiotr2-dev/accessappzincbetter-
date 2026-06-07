// miniprogram/pages/onboarding/onboarding.js
import { callFunction } from "../../cloud/index";
const { buildI18n } = require("../../i18n/index");
const { APP_VERSION } = require("../../config/app-version");
const { applyTopbarLayout } = require("../../utils/topbar-layout");
const {
  isAdminFromAuth,
  pickFontSizeByLen
} = require("../../utils/page-common");
const {
  readJsonStorage,
  writeJsonStorage,
  removeStorage,
  canUseWxCloudUpload,
  safeFileName,
  uploadLocalFileToCloud,
  uploadDraftAttachmentList
} = require("../../utils/draft-upload");

function keyBasicDone(role, eventId) {
  return eventId ? `OB_BASIC_DONE_EVT_V1_${eventId}` : `OB_BASIC_DONE_V1_${role}`;
}

function keySafetyDone(role, eventId) {
  return eventId ? `OB_SAFETY_DONE_EVT_V1_${eventId}` : `OB_SAFETY_DONE_V1_${role}`;
}

function keyBasicRecordId(role, eventId) {
  return eventId ? `OB_BASIC_RECORD_ID_EVT_V1_${eventId}` : `OB_BASIC_RECORD_ID_V1_${role}`;
}

function keySafetyRecordId(role, eventId) {
  return eventId ? `OB_SAFETY_RECORD_ID_EVT_V1_${eventId}` : `OB_SAFETY_RECORD_ID_V1_${role}`;
}

function keyBasicDraft(role, eventId) {
  return eventId ? `BF_DRAFT_EVT_V1_${eventId}` : `BF_DRAFT_V1_${role}`;
}

function keySafetyDraft(role, eventId) {
  return eventId ? `SA_DRAFT_EVT_V1_${eventId}` : `SA_DRAFT_V1_${role}`;
}

function keyBasicDirty(eventId) {
  return `BF_DIRTY_EVT_V1_${eventId}`;
}

function keySafetyDirty(eventId) {
  return `SA_DIRTY_EVT_V1_${eventId}`;
}

function clearDraftByRole(role) {
  removeStorage(keyBasicDone(role, ""));
  removeStorage(keySafetyDone(role, ""));
  removeStorage(keyBasicRecordId(role, ""));
  removeStorage(keySafetyRecordId(role, ""));
  removeStorage(keyBasicDraft(role, ""));
  removeStorage(keySafetyDraft(role, ""));
}

function clearOnboardingFlagsOnly(role, eventId) {
  removeStorage(keyBasicDone(role, eventId));
  removeStorage(keySafetyDone(role, eventId));
  removeStorage(keyBasicRecordId(role, eventId));
  removeStorage(keySafetyRecordId(role, eventId));
}

function setBasicDraft(role, eventId, basicFormRecord) {
  const form =
    basicFormRecord && basicFormRecord.form && typeof basicFormRecord.form === "object"
      ? basicFormRecord.form
      : (basicFormRecord || {});

  writeJsonStorage(keyBasicDraft(role, eventId), form);
}

function setSafetyDraft(role, eventId, safetyRecord) {
  const sigFileId = String(
    (safetyRecord && (
      safetyRecord.signatureFileId ||
      safetyRecord.signature_file_id ||
      (safetyRecord.signature && (
        safetyRecord.signature.fileId ||
        safetyRecord.signature.fileID ||
        (safetyRecord.signature.type === "cloudFileID" ? safetyRecord.signature.value : "")
      ))
    )) || ""
  ).trim();

  const signaturePath = String(
    (safetyRecord && (
      safetyRecord.signaturePath ||
      (safetyRecord.signature &&
        safetyRecord.signature.type === "localTempPath" &&
        safetyRecord.signature.value)
    )) || ""
  ).trim();

  const docs = Array.isArray(safetyRecord && safetyRecord.docsSnapshot)
    ? safetyRecord.docsSnapshot
        .filter((x) => x && x.docId)
        .map((x) => ({
          docId: String(x.docId || "").trim(),
          versionId: String(x.versionId || "").trim(),
          versionName: String(x.versionName || "").trim(),
          defaultLang: String(x.defaultLang || "").trim(),
          langUsed: String(x.langUsed || "").trim(),
          title: String(x.title || "").trim(),
          fileName: String(x.fileName || "").trim(),
          fileHash: String(x.fileHash || "").trim(),
          fileId: String(x.fileId || "").trim(),
          localPath: ""
        }))
    : [];

  const readMap = {};

  docs.forEach((d) => {
    readMap[d.docId] = true;
  });

  writeJsonStorage(keySafetyDraft(role, eventId), {
    docs,
    readMap,
    bundleHash: String((safetyRecord && safetyRecord.bundleHash) || "").trim(),

    hasRead: true,
    agreeChecked: true,

    signatureFileId: sigFileId,
    signaturePath: sigFileId ? "" : signaturePath
  });
}

function backToPortalOrEvents(role) {
  const pages = getCurrentPages();

  if (pages && pages.length >= 2) {
    const prev = pages[pages.length - 2];

    if (prev && prev.route === "pages/events/events") {
      wx.navigateBack({ delta: 1 });
      return;
    }

    if (prev && prev.route === "pages/user_home/user_home") {
      wx.navigateBack({ delta: 1 });
      return;
    }
  }

  wx.redirectTo({ url: "/pages/user_home/user_home" });
}

function computeBtnState(isExistingEvent, i18n) {
  const submitText = (isExistingEvent ? (i18n.resubmit || i18n.submit) : i18n.submit) || "Submit";
  const cancelText = i18n.cancelEntry || "Cancel";

  const submitBtnFontSize = pickFontSizeByLen(
    submitText,
    [
      { max: 6, size: 46 },
      { max: 10, size: 40 },
      { max: 14, size: 34 },
      { max: 99, size: 30 }
    ],
    30
  );

  const cancelEntryBtnFontSize = pickFontSizeByLen(
    cancelText,
    [
      { max: 6, size: 40 },
      { max: 10, size: 36 },
      { max: 14, size: 32 },
      { max: 99, size: 30 }
    ],
    30
  );

  return {
    submitText,
    submitBtnFontSize,
    cancelEntryBtnFontSize
  };
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function todayDateKey() {
  const d = new Date();

  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function safeStr(v) {
  return String(v == null ? "" : v).trim();
}

function buildRoleOptions(i18n) {
  return [
    {
      value: "logistics",
      label: i18n.roleLogistics || "Logistics"
    },
    {
      value: "supplier",
      label: i18n.roleSupplier || "Supplier"
    },
    {
      value: "visitor",
      label: i18n.roleVisitor || "Visitor"
    }
  ];
}

function pickEventPlannedEntryDate(ev) {
  return safeStr(
    ev && (
      ev.plannedEntryDate ||
      ev.planned_entry_date ||
      ev.entryDate ||
      ev.entry_date ||
      ""
    )
  );
}

function dateKeyFromParts(year, month, day) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

function parseDateKey(dateKey) {
  const s = safeStr(dateKey);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);

  if (!m) {
    const d = new Date();

    return {
      year: d.getFullYear(),
      month: d.getMonth(),
      day: d.getDate()
    };
  }

  return {
    year: Number(m[1]),
    month: Number(m[2]) - 1,
    day: Number(m[3])
  };
}

function monthTitle(year, month) {
  return `${year}/${pad2(month + 1)}`;
}

function yearTitle(year) {
  return String(year);
}

function yearRangeStart(year) {
  return Math.floor(year / 12) * 12;
}

function isDisabledDatasetValue(v) {
  return v === true || v === "true";
}

function buildCalendarWeekdays(i18n) {
  return [
    i18n.weekSun || "Sun",
    i18n.weekMon || "Mon",
    i18n.weekTue || "Tue",
    i18n.weekWed || "Wed",
    i18n.weekThu || "Thu",
    i18n.weekFri || "Fri",
    i18n.weekSat || "Sat"
  ];
}

function buildCalendarDays(year, month, selectedDate, today) {
  const first = new Date(year, month, 1);
  const firstDay = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevDaysInMonth = new Date(year, month, 0).getDate();

  const out = [];

  for (let i = 0; i < 42; i += 1) {
    const offset = i - firstDay;
    let cellYear = year;
    let cellMonth = month;
    let day = offset + 1;

    if (day <= 0) {
      cellMonth = month - 1;

      if (cellMonth < 0) {
        cellMonth = 11;
        cellYear -= 1;
      }

      day = prevDaysInMonth + day;
    } else if (day > daysInMonth) {
      cellMonth = month + 1;

      if (cellMonth > 11) {
        cellMonth = 0;
        cellYear += 1;
      }

      day -= daysInMonth;
    }

    const date = dateKeyFromParts(cellYear, cellMonth, day);
    const inMonth = cellYear === year && cellMonth === month;

    out.push({
      key: `${cellYear}-${cellMonth}-${day}`,
      date,
      day,
      inMonth,
      disabled: date < today,
      selected: date === selectedDate,
      today: date === today
    });
  }

  return out;
}

function buildCalendarMonths(year, selectedDate, today, i18n) {
  const selected = parseDateKey(selectedDate);
  const todayParts = parseDateKey(today);
  const labels = [
    i18n.monthJan || "Jan",
    i18n.monthFeb || "Feb",
    i18n.monthMar || "Mar",
    i18n.monthApr || "Apr",
    i18n.monthMay || "May",
    i18n.monthJun || "Jun",
    i18n.monthJul || "Jul",
    i18n.monthAug || "Aug",
    i18n.monthSep || "Sep",
    i18n.monthOct || "Oct",
    i18n.monthNov || "Nov",
    i18n.monthDec || "Dec"
  ];

  return labels.map((label, value) => {
    const beforeCurrentMonth =
      year < todayParts.year ||
      (year === todayParts.year && value < todayParts.month);

    return {
      value,
      label,
      disabled: beforeCurrentMonth,
      selected: selected.year === year && selected.month === value
    };
  });
}

function buildCalendarYears(baseYear, selectedDate, today) {
  const selected = parseDateKey(selectedDate);
  const todayParts = parseDateKey(today);
  const start = yearRangeStart(baseYear);

  return Array.from({ length: 12 }).map((_, i) => {
    const value = start + i;

    return {
      value,
      label: String(value),
      disabled: value < todayParts.year,
      selected: selected.year === value
    };
  });
}

function getLocalBasicDraft(role, eventId) {
  const d = readJsonStorage(keyBasicDraft(role, eventId));

  if (!d || typeof d !== "object") return null;

  return d;
}

function getLocalSafetyDraft(role, eventId) {
  const d = readJsonStorage(keySafetyDraft(role, eventId));

  if (!d || typeof d !== "object") return null;

  const docs = Array.isArray(d.docs) ? d.docs : [];
  const readMap = d.readMap || {};
  const computedHasRead = docs.length > 0 && docs.every((x) => x && x.docId && readMap[x.docId]);

  return {
    docs,
    readMap,
    bundleHash: String(d.bundleHash || "").trim(),

    hasRead: !!d.hasRead || computedHasRead,
    agreeChecked: !!d.agreeChecked,

    signatureFileId: String(d.signatureFileId || "").trim(),
    signaturePath: String(d.signaturePath || "").trim()
  };
}

async function uploadSafetySignature(role, eventId, openid, signatureLocalPath) {
  const ts = Date.now();
  const r = String(role || "unknown").trim();
  const eid = String(eventId || "NO_EVENT").trim();
  const oid = String(openid || "NO_OPENID").trim();

  const cloudPath = `user/safety_signatures/${r}/${eid}/${oid}_${ts}.png`;

  return await uploadLocalFileToCloud(signatureLocalPath, cloudPath);
}

async function uploadBasicAttachments(role, eventId, openid, form) {
  const f = { ...(form || {}) };
  const list = Array.isArray(f.waybill) ? f.waybill.slice() : [];

  if (!list.length) return f;

  const r = String(role || "unknown").trim();
  const eid = String(eventId || "NO_EVENT").trim();
  const oid = String(openid || "NO_OPENID").trim();

  f.waybill = await uploadDraftAttachmentList(list, (it, i) => {
    const ts = Date.now();
    const name = String((it && it.name) || `waybill_${ts}_${i}`);

    return `user/basic_attachments/${r}/${eid}/${oid}_${ts}_${safeFileName(name)}`;
  });

  return f;
}

async function submitBasicToDB(role, eventId, openid) {
  const form0 = getLocalBasicDraft(role, eventId);

  if (!form0) {
    throw new Error("Missing basic form draft");
  }

  let form = form0;

  if (canUseWxCloudUpload()) {
    form = await uploadBasicAttachments(role, eventId, openid, form0);
    writeJsonStorage(keyBasicDraft(role, eventId), form);
  }

  const res = await callFunction({
    name: "basicSubmit",
    data: {
      role,
      form,
      ts: Date.now()
    }
  });

  const id = res && res.id ? String(res.id) : "";

  if (!id) {
    throw new Error("basicSubmit failed: missing id");
  }

  return id;
}

async function submitSafetyToDB(role, eventId, openid) {
  let d = getLocalSafetyDraft(role, eventId);

  if (!d) {
    throw new Error("Missing safety agreement draft");
  }

  if (!d.hasRead || !d.agreeChecked) {
    throw new Error("Safety agreement not completed");
  }

  const docs = Array.isArray(d.docs) ? d.docs : [];
  const hasDocs = docs.length > 0;
  const bundleHash = String(d.bundleHash || "").trim();

  const signatureFileIdFromDraft = String(d.signatureFileId || "").trim();
  const signaturePath = String(d.signaturePath || "").trim();

  if (!signatureFileIdFromDraft && !signaturePath) {
    throw new Error("Missing signature");
  }

  let signatureFileId = signatureFileIdFromDraft;
  let signatureLocalPath = signaturePath;

  if (!signatureFileId && /^cloud:\/\//.test(signatureLocalPath)) {
    signatureFileId = signatureLocalPath;
    signatureLocalPath = "";
  }

  if (canUseWxCloudUpload() && signatureLocalPath) {
    const looksLocal =
      signatureLocalPath.startsWith("wxfile://") ||
      signatureLocalPath.startsWith("/") ||
      signatureLocalPath.indexOf("tmp") >= 0 ||
      signatureLocalPath.indexOf(wx.env.USER_DATA_PATH) === 0;

    if (!looksLocal) {
      throw new Error("Signature file is not a local file path; please re-sign.");
    }

    signatureFileId = await uploadSafetySignature(role, eventId, openid, signatureLocalPath);
    signatureLocalPath = "";

    writeJsonStorage(keySafetyDraft(role, eventId), {
      ...d,
      signatureFileId,
      signaturePath: ""
    });
  }

  const lang = String(wx.getStorageSync("lang") || "eng").trim() || "eng";

  const payload = {
    role,
    signatureFileId,
    signatureLocalPath
  };

  if (hasDocs) {
    if (!bundleHash) {
      throw new Error("Safety rule not published yet");
    }

    const docsSnapshot = docs
      .map((x) => ({
        docId: String(x.docId || "").trim(),
        versionId: String(x.versionId || "").trim(),
        fileHash: String(x.fileHash || "").trim(),
        lang
      }))
      .filter((x) => x.docId && x.versionId);

    if (!docsSnapshot.length) {
      throw new Error("Safety rule not published yet");
    }

    payload.bundleHash = bundleHash;
    payload.lang = lang;
    payload.docs = docsSnapshot;
  } else {
    payload.bundleHash = "";
    payload.lang = lang;
    payload.docs = [];
  }

  const res = await callFunction({
    name: "safetySubmit",
    data: payload
  });

  const id = res && res.id ? String(res.id) : "";

  if (!id) {
    throw new Error("safetySubmit failed: missing id");
  }

  return id;
}

Page({
  data: {
    topbarHeightPx: 98,

    role: "logistics",
    plannedEntryDate: "",
    todayDate: "",
    roleOptions: [],
    canEditApplicationMeta: true,

    calendarOpen: false,
    calendarMode: "day",
    calendarYear: 0,
    calendarMonth: 0,
    calendarTitle: "",
    calendarWeekdays: [],
    calendarDays: [],
    calendarMonths: [],
    calendarYears: [],

    i18n: buildI18n("onboarding"),
    common: buildI18n("common"),

    canSwitchAdmin: false,
    appVersion: APP_VERSION,

    basicDone: false,
    safetyDone: false,
    canSubmit: false,

    isExistingEvent: false,
    eventId: "",
    eventStatus: "",

    canShowSubmit: true,
    submitText: "",
    canCancelEntry: false,

    submitBtnFontSize: 46,
    cancelEntryBtnFontSize: 40,

    _navigatingToChild: false,
    _submitted: false,
    _submittingFinal: false
  },

  onLoad(options) {
    const i18n = buildI18n("onboarding");
    const common = buildI18n("common");
    const auth = wx.getStorageSync("auth");

    const today = todayDateKey();
    const role = options.role || "logistics";
    const plannedEntryDate = safeStr(options.plannedEntryDate) || today;
    const dateParts = parseDateKey(plannedEntryDate);
    const isNew = String(options.new || "") === "1";
    const eventId = safeStr(options.eventId);

    const isExistingEvent = !!eventId;
    const { submitText, submitBtnFontSize, cancelEntryBtnFontSize } =
      computeBtnState(isExistingEvent, i18n);

    if (isExistingEvent) {
      this.setData({
        role,
        plannedEntryDate,
        todayDate: today,
        roleOptions: buildRoleOptions(i18n),
        canEditApplicationMeta: false,

        calendarOpen: false,
        calendarMode: "day",
        calendarYear: dateParts.year,
        calendarMonth: dateParts.month,
        calendarWeekdays: buildCalendarWeekdays(i18n),

        i18n,
        common,
        canSwitchAdmin: isAdminFromAuth(auth),
        appVersion: APP_VERSION,

        isExistingEvent: true,
        eventId,
        submitText,
        submitBtnFontSize,
        cancelEntryBtnFontSize,
        canShowSubmit: true
      });
      return;
    }

    if (isNew) {
      clearDraftByRole(role);
    }

    this.setData({
      role,
      plannedEntryDate,
      todayDate: today,
      roleOptions: buildRoleOptions(i18n),
      canEditApplicationMeta: true,

      calendarOpen: false,
      calendarMode: "day",
      calendarYear: dateParts.year,
      calendarMonth: dateParts.month,
      calendarWeekdays: buildCalendarWeekdays(i18n),

      i18n,
      common,
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION,

      isExistingEvent: false,
      eventId: "",
      eventStatus: "",
      submitText,
      submitBtnFontSize,
      cancelEntryBtnFontSize,
      canShowSubmit: true,
      canCancelEntry: false
    });
  },

  async onShow() {
    const i18n = buildI18n("onboarding");
    const common = buildI18n("common");
    const auth = wx.getStorageSync("auth");
    const { submitText, submitBtnFontSize, cancelEntryBtnFontSize } =
      computeBtnState(this.data.isExistingEvent, i18n);

    this.setData({
      i18n,
      common,
      roleOptions: buildRoleOptions(i18n),
      todayDate: this.data.todayDate || todayDateKey(),
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION,
      _navigatingToChild: false,
      submitText,
      submitBtnFontSize,
      cancelEntryBtnFontSize
    });

    if (this.data.calendarOpen) {
      this.refreshCalendar();
    }

    if (this.data.isExistingEvent) {
      await this.refreshExistingEvent();
    } else {
      this.refreshState();
    }
  },

  onHide() {
    if (this.data.isExistingEvent) return;

    if (!this.data._navigatingToChild && !this.data._submitted) {
      clearDraftByRole(this.data.role);
    }
  },

  onUnload() {
    if (this.data.isExistingEvent) return;

    if (!this.data._navigatingToChild && !this.data._submitted) {
      clearDraftByRole(this.data.role);
    }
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
    const i18n = buildI18n("onboarding");
    const common = buildI18n("common");
    const auth = wx.getStorageSync("auth");
    const { submitText, submitBtnFontSize, cancelEntryBtnFontSize } =
      computeBtnState(this.data.isExistingEvent, i18n);

    this.setData({
      i18n,
      common,
      roleOptions: buildRoleOptions(i18n),
      canSwitchAdmin: isAdminFromAuth(auth),
      appVersion: APP_VERSION,
      submitText,
      submitBtnFontSize,
      cancelEntryBtnFontSize
    });

    if (this.data.calendarOpen) {
      this.refreshCalendar();
    }

    if (this.data.isExistingEvent) {
      this.refreshExistingEvent();
    } else {
      this.refreshState();
    }
  },

  onLogout() {},

  onAbout() {
    const modal = this.selectComponent("#aboutModal");

    if (modal && modal.show) {
      modal.show();
    }
  },

  refreshCalendar() {
    const i18n = this.data.i18n || {};
    const today = this.data.todayDate || todayDateKey();
    const selectedDate = this.data.plannedEntryDate || today;
    const fallback = parseDateKey(selectedDate);
    const year = Number(this.data.calendarYear || fallback.year);
    const month = Number(this.data.calendarMonth || fallback.month);
    const mode = this.data.calendarMode || "day";

    let title = "";

    if (mode === "day") {
      title = monthTitle(year, month);
    } else if (mode === "month") {
      title = yearTitle(year);
    } else {
      const start = yearRangeStart(year);
      title = `${start} - ${start + 11}`;
    }

    this.setData({
      calendarTitle: title,
      calendarWeekdays: buildCalendarWeekdays(i18n),
      calendarDays: buildCalendarDays(year, month, selectedDate, today),
      calendarMonths: buildCalendarMonths(year, selectedDate, today, i18n),
      calendarYears: buildCalendarYears(year, selectedDate, today)
    });
  },

  toggleCalendar() {
    if (!this.data.canEditApplicationMeta) return;

    const nextOpen = !this.data.calendarOpen;
    const selected = parseDateKey(this.data.plannedEntryDate || todayDateKey());

    this.setData({
      calendarOpen: nextOpen,
      calendarMode: "day",
      calendarYear: selected.year,
      calendarMonth: selected.month
    }, () => {
      if (nextOpen) this.refreshCalendar();
    });
  },

  calendarTitleTap() {
    if (!this.data.calendarOpen) return;

    const mode = this.data.calendarMode;

    if (mode === "day") {
      this.setData({ calendarMode: "month" }, () => this.refreshCalendar());
      return;
    }

    if (mode === "month") {
      this.setData({ calendarMode: "year" }, () => this.refreshCalendar());
    }
  },

  calendarPrev() {
    if (!this.data.calendarOpen) return;

    const mode = this.data.calendarMode;
    let year = Number(this.data.calendarYear);
    let month = Number(this.data.calendarMonth);

    if (mode === "day") {
      month -= 1;

      if (month < 0) {
        month = 11;
        year -= 1;
      }
    } else if (mode === "month") {
      year -= 1;
    } else {
      year -= 12;
    }

    this.setData({
      calendarYear: year,
      calendarMonth: month
    }, () => this.refreshCalendar());
  },

  calendarNext() {
    if (!this.data.calendarOpen) return;

    const mode = this.data.calendarMode;
    let year = Number(this.data.calendarYear);
    let month = Number(this.data.calendarMonth);

    if (mode === "day") {
      month += 1;

      if (month > 11) {
        month = 0;
        year += 1;
      }
    } else if (mode === "month") {
      year += 1;
    } else {
      year += 12;
    }

    this.setData({
      calendarYear: year,
      calendarMonth: month
    }, () => this.refreshCalendar());
  },

  selectCalendarDay(e) {
    if (!this.data.calendarOpen) return;

    const disabled = isDisabledDatasetValue(e.currentTarget.dataset.disabled);
    const date = safeStr(e.currentTarget.dataset.date);

    if (disabled || !date) return;

    this.setData({
      plannedEntryDate: date,
      calendarOpen: false
    });
  },

  selectCalendarMonth(e) {
    if (!this.data.calendarOpen) return;

    const disabled = isDisabledDatasetValue(e.currentTarget.dataset.disabled);
    const month = Number(e.currentTarget.dataset.month);

    if (disabled || Number.isNaN(month)) return;

    const today = parseDateKey(this.data.todayDate || todayDateKey());
    const year = Number(this.data.calendarYear);
    let nextDate = dateKeyFromParts(year, month, 1);

    if (year === today.year && month === today.month) {
      nextDate = dateKeyFromParts(year, month, today.day);
    }

    this.setData({
      calendarMode: "day",
      calendarMonth: month,
      plannedEntryDate: nextDate < this.data.todayDate ? this.data.todayDate : nextDate
    }, () => this.refreshCalendar());
  },

  selectCalendarYear(e) {
    if (!this.data.calendarOpen) return;

    const disabled = isDisabledDatasetValue(e.currentTarget.dataset.disabled);
    const year = Number(e.currentTarget.dataset.year);

    if (disabled || Number.isNaN(year)) return;

    const today = parseDateKey(this.data.todayDate || todayDateKey());
    let month = Number(this.data.calendarMonth || 0);

    if (year === today.year && month < today.month) {
      month = today.month;
    }

    this.setData({
      calendarMode: "month",
      calendarYear: year,
      calendarMonth: month
    }, () => this.refreshCalendar());
  },

  onRoleTap(e) {
    if (!this.data.canEditApplicationMeta) return;

    const nextRole = safeStr(e.currentTarget.dataset.role);
    const currentRole = this.data.role;

    if (!nextRole || nextRole === currentRole) return;

    const hasDraft = !!(
      this.data.basicDone ||
      this.data.safetyDone ||
      getLocalBasicDraft(currentRole, "") ||
      getLocalSafetyDraft(currentRole, "")
    );

    if (!hasDraft) {
      clearDraftByRole(currentRole);
      clearDraftByRole(nextRole);

      this.setData({
        role: nextRole,
        basicDone: false,
        safetyDone: false,
        canSubmit: false,
        calendarOpen: false
      });
      return;
    }

    const i18n = this.data.i18n || {};

    wx.showModal({
      title: i18n.switchRoleTitle || "Switch role",
      content: i18n.switchRoleConfirm || "Switching role will clear the current draft. Continue?",
      confirmText: i18n.confirm || "Confirm",
      cancelText: i18n.cancel || "Cancel",
      success: (res) => {
        if (!res.confirm) return;

        clearDraftByRole(currentRole);
        clearDraftByRole(nextRole);

        this.setData({
          role: nextRole,
          basicDone: false,
          safetyDone: false,
          canSubmit: false,
          calendarOpen: false
        });
      }
    });
  },

  refreshState() {
    const role = this.data.role;
    const basicDone = !!wx.getStorageSync(keyBasicDone(role, ""));
    const safetyDone = !!wx.getStorageSync(keySafetyDone(role, ""));

    this.setData({
      basicDone,
      safetyDone,
      canSubmit: basicDone && safetyDone,
      canShowSubmit: true,
      canCancelEntry: false
    });
  },

  async refreshExistingEvent() {
    try {
      const role = this.data.role;
      const eventId = this.data.eventId;

      const res = await callFunction({
        name: "eventGet",
        data: {
          role,
          eventId
        }
      });
      const ev = res && res.event;
      const st = String((ev && ev.status) || "");
      const plannedEntryDate =
        pickEventPlannedEntryDate(ev) ||
        this.data.plannedEntryDate ||
        todayDateKey();

      const dateParts = parseDateKey(plannedEntryDate);
      const canResubmit = st === "entry_rejected";
      const canCancel = st === "entry_pending" || st === "entry_rejected" || st === "submitted";

      this.setData({
        eventStatus: st,
        plannedEntryDate,
        calendarYear: dateParts.year,
        calendarMonth: dateParts.month,
        canEditApplicationMeta: false,
        calendarOpen: false,
        canCancelEntry: canCancel,
        canShowSubmit: canResubmit
      });

      if (!(st === "entry_pending" || st === "entry_rejected" || st === "submitted")) {
        this.setData({
          basicDone: true,
          safetyDone: true,
          canSubmit: false
        });
        return;
      }

      const evBasicId = String((ev && ev.basicFormId) || "").trim();
      const evSafetyId = String((ev && ev.safetyAgreementId) || "").trim();

      const basicDirty = !!wx.getStorageSync(keyBasicDirty(eventId));
      const safetyDirty = !!wx.getStorageSync(keySafetyDirty(eventId));

      let basicDone = false;
      let safetyDone = false;

      if (evBasicId && !basicDirty) {
        wx.setStorageSync(keyBasicRecordId(role, eventId), evBasicId);
        wx.setStorageSync(keyBasicDone(role, eventId), true);
        basicDone = true;
      } else if (basicDirty) {
        basicDone = !!getLocalBasicDraft(role, eventId);
        if (basicDone) wx.setStorageSync(keyBasicDone(role, eventId), true);
      } else {
        basicDone = !!wx.getStorageSync(keyBasicDone(role, eventId));
      }

      if (evSafetyId && !safetyDirty) {
        wx.setStorageSync(keySafetyRecordId(role, eventId), evSafetyId);
        wx.setStorageSync(keySafetyDone(role, eventId), true);
        safetyDone = true;
      } else if (safetyDirty) {
        safetyDone = !!getLocalSafetyDraft(role, eventId);
        if (safetyDone) wx.setStorageSync(keySafetyDone(role, eventId), true);
      } else {
        safetyDone = !!wx.getStorageSync(keySafetyDone(role, eventId));
      }

      this.setData({
        basicDone,
        safetyDone,
        canSubmit: canResubmit ? (basicDone && safetyDone) : false
      });
    } catch (e) {
      wx.showToast({
        title: e.message || this.data.i18n.loadEventFailed || "Load event failed",
        icon: "none"
      });

      this.setData({
        canCancelEntry: false,
        canShowSubmit: false,
        canSubmit: false
      });
    }
  },

  goBasicForm() {
    this.setData({ _navigatingToChild: true });

    const role = this.data.role;
    const eventId = String(this.data.eventId || "").trim();
    const st = String(this.data.eventStatus || "").trim();

    const url =
      `/pages/basic_form/basic_form?role=${role}` +
      (eventId ? `&eventId=${eventId}` : "") +
      (st ? `&eventStatus=${encodeURIComponent(st)}` : "");

    wx.navigateTo({ url });
  },

  goSafety() {
    this.setData({ _navigatingToChild: true });

    const role = this.data.role;
    const eventId = String(this.data.eventId || "").trim();
    const st = String(this.data.eventStatus || "").trim();

    const readonly = !!eventId && st !== "entry_rejected";
    const lock = readonly ? "1" : "0";

    const url =
      `/pages/safety_agreement/safety_agreement?role=${role}` +
      (eventId ? `&eventId=${eventId}` : "") +
      (st ? `&eventStatus=${encodeURIComponent(st)}` : "") +
      `&lock=${lock}`;

    wx.navigateTo({ url });
  },

  async cancelEntry() {
    const i18n = this.data.i18n;

    wx.showModal({
      title: i18n.cancelConfirmTitle || "Confirm cancellation",
      content: i18n.cancelConfirmBody || "After cancellation, this entry request cannot be recovered. Continue?",
      confirmText: i18n.confirm || "Confirm",
      cancelText: i18n.cancel || "Back",
      confirmColor: "#b42318",
      success: async (r) => {
        if (!r.confirm) return;

        try {
          await callFunction({
            name: "eventCancel",
            data: {
              role: this.data.role,
              eventId: this.data.eventId
            }
          });

          wx.showToast({
            title: i18n.cancelledToast || "Cancelled",
            icon: "success"
          });

          wx.redirectTo({
            url: "/pages/events/events"
          });
        } catch (e) {
          wx.showToast({
            title: e.message || i18n.cancelFailed || "Cancel failed",
            icon: "none"
          });
        }
      }
    });
  },

  async finalSubmit() {
    if (!this.data.canSubmit) return;
    if (this.data._submittingFinal) return;

    const role = this.data.role;
    const i18n = this.data.i18n || {};
    const eventId = this.data.isExistingEvent ? this.data.eventId : "";

    const basicDraft = getLocalBasicDraft(role, eventId);
    const safetyDraft = getLocalSafetyDraft(role, eventId);

    if (!basicDraft) {
      wx.showToast({
        title: i18n.submitHint || "Incomplete",
        icon: "none"
      });
      return;
    }

    const hasSignature = !!(safetyDraft && (safetyDraft.signatureFileId || safetyDraft.signaturePath));

    if (!safetyDraft || !safetyDraft.hasRead || !safetyDraft.agreeChecked || !hasSignature) {
      wx.showToast({
        title: i18n.submitHint || "Incomplete",
        icon: "none"
      });
      return;
    }

    this.setData({ _submittingFinal: true });

    try {
      const app = getApp();
      const openid = String(
        (app && app.globalData && (
          app.globalData.openid ||
          app.globalData.userOpenid
        )) || ""
      ).trim();

      const basicFormId = await submitBasicToDB(role, eventId, openid);
      const safetyAgreementId = await submitSafetyToDB(role, eventId, openid);

      wx.setStorageSync(keyBasicRecordId(role, eventId), basicFormId);
      wx.setStorageSync(keySafetyRecordId(role, eventId), safetyAgreementId);

      if (this.data.isExistingEvent) {
        await callFunction({
          name: "eventResubmit",
          data: {
            role,
            eventId: this.data.eventId,
            basicFormId,
            safetyAgreementId
          }
        });

        this.setData({ _submitted: true });
        clearOnboardingFlagsOnly(role, eventId);

        wx.showToast({
          title: i18n.resubmitted || i18n.submitted || "Submitted",
          icon: "success"
        });

        setTimeout(() => {
          backToPortalOrEvents(role);
        }, 300);
        return;
      }

      await callFunction({
        name: "eventCreate",
        data: {
          role,
          plannedEntryDate: this.data.plannedEntryDate || todayDateKey(),
          basicFormId,
          safetyAgreementId
        }
      });

      this.setData({ _submitted: true });
      clearOnboardingFlagsOnly(role, "");

      wx.showToast({
        title: i18n.submitted || "Submitted",
        icon: "success"
      });

      wx.redirectTo({ url: "/pages/user_home/user_home" });
    } catch (e) {
      wx.showToast({
        title: (e && (e.message || e.errMsg)) || (i18n.errSubmitFail || "Submit failed"),
        icon: "none"
      });
    } finally {
      this.setData({ _submittingFinal: false });
    }
  }
});