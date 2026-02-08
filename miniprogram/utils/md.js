// miniprogram/utils/md.js
// Minimal Markdown to <rich-text nodes> converter.
// Supported:
// - # / ## / ### headings
// - ordered list: "1. xxx"
// - unordered list: "- xxx" / "* xxx"
// - paragraphs + line breaks
// NOTE: deliberately minimal for stability in mini-program.

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// WeChat <rich-text> nodes can be:
// { name: 'p', attrs: {...}, children: [{ type: 'text', text: '...' }, ...] }
function textNode(t) {
  return { type: "text", text: t };
}

function el(name, children = [], attrs = {}) {
  return { name, attrs, children };
}

function parseLine(line) {
  const raw = String(line || "");
  const s = raw.trimRight();

  if (!s.trim()) return el("p", [textNode("")]);

  // headings
  const h3 = s.match(/^###\s+(.+)$/);
  if (h3) return el("h3", [textNode(esc(h3[1]))]);

  const h2 = s.match(/^##\s+(.+)$/);
  if (h2) return el("h2", [textNode(esc(h2[1]))]);

  const h1 = s.match(/^#\s+(.+)$/);
  if (h1) return el("h1", [textNode(esc(h1[1]))]);

  // ordered list item
  const ol = s.match(/^(\d+)\.\s+(.+)$/);
  if (ol) return { _li: true, _list: "ol", text: esc(ol[2]) };

  // unordered list item
  const ul = s.match(/^[-*]\s+(.+)$/);
  if (ul) return { _li: true, _list: "ul", text: esc(ul[1]) };

  // paragraph
  return el("p", [textNode(esc(s))]);
}

function mdToRichNodes(md) {
  const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");

  const out = [];
  let listType = null;
  let listItems = [];

  function flushList() {
    if (!listType || listItems.length === 0) return;
    const liNodes = listItems.map((t) => el("li", [textNode(t)]));
    out.push(el(listType, liNodes));
    listType = null;
    listItems = [];
  }

  for (const line of lines) {
    const node = parseLine(line);

    if (node && node._li) {
      if (!listType) {
        listType = node._list;
        listItems = [node.text];
      } else if (listType === node._list) {
        listItems.push(node.text);
      } else {
        flushList();
        listType = node._list;
        listItems = [node.text];
      }
      continue;
    }

    flushList();
    out.push(node);
  }

  flushList();
  return out;
}

module.exports = { mdToRichNodes };
