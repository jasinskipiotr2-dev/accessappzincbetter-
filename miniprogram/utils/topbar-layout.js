// miniprogram/utils/topbar-layout.js
function applyTopbarLayout(page, e, key = "topbarHeightPx") {
  const detail = (e && e.detail) || {};
  const topbarHeightPx = Number(detail.topbarHeightPx || 0);
  if (!page || !page.data) return;
  if (topbarHeightPx > 0 && topbarHeightPx !== page.data[key]) {
    page.setData({ [key]: topbarHeightPx });
  }
}

module.exports = {
  applyTopbarLayout
};