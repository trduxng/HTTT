/**
 * Thư viện vẽ biểu đồ offline trên HTML5 Canvas (không cần CDN Chart.js).
 * Hỗ trợ biểu đồ cột nhóm (Kế hoạch vs Thực tế - MH03 / QD1) và biểu đồ đường.
 */
const ChartLite = {
  drawGroupedBar(canvas, labels, seriesList, options = {}) {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const pad = { top: 36, right: 20, bottom: 44, left: 48 };

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);

    if (options.title) {
      ctx.fillStyle = "#17211b";
      ctx.font = "bold 14px Segoe UI, sans-serif";
      ctx.fillText(options.title, pad.left, 20);
    }

    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const maxVal = options.maxVal || Math.max(100, ...seriesList.flatMap((s) => s.data));

    // Grid lines
    ctx.strokeStyle = "#e2e8f0";
    ctx.fillStyle = "#526158";
    ctx.font = "11px Segoe UI, sans-serif";
    for (let i = 0; i <= 5; i++) {
      const val = (maxVal / 5) * i;
      const y = pad.top + plotH - (val / maxVal) * plotH;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();
      ctx.fillText(val.toFixed(0), 10, y + 4);
    }

    const groupW = plotW / Math.max(1, labels.length);
    const barW = Math.min(34, (groupW * 0.7) / Math.max(1, seriesList.length));
    const palette = ["#94a3b8", "#1b4d3e", "#b45309", "#2563eb"];

    labels.forEach((label, gi) => {
      const groupCenter = pad.left + gi * groupW + groupW / 2;
      const totalBarsW = seriesList.length * barW + (seriesList.length - 1) * 4;
      let startX = groupCenter - totalBarsW / 2;

      seriesList.forEach((series, si) => {
        const val = Number(series.data[gi] || 0);
        const barH = (val / maxVal) * plotH;
        const x = startX + si * (barW + 4);
        const y = pad.top + plotH - barH;
        ctx.fillStyle = series.color || palette[si % palette.length];
        ctx.fillRect(x, y, barW, barH);

        ctx.fillStyle = "#17211b";
        ctx.font = "bold 11px Segoe UI, sans-serif";
        ctx.fillText(val.toFixed(1), x, Math.max(pad.top + 10, y - 4));
      });

      ctx.fillStyle = "#17211b";
      ctx.font = "12px Segoe UI, sans-serif";
      ctx.fillText(label, groupCenter - ctx.measureText(label).width / 2, h - 18);
    });

    // Legend
    let lx = pad.left;
    seriesList.forEach((s, si) => {
      const color = s.color || palette[si % palette.length];
      ctx.fillStyle = color;
      ctx.fillRect(lx, h - 4, 12, 4);
      lx += 16;
      ctx.fillStyle = "#526158";
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.fillText(s.label, lx, h - 1);
      lx += ctx.measureText(s.label).width + 16;
    });
  },
};

window.ChartLite = ChartLite;
