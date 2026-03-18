// miniprogram/utils/md.js

function safeStr(x) {
  return String(x || "");
}

function escapeHtml(str) {
  return safeStr(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeHref(url) {
  const s = safeStr(url).trim();
  if (!s) return "";
  if (/^(https?:|mailto:)/i.test(s)) return s;
  return "";
}

/* =========================
 * Legacy HTML renderer
 * (保留給其他頁面，例如 admin preview)
 * ========================= */
function applyInlineMarkdown(text) {
  let s = escapeHtml(text);

  const codeTokens = [];
  s = s.replace(/`([^`\n]+)`/g, (_, code) => {
    const key = `@@MD_CODE_${codeTokens.length}@@`;
    codeTokens.push(
      `<code style="display:inline-block;padding:0 8rpx;border-radius:8rpx;background:#f3f4f6;color:#b42318;font-size:0.92em;font-family:monospace;">${code}</code>`
    );
    return key;
  });

  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const safe = safeHref(href);
    const textHtml = escapeHtml(label);
    if (!safe) return textHtml;
    return textHtml;
  });

  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  s = s.replace(/_([^_\n]+)_/g, "<em>$1</em>");
  s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");

  codeTokens.forEach((html, i) => {
    s = s.replace(`@@MD_CODE_${i}@@`, html);
  });

  return s;
}

function renderParagraph(lines) {
  const text = safeStr(lines.join("\n")).trim();
  if (!text) return "";
  return `<p style="margin:0 0 18rpx;line-height:1.8;color:#374151;font-size:32rpx;word-break:break-word;">${applyInlineMarkdown(text).replace(/\n/g, "<br/>")}</p>`;
}

function renderHeading(level, text) {
  const map = {
    1: "42rpx",
    2: "38rpx",
    3: "35rpx",
    4: "32rpx",
    5: "30rpx",
    6: "28rpx"
  };
  const size = map[level] || "32rpx";
  return `<div style="margin:10rpx 0 16rpx;font-size:${size};line-height:1.45;font-weight:700;color:#111827;">${applyInlineMarkdown(text)}</div>`;
}

function renderBlockquote(lines) {
  const text = safeStr(lines.join("\n")).trim();
  if (!text) return "";
  return `<blockquote style="margin:0 0 18rpx;padding:12rpx 18rpx;border-left:8rpx solid #d1d5db;background:#f9fafb;color:#4b5563;">${applyInlineMarkdown(text).replace(/\n/g, "<br/>")}</blockquote>`;
}

function renderCodeBlock(lines) {
  const text = escapeHtml(lines.join("\n"));
  return `<pre style="margin:0 0 18rpx;padding:18rpx;border-radius:16rpx;background:#111827;color:#f9fafb;overflow:auto;font-size:26rpx;line-height:1.7;font-family:monospace;white-space:pre-wrap;word-break:break-word;"><code>${text}</code></pre>`;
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

function renderListTree(items, startIndex, baseIndent) {
  if (!items[startIndex]) {
    return { html: "", nextIndex: startIndex };
  }

  const ordered = !!items[startIndex].ordered;
  const tag = ordered ? "ol" : "ul";
  let html = `<${tag} style="margin:0 0 18rpx;padding-left:${ordered ? "38rpx" : "34rpx"};">`;

  let i = startIndex;
  while (i < items.length) {
    const item = items[i];

    if (item.indent < baseIndent) break;
    if (item.indent > baseIndent) break;
    if (!!item.ordered !== ordered) break;

    html += `<li style="margin:0 0 8rpx;line-height:1.8;color:#374151;font-size:32rpx;">${applyInlineMarkdown(item.text)}`;

    let j = i + 1;
    while (j < items.length) {
      const next = items[j];
      if (next.indent <= baseIndent) break;

      const child = renderListTree(items, j, next.indent);
      html += child.html;
      j = child.nextIndex;
    }

    html += `</li>`;
    i = j;
  }

  html += `</${tag}>`;
  return { html, nextIndex: i };
}

function renderNestedList(lines) {
  const items = (Array.isArray(lines) ? lines : [])
    .map((line) => getListItemMeta(line))
    .filter(Boolean);

  if (!items.length) return "";

  let html = "";
  let i = 0;
  while (i < items.length) {
    const tree = renderListTree(items, i, items[i].indent);
    html += tree.html;
    i = tree.nextIndex;
  }
  return html;
}

function isListLine(line) {
  return !!getListItemMeta(line);
}

function renderMarkdown(md) {
  const src = safeStr(md).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!src.trim()) return "";

  const lines = src.split("\n");
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] || "";
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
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
      out.push(renderCodeBlock(codeLines));
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push(`<hr style="margin:20rpx 0;border:none;border-top:1rpx solid #e5e7eb;"/>`);
      i += 1;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      out.push(renderHeading(headingMatch[1].length, headingMatch[2]));
      i += 1;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i] || "")) {
        quoteLines.push((lines[i] || "").replace(/^\s*>\s?/, ""));
        i += 1;
      }
      out.push(renderBlockquote(quoteLines));
      continue;
    }

    if (isListLine(line)) {
      const listLines = [];
      while (i < lines.length) {
        const current = lines[i] || "";
        if (!current.trim()) break;
        if (!isListLine(current)) break;
        listLines.push(current);
        i += 1;
      }
      out.push(renderNestedList(listLines));
      continue;
    }

    const paraLines = [];
    while (i < lines.length) {
      const current = lines[i] || "";
      const t = current.trim();
      if (!t) break;
      if (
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
    out.push(renderParagraph(paraLines));
  }

  return `<div style="word-break:break-word;">${out.join("")}</div>`;
}

/* =========================
 * New structured parser
 * for entry_info inline clickable links
 * ========================= */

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

function parseListBlock(lines) {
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

  return {
    type: "list",
    items
  };
}

function parseMarkdown(md) {
  const src = safeStr(md).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!src.trim()) return [];

  const lines = src.split("\n");
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] || "";
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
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
      out.push({
        type: "code",
        text: codeLines.join("\n")
      });
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push({ type: "hr" });
      i += 1;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      out.push({
        type: "heading",
        level: headingMatch[1].length,
        lines: parseInlineLines(headingMatch[2] || "")
      });
      i += 1;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i] || "")) {
        quoteLines.push((lines[i] || "").replace(/^\s*>\s?/, ""));
        i += 1;
      }
      out.push({
        type: "quote",
        lines: parseInlineLines(quoteLines.join("\n"))
      });
      continue;
    }

    if (isListLine(line)) {
      const listLines = [];
      while (i < lines.length) {
        const current = lines[i] || "";
        if (!current.trim()) break;
        if (!isListLine(current)) break;
        listLines.push(current);
        i += 1;
      }
      out.push(parseListBlock(listLines));
      continue;
    }

    const paraLines = [];
    while (i < lines.length) {
      const current = lines[i] || "";
      const t = current.trim();
      if (!t) break;
      if (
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

    out.push({
      type: "paragraph",
      lines: parseInlineLines(paraLines.join("\n"))
    });
  }

  return out;
}

module.exports = {
  renderMarkdown,
  parseMarkdown
};