// miniprogram/cloud/fake/handlers/entry_guide.js
import { genId } from "../db";
import { ROLE } from "../constants";
import { now, ensureAllowedRole, safeStr, safeArr } from "../utils";
import { requireAdmin } from "../validators";
import { getContentLangCodes, makeEmptyLangTextMap, normalizeLangTextMap } from "./_content_lang";
import { basenameFromPathLike, fnv1a32 } from "./_filekit";

function isSeniorPlus(role) {
  const r = String(role || "");
  return r === ROLE.SUPER || r === ROLE.SENIOR;
}

function assertSeniorPlus(me) {
  if (!isSeniorPlus(me && me.role)) throw new Error("Permission denied");
}

function ensureDbShape(db) {
  db.entry_guides = db.entry_guides || [];
  return db;
}

function normalizeGuideBlocksForStorage(blocks) {
  return safeArr(blocks).map((b) => ({
    _id: safeStr(b && b._id) || genId("egb"),
    titleByLang: normalizeLangTextMap(b && b.titleByLang),
    items: safeArr(b && b.items).map((it) => {
      const type = safeStr(it && it.type).toLowerCase();

      if (type === "text") {
        return {
          _id: safeStr(it && it._id) || genId("egi"),
          type: "text",
          textByLang: normalizeLangTextMap(it && it.textByLang)
        };
      }

      // FAKE storage:
      // keep url for preview/demo, but align extra metadata fields with REAL as much as possible
      if (type === "image") {
        const url = safeStr(it && it.url);
        const fileName = safeStr(it && it.fileName) || basenameFromPathLike(url) || "image";
        const fileHash = safeStr(it && it.fileHash) || fnv1a32(`${url}|${fileName}`);

        return {
          _id: safeStr(it && it._id) || genId("egi"),
          type: "image",
          url,
          fileId: safeStr(it && it.fileId),
          fileName,
          fileHash
        };
      }

      if (type === "file") {
        const url = safeStr(it && it.url);
        const name =
          safeStr(it && it.name) ||
          safeStr(it && it.fileName) ||
          basenameFromPathLike(url) ||
          "file";
        const fileName = safeStr(it && it.fileName) || name;
        const fileHash = safeStr(it && it.fileHash) || fnv1a32(`${url}|${fileName}`);

        return {
          _id: safeStr(it && it._id) || genId("egi"),
          type: "file",
          url,
          fileId: safeStr(it && it.fileId),
          fileName,
          fileHash,
          name
        };
      }

      throw new Error("Unsupported entry guide item type");
    })
  }));
}

function getRoleGuide(db, role) {
  ensureDbShape(db);
  const r = ensureAllowedRole(role);
  return (db.entry_guides || []).find((g) => String(g.role || "") === r) || null;
}

function createDefaultGuide(db, role, createdBy) {
  const langs = getContentLangCodes();
  const t = now();
  const guide = {
    _id: genId("eg"),
    role,
    created_at: t,
    updated_at: t,
    created_by: safeStr(createdBy) || "system",
    defaultLang: String(langs[0] || "eng"),
    blocks: []
  };
  db.entry_guides.push(guide);
  return guide;
}

function makeDemoGuide(role) {
  const title = (eng, chs, cht) => {
    const out = makeEmptyLangTextMap();
    if (Object.prototype.hasOwnProperty.call(out, "eng")) out.eng = eng || "";
    if (Object.prototype.hasOwnProperty.call(out, "chs")) out.chs = chs || "";
    if (Object.prototype.hasOwnProperty.call(out, "cht")) out.cht = cht || "";
    return out;
  };

  const textItem = (eng, chs, cht) => ({
    _id: genId("egi"),
    type: "text",
    textByLang: title(eng, chs, cht)
  });

  const imageItem = (url) => ({
    _id: genId("egi"),
    type: "image",
    url
  });

  const fileItem = (url, name) => ({
    _id: genId("egi"),
    type: "file",
    url,
    name
  });

  if (role === "logistics") {
    return {
      defaultLang: "cht",
      blocks: [
        {
          _id: genId("egb"),
          titleByLang: title("Entry Instruction", "入场说明", "入廠說明"),
          items: [
            textItem(
              "Please enter through the logistics gate.",
              "请由物流入口进场。",
              "請由物流入口進場。"
            ),
            textItem(
              "Show this approval page to the guard.",
              "请向警卫出示本核准页面。",
              "請向警衛出示本核准頁面。"
            ),
            imageItem("https://dummyimage.com/1200x720/e8f5e9/1b5e20&text=Logistics+Entry+Map"),
            fileItem("https://example.com/demo/logistics-entry-sop.pdf", "Logistics Entry SOP.pdf")
          ]
        }
      ]
    };
  }

  if (role === "supplier") {
    return {
      defaultLang: "cht",
      blocks: [
        {
          _id: genId("egb"),
          titleByLang: title("Entry Instruction", "入场说明", "入廠說明"),
          items: [
            textItem(
              "Please enter through the supplier gate.",
              "请由供应商入口进场。",
              "請由供應商入口進場。"
            ),
            textItem(
              "Inform the guard of your host and company.",
              "请向警卫说明来访单位与受访人。",
              "請向警衛說明來訪單位與受訪人。"
            ),
            imageItem("https://dummyimage.com/1200x720/e3f2fd/0d47a1&text=Supplier+Entrance+Guide")
          ]
        }
      ]
    };
  }

  return {
    defaultLang: "cht",
    blocks: [
      {
        _id: genId("egb"),
        titleByLang: title("Entry Instruction", "入场说明", "入廠說明"),
        items: [
          textItem(
            "Please enter through the visitor gate.",
            "请由访客入口进场。",
            "請由訪客入口進場。"
          ),
          textItem(
            "Show this approval page and complete check-in.",
            "请出示本核准页面并完成报到。",
            "請出示本核准頁面並完成報到。"
          ),
          fileItem("https://example.com/demo/visitor-guide.pdf", "Visitor Guide.pdf")
        ]
      }
    ]
  };
}

