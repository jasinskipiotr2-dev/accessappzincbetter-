// miniprogram/utils/md.js

function safeStr(x) {
  return String(x || "");
}

function safeHref(url) {
  const s = safeStr(url).trim();
  if (!s) return "";
  if (/^(https?:|mailto:)/i.test(s)) return s;
  return "";
}

function countIndent(line) {
  const m = String(line || "").match(/^(\s*)/);
  const spaces = (m && m[1] ? m[1] : "").replace(/\t/g, "    ").length;
  return spaces;
}

function getListItemMeta(line) {
  const s = String(line || "");
  const indent = countIndent(s);
  const trimmed = s.trim();

  let m = trimmed.match(/^([-*+])\s+(.*)$/);
  if (m) {
    return {
      indent,
      ordered: false,
      marker: "•",
      text: m[2] || ""
    };
  }

  m = trimmed.match(/^(\d+)\.\s+(.*)$/);
  if (m) {
    return {
      indent,
      ordered: true,
      marker: `${m[1]}.`,
      text: m[2] || ""
    };
  }

  return null;
}

function isListLine(line) {
  return !!getListItemMeta(line);
}

function pushInlineToken(out, token) {
  if (!token) return;
  const type = String(token.type || "");
  const text = safeStr(token.text);

  if (!type) return;
  if (!text && type !== "link") return;

  const prev = out.length ? out[out.length - 1] : null;
  if (prev && prev.type === "text" && type === "text") {
    prev.text += text;
    return;
  }

  out.push(token);
}

function parseInlineTokens(text) {
  const src = safeStr(text);
  const out = [];
  const re = /(\[([^\]]+)\]\(([^)]+)\)|`([^`\n]+)`|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\n]+)\*|_([^_\n]+)_|~~([^~]+)~~)/g;

  let last = 0;
  let m;

  while ((m = re.exec(src)) !== null) {
    const idx = m.index;

    if (idx > last) {
      pushInlineToken(out, { type: "text", text: src.slice(last, idx) });
    }

    if (m[2] !== undefined && m[3] !== undefined) {
      const label = safeStr(m[2]);
      const url = safeHref(m[3]);
      if (url) pushInlineToken(out, { type: "link", text: label || url, url });
      else pushInlineToken(out, { type: "text", text: m[0] });
    } else if (m[4] !== undefined) {
      pushInlineToken(out, { type: "code", text: safeStr(m[4]) });
    } else if (m[5] !== undefined || m[6] !== undefined) {
      pushInlineToken(out, { type: "strong", text: safeStr(m[5] || m[6]) });
    } else if (m[7] !== undefined || m[8] !== undefined) {
      pushInlineToken(out, { type: "em", text: safeStr(m[7] || m[8]) });
    } else if (m[9] !== undefined) {
      pushInlineToken(out, { type: "del", text: safeStr(m[9]) });
    } else {
      pushInlineToken(out, { type: "text", text: m[0] });
    }

    last = re.lastIndex;
  }

  if (last < src.length) {
    pushInlineToken(out, { type: "text", text: src.slice(last) });
  }

  return out.length ? out : [{ type: "text", text: "" }];
}

function parseInlineLines(text) {
  return safeStr(text)
    .split("\n")
    .map((line) => ({ tokens: parseInlineTokens(line) }));
}

function normalizeAlign(value) {
  const s = safeStr(value).trim().toLowerCase();
  if (s === "left" || s === "center" || s === "right" || s === "justify") return s;
  return "left";
}

function getAlignFenceMeta(line) {
  const trimmed = safeStr(line).trim();
  const m = trimmed.match(/^:::\s*(left|center|right|justify)\s*$/i);
  if (!m) return null;
  return { align: normalizeAlign(m[1]) };
}

function isAlignFenceStart(line) {
  return !!getAlignFenceMeta(line);
}

function isAlignFenceEnd(line) {
  return /^:::\s*$/.test(safeStr(line).trim());
}

function applyBlockAlign(block, align) {
  return {
    ...block,
    align: normalizeAlign(align)
  };
}

function parseListBlock(lines, align) {
  const items = (Array.isArray(lines) ? lines : [])
    .map((line) => getListItemMeta(line))
    .filter(Boolean)
    .map((meta) => {
      const indentLevel = Math.max(0, Math.floor(Number(meta.indent || 0) / 2));
      return {
        ordered: !!meta.ordered,
        marker: safeStr(meta.marker) || "•",
        indentLevel,
        indentRpx: indentLevel * 28,
        lines: parseInlineLines(meta.text)
      };
    });

  return applyBlockAlign({
    type: "list",
    items
  }, align);
}

function parseMarkdownRange(lines, startIndex, baseAlign) {
  const out = [];
  let i = Number(startIndex || 0);
  const align = normalizeAlign(baseAlign);

  while (i < lines.length) {
    const line = lines[i] || "";
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (isAlignFenceEnd(line)) break;

    const alignMeta = getAlignFenceMeta(line);
    if (alignMeta) {
      i += 1;
      const inner = parseMarkdownRange(lines, i, alignMeta.align);
      out.push(...inner.blocks);
      i = inner.nextIndex;
      if (i < lines.length && isAlignFenceEnd(lines[i] || "")) i += 1;
      continue;
    }

    if (/^```/.test(trimmed)) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !/^```/.test((lines[i] || "").trim())) {
        codeLines.push(lines[i] || "");
        i += 1;
      }
      if (i < lines.length) i += 1;
      out.push(applyBlockAlign({
        type: "code",
        text: codeLines.join("\n")
      }, align));
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push(applyBlockAlign({ type: "hr" }, align));
      i += 1;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      out.push(applyBlockAlign({
        type: "heading",
        level: headingMatch[1].length,
        lines: parseInlineLines(headingMatch[2] || "")
      }, align));
      i += 1;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i] || "")) {
        quoteLines.push((lines[i] || "").replace(/^\s*>\s?/, ""));
        i += 1;
      }
      out.push(applyBlockAlign({
        type: "quote",
        lines: parseInlineLines(quoteLines.join("\n"))
      }, align));
      continue;
    }

    if (isListLine(line)) {
      const listLines = [];
      while (i < lines.length) {
        const current = lines[i] || "";
        if (!current.trim()) break;
        if (!isListLine(current)) break;
        if (isAlignFenceStart(current) || isAlignFenceEnd(current)) break;
        listLines.push(current);
        i += 1;
      }
      out.push(parseListBlock(listLines, align));
      continue;
    }

    const paraLines = [];
    while (i < lines.length) {
      const current = lines[i] || "";
      const t = current.trim();
      if (!t) break;
      if (
        isAlignFenceStart(current) ||
        isAlignFenceEnd(current) ||
        /^```/.test(t) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(t) ||
        /^(#{1,6})\s+/.test(t) ||
        /^\s*>\s?/.test(current) ||
        isListLine(current)
      ) {
        break;
      }
      paraLines.push(current);
      i += 1;
    }

    out.push(applyBlockAlign({
      type: "paragraph",
      lines: parseInlineLines(paraLines.join("\n"))
    }, align));
  }

  return {
    blocks: out,
    nextIndex: i
  };
}

function parseMarkdown(md) {
  const src = safeStr(md).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!src.trim()) return [];

  const lines = src.split("\n");
  return parseMarkdownRange(lines, 0, "left").blocks;
}

module.exports = {
  parseMarkdown
};