async function materializeGuideForResponse(guide) {
  const src = guide || {};
  const rawBlocks = safeArr(src.blocks);

  const blocks = rawBlocks.map((b) => ({
    _id: safeStr(b && b._id),
    titleByLang: normalizeLangTextMap(b && b.titleByLang),
    items: safeArr(b && b.items).map((it) => {
      const type = safeStr(it && it.type).toLowerCase();

      if (type === "text") {
        return {
          _id: safeStr(it && it._id),
          type: "text",
          textByLang: normalizeLangTextMap(it && it.textByLang)
        };
      }

      if (type === "image") {
        return {
          _id: safeStr(it && it._id),
          type: "image",
          url: safeStr(it && it.url),
          fileId: safeStr(it && it.fileId),
          fileName: safeStr(it && it.fileName),
          fileHash: safeStr(it && it.fileHash)
        };
      }

      return {
        _id: safeStr(it && it._id),
        type: "file",
        url: safeStr(it && it.url),
        fileId: safeStr(it && it.fileId),
        fileName: safeStr(it && it.fileName),
        fileHash: safeStr(it && it.fileHash),
        name: safeStr(it && it.name)
      };
    })
  }));

  return {
    _id: safeStr(src._id),
    role: safeStr(src.role),
    created_at: Number(src.created_at || 0),
    updated_at: Number(src.updated_at || 0),
    created_by: safeStr(src.created_by),
    defaultLang: safeStr(src.defaultLang || "eng") || "eng",
    blocks
  };
}

export async function entryGuideGet(ctx) {
  const { db, data, setDb } = ctx;
  ensureDbShape(db);

  const role = ensureAllowedRole((data && data.role) || "");
  let guide = getRoleGuide(db, role);
  if (!guide) {
    guide = createDefaultGuide(db, role, "system");
    const demo = makeDemoGuide(role);
    guide.defaultLang = demo.defaultLang;
    guide.blocks = normalizeGuideBlocksForStorage(demo.blocks);
    guide.updated_at = now();
  }

  setDb(db);
  return { ok: true, guide: await materializeGuideForResponse(guide) };
}

export async function adminEntryGuideGet(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  ensureDbShape(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const role = ensureAllowedRole((data && data.role) || "");
  let guide = getRoleGuide(db, role);
  if (!guide) {
    guide = createDefaultGuide(db, role, requesterOpenid);
    const demo = makeDemoGuide(role);
    guide.defaultLang = demo.defaultLang;
    guide.blocks = normalizeGuideBlocksForStorage(demo.blocks);
    guide.updated_at = now();
  }

  setDb(db);
  return { ok: true, guide: await materializeGuideForResponse(guide) };
}

export async function adminEntryGuideSave(ctx) {
  const { db, data, requesterOpenid, setDb } = ctx;
  ensureDbShape(db);

  const me = requireAdmin(db, requesterOpenid);
  assertSeniorPlus(me);

  const role = ensureAllowedRole((data && data.role) || "");
  const defaultLang = safeStr(data && data.defaultLang);
  const blocks = normalizeGuideBlocksForStorage((data && data.blocks) || []);

  let guide = getRoleGuide(db, role);
  if (!guide) guide = createDefaultGuide(db, role, requesterOpenid);

  guide.defaultLang = defaultLang;
  guide.blocks = blocks;
  guide.updated_at = now();

  setDb(db);
  return { ok: true, guide: await materializeGuideForResponse(guide) };
}