(async function runOperationsHourlyDashboard() {
  const API_URL = "https://thor.zepto.co.in/mission-control/external/api/v1/data/9582a455-098d-47c0-8a7b-cba063665e3e";
  const DEFAULT_STORE_ID = "dfd4d259-b44b-42dd-82bc-1bae2e8a57d2";
  const COUNTDOWN_SECONDS = 300; // 5 minutes loop

  if (window.__zpOpsTimer) {
    clearInterval(window.__zpOpsTimer);
    window.__zpOpsTimer = null;
  }

  // Inject dynamic rotating multi-color border keyframes & @property once
  if (!document.getElementById("zp-dynamic-styles")) {
    const styleEl = document.createElement("style");
    styleEl.id = "zp-dynamic-styles";
    styleEl.textContent = `
      @property --zpAngle {
        syntax: "<angle>";
        initial-value: 0deg;
        inherits: false;
      }
      @keyframes zpBorderSpin {
        to { --zpAngle: 360deg; }
      }
      .zp-dyn-box {
        border: 2.5px solid transparent;
        background-origin: border-box;
        background-clip: padding-box, border-box;
        animation: zpBorderSpin 5s linear infinite;
      }
    `;
    document.head.appendChild(styleEl);
  }

  function getTodayIstDate() {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());
  }

  function normalizeHour(h) {
    if (h === null || h === undefined || h === "") return null;
    const num = Number(String(h).trim());
    if (!Number.isNaN(num) && num >= 0 && num <= 23) {
      return String(num).padStart(2, "0");
    }
    return String(h).trim();
  }

  function formatHourAmPm(hStr) {
    const num = Number(hStr);
    if (Number.isNaN(num) || num < 0 || num > 23) return String(hStr);
    const period = num >= 12 ? "PM" : "AM";
    const hr12 = num % 12 === 0 ? 12 : num % 12;
    return String(hr12).padStart(2, "0") + " " + period;
  }

  function fmtNum(n) {
    return (Number(n) || 0).toLocaleString("en-US");
  }

  function fmtPct(part, whole) {
    if (!whole || whole <= 0) return "0.0%";
    return ((part / whole) * 100).toFixed(1) + "%";
  }

  function fmtCountdown(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + "m " + String(s).padStart(2, "0") + "s";
  }

  function escHtml(str) {
    const amp = String.fromCharCode(38);
    return String(str ?? "")
      .replace(/&/g, amp + "amp;")
      .replace(/</g, amp + "lt;")
      .replace(/>/g, amp + "gt;")
      .replace(/"/g, amp + "quot;");
  }

  if (!window.__zpTokenHookInstalled) {
    window.__zpTokenHookInstalled = true;
    window.__zpCapturedToken = null;

    const origFetch = window.fetch.bind(window);
    window.fetch = async function (input, init) {
      const opts = init || {};
      try {
        const h = opts.headers;
        let authVal = "";
        if (h instanceof Headers) {
          authVal = h.get("authorization") || h.get("Authorization") || "";
        } else if (Array.isArray(h)) {
          const found = h.find(function (pair) {
            return String(pair[0]).toLowerCase() === "authorization";
          });
          authVal = found ? found[1] : "";
        } else if (h && typeof h === "object") {
          authVal = h.authorization || h.Authorization || "";
        }
        if (authVal && String(authVal).trim()) {
          window.__zpCapturedToken = String(authVal).trim();
        }
      } catch (_) {}
      return origFetch(input, opts);
    };

    const origSetReqHeader = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
      try {
        if (String(name).toLowerCase() === "authorization" && value) {
          window.__zpCapturedToken = String(value).trim();
        }
      } catch (_) {}
      return origSetReqHeader.apply(this, arguments);
    };
  }

  function getDynamicToken() {
    if (window.__ZP_TOKEN && String(window.__ZP_TOKEN).trim()) {
      return String(window.__ZP_TOKEN).trim();
    }
    if (window.__zpCapturedToken && String(window.__zpCapturedToken).trim()) {
      return String(window.__zpCapturedToken).trim();
    }

    const jwtRegex = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/;
    for (const storage of [window.localStorage, window.sessionStorage]) {
      try {
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          const v = storage.getItem(k) || "";
          const m = v.match(jwtRegex);
          if (m) return m[0];
        }
      } catch (_) {}
    }

    try {
      const cm = (document.cookie || "").match(jwtRegex);
      if (cm) return cm[0];
    } catch (_) {}

    return "";
  }

  function extractRecords(json) {
    if (Array.isArray(json)) return json;
    if (json && typeof json === "object") {
      for (const key of ["data", "rows", "records", "items", "result", "results"]) {
        if (Array.isArray(json[key])) return json[key];
        if (json[key] && typeof json[key] === "object") {
          for (const inner of ["data", "rows", "records", "items"]) {
            if (Array.isArray(json[key][inner])) return json[key][inner];
          }
        }
      }
      return [json];
    }
    return [];
  }

  // White/Ice-Blue Hourly Cell Background + Hour-over-Hour High-Contrast Color Grading
  function getWhiteRowHourCellStyle(currVal, prevVal, hasPrev, isEvenRow) {
    const baseBg = isEvenRow ? "#ffffff" : "#f0f9ff";

    if (!currVal || currVal <= 0) {
      return "background:" + baseBg + "; color:#94a3b8; font-weight:500;";
    }

    if (!hasPrev || prevVal <= 0) {
      return "background:" + baseBg + "; color:#1d4ed8; font-weight:800;";
    }

    const diffRatio = (currVal - prevVal) / prevVal;

    if (diffRatio > 0) {
      const intensity = Math.min(1, diffRatio / 0.5);
      const lightness = Math.round(31 - intensity * 9);
      return (
        "background:" + baseBg + "; " +
        "color:hsl(145, 88%, " + lightness + "%); " +
        "font-weight:900;"
      );
    }

    if (diffRatio < 0) {
      const dropIntensity = Math.min(1, Math.abs(diffRatio));
      const lightness = Math.round(45 - dropIntensity * 10);
      return (
        "background:" + baseBg + "; " +
        "color:hsl(0, 84%, " + lightness + "%); " +
        "font-weight:800;"
      );
    }

    return "background:" + baseBg + "; color:#b45309; font-weight:800;";
  }

  function buildSparklineSvg(values, strokeColor, fillId, fillColor) {
    if (!values.length) {
      return '<svg width="116" height="40" viewBox="0 0 116 40"></svg>';
    }
    const maxV = Math.max(...values, 1);
    const minV = Math.min(...values, 0);
    const span = Math.max(maxV - minV, 1);
    const pts = values.map(function (v, idx) {
      const x = values.length === 1 ? 58 : (idx / (values.length - 1)) * 104 + 6;
      const y = 33 - ((v - minV) / span) * 25;
      return [Number(x.toFixed(1)), Number(y.toFixed(1))];
    });
    const linePath = pts
      .map(function (pt, i) {
        return (i === 0 ? "M" : "L") + pt[0] + "," + pt[1];
      })
      .join(" ");
    const areaPath = linePath + " L" + pts[pts.length - 1][0] + ",36 L" + pts[0][0] + ",36 Z";
    const lastPt = pts[pts.length - 1];

    return (
      '<svg width="116" height="40" viewBox="0 0 116 40" style="display:block; overflow:visible;">' +
      "<defs>" +
      '<linearGradient id="' + escHtml(fillId) + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + escHtml(fillColor) + '" stop-opacity="0.38" />' +
      '<stop offset="100%" stop-color="' + escHtml(fillColor) + '" stop-opacity="0.04" />' +
      "</linearGradient>" +
      "</defs>" +
      '<path d="' + areaPath + '" fill="url(#' + escHtml(fillId) + ')" />' +
      '<path d="' + linePath + '" fill="none" stroke="' + escHtml(strokeColor) + '" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />' +
      '<circle cx="' + lastPt[0] + '" cy="' + lastPt[1] + '" r="3.8" fill="#ffffff" stroke="' + escHtml(strokeColor) + '" stroke-width="2.2" />' +
      "</svg>"
    );
  }

  function buildTrendChartSvg(hours, hourTotals) {
    if (!hours.length) {
      return '<div style="height:100%; min-height:220px; display:flex; align-items:center; justify-content:center; color:#475569; font-size:15px;">No hourly trend data</div>';
    }
    const vals = hours.map(function (h) {
      return hourTotals[h] || 0;
    });
    const maxV = Math.max(...vals, 1);
    const W = 540;
    const H = 230;
    const padL = 18;
    const padR = 18;
    const padT = 38;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const coords = vals.map(function (v, i) {
      const x = vals.length === 1 ? W / 2 : padL + (i / (vals.length - 1)) * plotW;
      const y = padT + plotH - (v / maxV) * plotH;
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), v: v, h: hours[i], label: formatHourAmPm(hours[i]) };
    });

    const lineD = coords
      .map(function (p, i) {
        return (i === 0 ? "M" : "L") + p.x + "," + p.y;
      })
      .join(" ");
    const areaD = lineD + " L" + coords[coords.length - 1].x + "," + (padT + plotH) + " L" + coords[0].x + "," + (padT + plotH) + " Z";

    let peakIdx = 0;
    for (let i = 1; i < coords.length; i++) {
      if (coords[i].v > coords[peakIdx].v) peakIdx = i;
    }
    const peakPt = coords[peakIdx];
    const calloutX = Math.min(Math.max(peakPt.x - 76, 10), W - 162);
    const calloutY = Math.max(peakPt.y - 34, 6);

    const gridLines = [0.25, 0.5, 0.75, 1]
      .map(function (r) {
        const gy = (padT + plotH - r * plotH).toFixed(1);
        return '<line x1="' + padL + '" y1="' + gy + '" x2="' + (W - padR) + '" y2="' + gy + '" stroke="rgba(30, 58, 138, 0.14)" stroke-dasharray="3,3" />';
      })
      .join("");

    const labels = coords
      .map(function (p) {
        const shortAmPm = p.label.replace(" ", "");
        const topLabel =
          p.v > 0 && p.x > 30 && p.x < W - 30 && Math.abs(p.x - peakPt.x) > 42
            ? '<text x="' + p.x + '" y="' + Math.max(p.y - 9, 18) + '" text-anchor="middle" fill="#0f172a" font-size="11" font-weight="800">' + fmtNum(p.v) + "</text>"
            : "";
        const bottomVal =
          p.v > 0
            ? '<text x="' + p.x + '" y="' + (H - 16) + '" text-anchor="middle" fill="#1d4ed8" font-size="10" font-weight="800">' + fmtNum(p.v) + "</text>"
            : "";
        const hrLbl = '<text x="' + p.x + '" y="' + (H - 3) + '" text-anchor="middle" fill="#334155" font-size="9.5" font-weight="800">' + escHtml(shortAmPm) + "</text>";
        return topLabel + bottomVal + hrLbl;
      })
      .join("");

    return (
      '<svg viewBox="0 0 ' + W + " " + H + '" style="width:100%; height:100%; min-height:220px; display:block; overflow:visible;">' +
      "<defs>" +
      '<linearGradient id="zpTrendGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#2563eb" stop-opacity="0.34" />' +
      '<stop offset="65%" stop-color="#7c3aed" stop-opacity="0.14" />' +
      '<stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02" />' +
      "</linearGradient>" +
      "</defs>" +
      gridLines +
      '<path d="' + areaD + '" fill="url(#zpTrendGrad)" />' +
      '<path d="' + lineD + '" fill="none" stroke="#1d4ed8" stroke-width="3.2" stroke-linejoin="round" />' +
      '<circle cx="' + peakPt.x + '" cy="' + peakPt.y + '" r="5.8" fill="#dc2626" stroke="#ffffff" stroke-width="2.2" />' +
      '<rect x="' + calloutX + '" y="' + calloutY + '" width="152" height="23" rx="6" fill="#1e3a8a" stroke="#60a5fa" stroke-width="1.3" />' +
      '<text x="' + (calloutX + 76) + '" y="' + (calloutY + 15) + '" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="800">' +
      escHtml(peakPt.label) + " | " + fmtNum(peakPt.v) + " Units</text>" +
      labels +
      "</svg>"
    );
  }

  // Enlarged Centered 3D Exploded Pie Chart with Separated Slices & High-Contrast Labels
  function buildPieChartHtml(sortedZones, grandTotal) {
    if (!sortedZones.length || grandTotal <= 0) {
      return '<div style="height:100%; min-height:240px; display:flex; align-items:center; justify-content:center; color:#475569; font-size:15px;">No zone share data</div>';
    }

    const palette = [
      { top: "#16a34a", side: "#14532d", text: "#14532d" },
      { top: "#dc2626", side: "#7f1d1d", text: "#991b1b" },
      { top: "#2563eb", side: "#1e3a8a", text: "#1e3a8a" },
      { top: "#d97706", side: "#78350f", text: "#92400e" },
      { top: "#7c3aed", side: "#4c1d95", text: "#5b21b6" },
      { top: "#0891b2", side: "#164e63", text: "#155e75" }
    ];

    const top5 = sortedZones.slice(0, 5);
    const othersSum = sortedZones.slice(5).reduce(function (acc, z) {
      return acc + z.total;
    }, 0);

    const slices = top5.map(function (z, i) {
      const c = palette[i % palette.length];
      return { name: z.zone_code, value: z.total, color: c.top, sideColor: c.side, textColor: c.text };
    });

    if (othersSum > 0) {
      slices.push({
        name: "Others (" + (sortedZones.length - 5) + " zones)",
        value: othersSum,
        color: "#475569",
        sideColor: "#1e293b",
        textColor: "#334155"
      });
    }

    // Enlarged 3D Pie Dimensions
    const W = 480;
    const H = 265;
    const cx = W / 2;
    const cy = 122;
    const rx = 94;
    const ry = 64;
    const depth = 17;
    const explodeGap = 11;

    let startAngle = -Math.PI / 2;
    const items = slices.map(function (s, idx) {
      const frac = s.value / grandTotal;
      const angle = frac * Math.PI * 2;
      const endAngle = startAngle + angle;
      const mid = startAngle + angle / 2;
      const largeArc = angle > Math.PI ? 1 : 0;

      const offsetDist = slices.length > 1 ? explodeGap + (idx === 0 ? 4 : 0) : 0;
      const ox = cx + offsetDist * Math.cos(mid);
      const oy = cy + offsetDist * Math.sin(mid);

      const x1 = ox + rx * Math.cos(startAngle);
      const y1 = oy + ry * Math.sin(startAngle);
      const x2 = ox + rx * Math.cos(endAngle);
      const y2 = oy + ry * Math.sin(endAngle);

      const res = {
        s: s,
        frac: frac,
        startAngle: startAngle,
        endAngle: endAngle,
        mid: mid,
        largeArc: largeArc,
        ox: ox,
        oy: oy,
        x1: x1,
        y1: y1,
        x2: x2,
        y2: y2
      };
      startAngle = endAngle;
      return res;
    });

    const depthOrder = items.slice().sort(function (a, b) {
      return Math.sin(a.mid) - Math.sin(b.mid);
    });

    const dropShadows = depthOrder
      .map(function (it) {
        const d =
          it.frac >= 0.9999
            ? "M " + (it.ox - rx) + " " + (it.oy + depth + 7) + " A " + rx + " " + ry + " 0 1 0 " + (it.ox + rx) + " " + (it.oy + depth + 7) + " A " + rx + " " + ry + " 0 1 0 " + (it.ox - rx) + " " + (it.oy + depth + 7) + " Z"
            : "M " + it.ox.toFixed(1) + " " + (it.oy + depth + 7).toFixed(1) + " L " + it.x1.toFixed(1) + " " + (it.y1 + depth + 7).toFixed(1) + " A " + rx + " " + ry + " 0 " + it.largeArc + " 1 " + it.x2.toFixed(1) + " " + (it.y2 + depth + 7).toFixed(1) + " Z";
        return '<path d="' + d + '" fill="rgba(15, 23, 42, 0.24)" />';
      })
      .join("");

    const slice3dBodies = depthOrder
      .map(function (it) {
        if (it.frac >= 0.9999) {
          const wall =
            '<path d="M ' + (it.ox - rx) + " " + it.oy +
            " A " + rx + " " + ry + " 0 1 0 " + (it.ox + rx) + " " + it.oy +
            " L " + (it.ox + rx) + " " + (it.oy + depth) +
            " A " + rx + " " + ry + " 0 1 1 " + (it.ox - rx) + " " + (it.oy + depth) + ' Z" fill="' + it.s.sideColor + '" />';
          const top =
            '<path d="M ' + (it.ox - rx) + " " + it.oy +
            " A " + rx + " " + ry + " 0 1 0 " + (it.ox + rx) + " " + it.oy +
            " A " + rx + " " + ry + " 0 1 0 " + (it.ox - rx) + " " + it.oy + ' Z" fill="' + it.s.color + '" stroke="#ffffff" stroke-width="1.3" />';
          return wall + top;
        }

        const outerWall =
          "M " + it.x1.toFixed(1) + " " + it.y1.toFixed(1) +
          " A " + rx + " " + ry + " 0 " + it.largeArc + " 1 " + it.x2.toFixed(1) + " " + it.y2.toFixed(1) +
          " L " + it.x2.toFixed(1) + " " + (it.y2 + depth).toFixed(1) +
          " A " + rx + " " + ry + " 0 " + it.largeArc + " 0 " + it.x1.toFixed(1) + " " + (it.y1 + depth).toFixed(1) +
          " Z";

        const cutWall1 =
          "M " + it.ox.toFixed(1) + " " + it.oy.toFixed(1) +
          " L " + it.x1.toFixed(1) + " " + it.y1.toFixed(1) +
          " L " + it.x1.toFixed(1) + " " + (it.y1 + depth).toFixed(1) +
          " L " + it.ox.toFixed(1) + " " + (it.oy + depth).toFixed(1) + " Z";

        const cutWall2 =
          "M " + it.ox.toFixed(1) + " " + it.oy.toFixed(1) +
          " L " + it.x2.toFixed(1) + " " + it.y2.toFixed(1) +
          " L " + it.x2.toFixed(1) + " " + (it.y2 + depth).toFixed(1) +
          " L " + it.ox.toFixed(1) + " " + (it.oy + depth).toFixed(1) + " Z";

        const topFace =
          "M " + it.ox.toFixed(1) + " " + it.oy.toFixed(1) +
          " L " + it.x1.toFixed(1) + " " + it.y1.toFixed(1) +
          " A " + rx + " " + ry + " 0 " + it.largeArc + " 1 " + it.x2.toFixed(1) + " " + it.y2.toFixed(1) +
          " Z";

        return (
          '<path d="' + cutWall1 + '" fill="' + it.s.sideColor + '" stroke="rgba(255,255,255,0.25)" stroke-width="0.7" />' +
          '<path d="' + cutWall2 + '" fill="' + it.s.sideColor + '" stroke="rgba(255,255,255,0.25)" stroke-width="0.7" />' +
          '<path d="' + outerWall + '" fill="' + it.s.sideColor + '" stroke="rgba(255,255,255,0.25)" stroke-width="0.8" />' +
          '<path d="' + topFace + '" fill="' + it.s.color + '" stroke="#ffffff" stroke-width="1.3" />'
        );
      })
      .join("");

    const leftLabels = [];
    const rightLabels = [];

    items.forEach(function (it) {
      const anchorX = it.ox + (rx * 0.84) * Math.cos(it.mid);
      const anchorY = it.oy + (ry * 0.84) * Math.sin(it.mid);
      const elbowX = it.ox + (rx + 20) * Math.cos(it.mid);
      const elbowY = it.oy + (ry + 17) * Math.sin(it.mid);
      const isRight = Math.cos(it.mid) >= 0;

      const entry = {
        it: it,
        ax: anchorX,
        ay: anchorY,
        ex: elbowX,
        ey: elbowY,
        isRight: isRight,
        finalY: elbowY
      };
      if (isRight) rightLabels.push(entry);
      else leftLabels.push(entry);
    });

    function spreadLabelsVertically(list) {
      list.sort(function (a, b) {
        return a.ey - b.ey;
      });
      const minGap = 34;
      for (let i = 1; i < list.length; i++) {
        if (list[i].finalY - list[i - 1].finalY < minGap) {
          list[i].finalY = list[i - 1].finalY + minGap;
        }
      }
      if (list.length > 0 && list[list.length - 1].finalY > H - 14) {
        const shift = list[list.length - 1].finalY - (H - 14);
        for (let i = 0; i < list.length; i++) {
          list[i].finalY = Math.max(18, list[i].finalY - shift);
        }
      }
    }

    spreadLabelsVertically(rightLabels);
    spreadLabelsVertically(leftLabels);

    const calloutSvg = rightLabels
      .concat(leftLabels)
      .map(function (lbl) {
        const it = lbl.it;
        const textX = lbl.isRight ? W - 4 : 4;
        const lineEndX = lbl.isRight ? Math.max(lbl.ex + 10, W - 122) : Math.min(lbl.ex - 10, 122);
        const textAnchor = lbl.isRight ? "end" : "start";
        const pctStr = fmtPct(it.s.value, grandTotal);

        return (
          '<circle cx="' + lbl.ax.toFixed(1) + '" cy="' + lbl.ay.toFixed(1) + '" r="3.2" fill="#ffffff" stroke="' + it.s.color + '" stroke-width="1.8" />' +
          '<polyline points="' +
          lbl.ax.toFixed(1) + "," + lbl.ay.toFixed(1) + " " +
          lbl.ex.toFixed(1) + "," + lbl.finalY.toFixed(1) + " " +
          lineEndX.toFixed(1) + "," + lbl.finalY.toFixed(1) +
          '" fill="none" stroke="' + it.s.color + '" stroke-width="1.6" />' +
          '<text x="' + textX + '" y="' + (lbl.finalY - 3).toFixed(1) + '" text-anchor="' + textAnchor + '" fill="#0f172a" font-size="11.5" font-weight="900">' +
          escHtml(it.s.name) + "</text>" +
          '<text x="' + textX + '" y="' + (lbl.finalY + 10).toFixed(1) + '" text-anchor="' + textAnchor + '" fill="' + it.s.textColor + '" font-size="11" font-weight="800">' +
          pctStr + " · " + fmtNum(it.s.value) + "</text>"
        );
      })
      .join("");

    return (
      '<div style="display:flex; align-items:center; justify-content:center; width:100%; height:100%;">' +
      '<svg viewBox="0 0 ' + W + " " + H + '" style="width:100%; max-width:520px; height:100%; min-height:245px; display:block; overflow:visible; margin:0 auto;">' +
      dropShadows +
      slice3dBodies +
      calloutSvg +
      "</svg></div>"
    );
  }

  function buildRankingHtml(sortedZones, grandTotal) {
    if (!sortedZones.length || grandTotal <= 0) {
      return '<div style="padding:20px; text-align:center; color:#475569; font-size:15px;">No ranking data</div>';
    }
    const maxVal = sortedZones[0].total || 1;
    const minVal = sortedZones[sortedZones.length - 1].total || 0;

    return sortedZones
      .map(function (z) {
        const pctOfMax = Math.max(4, Math.round((z.total / maxVal) * 100));
        const sharePct = fmtPct(z.total, grandTotal);
        const ratio = maxVal > minVal ? (z.total - minVal) / (maxVal - minVal) : 1;
        const hue = Math.round(ratio * 138);
        const barCol = "hsl(" + hue + ", 80%, 42%)";

        return (
          '<div style="display:grid; grid-template-columns:150px 1fr 125px; align-items:center; gap:10px; padding:5px 0; font-size:14px;">' +
          '<span style="color:#0f172a; font-weight:800; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + escHtml(z.zone_code) + '">' + escHtml(z.zone_code) + "</span>" +
          '<div style="height:10px; border-radius:999px; background:#e0f2fe; border:1px solid #bae6fd; box-shadow:inset 0 1px 2px rgba(15,23,42,0.15); overflow:hidden;">' +
          '<div style="width:' + pctOfMax + '%; height:100%; border-radius:999px; background:' + barCol + ';"></div>' +
          "</div>" +
          '<div style="text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums;">' +
          '<strong style="color:#0f172a; font-size:14.5px;">' + fmtNum(z.total) + "</strong>" +
          '<span style="color:#1e3a8a; font-weight:700; font-size:12.5px; margin-left:5px;">' + sharePct + "</span>" +
          "</div></div>"
        );
      })
      .join("");
  }

  document.getElementById("zp-ops-dashboard")?.remove();

  // Dynamic Animated Rotating Mix Border + Light Blue & Pastel Mix Container Surfaces
  const animatedConicBorder =
    "conic-gradient(from var(--zpAngle), #38bdf8, #2563eb, #7c3aed, #e11d48, #10b981, #38bdf8)";

  const lightMixCardStyle =
    "border-radius:14px; " +
    "background-image: linear-gradient(135deg, rgba(255,255,255,0.94) 0%, rgba(224,242,254,0.92) 48%, rgba(237,233,254,0.90) 78%, rgba(255,228,230,0.88) 100%), " +
    animatedConicBorder + "; " +
    "box-shadow: 0 10px 26px -6px rgba(30, 58, 138, 0.18), 0 4px 12px -2px rgba(56, 189, 248, 0.22);";

  const kpiCardBase =
    "border-radius:14px; padding:12px 16px; " +
    "background-image: linear-gradient(145deg, rgba(255,255,255,0.96) 0%, rgba(224,242,254,0.94) 55%, rgba(243,232,255,0.92) 100%), " +
    animatedConicBorder + "; " +
    "box-shadow: 0 10px 24px -6px rgba(30, 58, 138, 0.16), 0 3px 10px rgba(56, 189, 248, 0.18);";

  const iconBadgeBase =
    "display:inline-flex; align-items:center; justify-content:center; width:30px; height:30px; border-radius:8px; " +
    "font-size:15px; font-weight:900; box-shadow:0 3px 8px rgba(15,23,42,0.2), inset 0 1px 0 rgba(255,255,255,0.45);";

  const menuItemStyle =
    "width:100%; box-sizing:border-box; padding:9px 12px; border-radius:8px; border:1px solid #93c5fd; " +
    "background:linear-gradient(180deg, #ffffff 0%, #e0f2fe 100%); " +
    "box-shadow:0 3px 8px rgba(30,58,138,0.1); " +
    "font-size:14px; outline:none";

  const todayIst = getTodayIstDate();
  const app = document.createElement("div");
  app.id = "zp-ops-dashboard";
  app.className = "zp-dyn-box";
  app.style.cssText = [
    "position: fixed",
    "inset: 6px",
    "z-index: 999999",
    "display: flex",
    "flex-direction: column",
    "justify-content: space-between",
    "gap: 10px",
    "padding: 12px 16px",
    "overflow: auto",
    "border-radius: 16px",
    "background-image: radial-gradient(circle at top left, #e0f2fe 0%, #bae6fd 45%, #dbeafe 80%, #e0e7ff 100%), " + animatedConicBorder,
    "box-shadow: 0 25px 70px rgba(15, 23, 42, 0.35)",
    "color: #0f172a",
    'font-family: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif',
    "font-size: 15px"
  ].join("; ");

  app.innerHTML =
    // Top Header Bar with Dynamic Animated Border & Light Blue-Pastel Mix Surface
    '<div class="zp-dyn-box" style="flex:0 0 auto; display:flex; justify-content:space-between; align-items:center; gap:12px; padding:9px 18px; ' + lightMixCardStyle + ' position:relative; z-index:20;">' +
    '<div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap;">' +
    '<div style="display:flex; align-items:center; gap:10px;">' +
    '<span style="' + iconBadgeBase + ' background:linear-gradient(135deg, #2563eb 0%, #e11d48 100%); color:#ffffff;">📊</span>' +
    '<span style="font-size:22px; font-weight:900; letter-spacing:0.9px; background:linear-gradient(90deg, #1e3a8a 0%, #6d28d9 52%, #be123c 100%); -webkit-background-clip:text; -webkit-text-fill-color:transparent;">HOURLY REPORT DASHBOARD</span>' +
    "</div>" +
    '<span id="zp-live-pill" style="display:inline-flex; align-items:center; gap:7px; padding:5px 13px; border-radius:8px; background:linear-gradient(180deg, #dcfce7 0%, #bbf7d0 100%); border:1.5px solid #16a34a; color:#14532d; font-size:13px; font-weight:900; letter-spacing:0.5px; box-shadow:0 2px 8px rgba(22,163,74,0.2);">' +
    '<span style="width:8px; height:8px; border-radius:50%; background:#16a34a; box-shadow:0 0 8px #16a34a;"></span>LIVE · 5m</span>' +
    '<span id="zp-countdown" style="padding:5px 13px; border-radius:8px; background:linear-gradient(180deg, #e0f2fe 0%, #bae6fd 100%); border:1.5px solid #0284c7; color:#0c4a6e; font-size:13.5px; font-weight:900; font-variant-numeric:tabular-nums; box-shadow:0 2px 8px rgba(2,132,199,0.2);">' + fmtCountdown(COUNTDOWN_SECONDS) + "</span>" +
    "</div>" +
    '<div style="position:relative;">' +
    '<button id="zp-menu-btn" title="Controls & Actions" style="width:40px; height:40px; border-radius:10px; border:1.5px solid #2563eb; background:linear-gradient(135deg, #2563eb 0%, #be123c 100%); color:#ffffff; font-size:22px; font-weight:900; line-height:1; cursor:pointer; display:flex; align-items:center; justify-content:center; box-shadow:0 4px 12px rgba(37,99,235,0.35);">⋮</button>' +
    '<div id="zp-menu-dropdown" class="zp-dyn-box" style="display:none; position:absolute; right:0; top:46px; width:260px; padding:12px; ' + lightMixCardStyle + ' box-shadow:0 20px 45px rgba(15,23,42,0.32); flex-direction:column; gap:9px; z-index:999;">' +
    '<div style="font-size:11.5px; font-weight:900; letter-spacing:0.6px; color:#1e3a8a; text-transform:uppercase;">Filters & Actions</div>' +
    '<input id="zp-date" type="date" value="' + todayIst + '" style="' + menuItemStyle + '; color:#0f172a; font-weight:700;" />' +
    '<select id="zp-picklist-type" style="' + menuItemStyle + '; color:#1d4ed8; font-weight:800; cursor:pointer;">' +
    '<option value="NO_BATCH" selected>Exclude BATCH</option>' +
    '<option value="ALL">ALL</option>' +
    '<option value="BATCH">BATCH</option>' +
    '<option value="LONG_TAIL">LONG_TAIL</option>' +
    '<option value="ZONE">ZONE</option>' +
    "</select>" +
    '<input id="zp-zone-search" type="text" placeholder="Filter zone_code..." style="' + menuItemStyle + '; color:#0f172a;" />' +
    '<label style="display:flex; align-items:center; justify-content:space-between; ' + menuItemStyle + '; color:#0f172a; font-weight:700; cursor:pointer;">' +
    '<span>Auto Refresh (5m)</span><input id="zp-auto-toggle" type="checkbox" checked style="width:16px; height:16px; accent-color:#16a34a; cursor:pointer;" /></label>' +
    '<button id="zp-refresh" style="' + menuItemStyle + '; color:#15803d; font-weight:800; cursor:pointer; text-align:center;">Refresh Now</button>' +
    '<button id="zp-csv" style="' + menuItemStyle + '; color:#1e3a8a; font-weight:800; cursor:pointer; text-align:center;">Download CSV</button>' +
    '<button id="zp-close" style="' + menuItemStyle + '; color:#be123c; font-weight:800; cursor:pointer; text-align:center; border-color:#fda4af;">Close Dashboard</button>' +
    "</div></div></div>" +
    // 4 KPI Cards Row with Animated Dynamic Borders
    '<div style="flex:0 0 auto; display:grid; grid-template-columns:repeat(4, minmax(210px, 1fr)); gap:11px;">' +
    // KPI 1
    '<div class="zp-dyn-box" style="' + kpiCardBase + ' display:flex; justify-content:space-between; align-items:center; gap:10px;">' +
    '<div><div style="display:flex; align-items:center; gap:7px;">' +
    '<span style="' + iconBadgeBase + ' width:24px; height:24px; font-size:12px; background:linear-gradient(180deg,#22c55e,#15803d); color:#fff;">⚡</span>' +
    '<span style="font-size:12px; font-weight:900; letter-spacing:0.6px; color:#1e3a8a;">TOTAL THROUGHPUT</span></div>' +
    '<div id="zp-kpi-total" style="margin-top:5px; font-size:26px; font-weight:900; color:#15803d; font-variant-numeric:tabular-nums;">0 Units</div>' +
    '<div id="zp-kpi-total-sub" style="margin-top:2px; font-size:12.5px; color:#334155; font-weight:700;">Total across 0 zones</div></div>' +
    '<div id="zp-spark-total"></div></div>' +
    // KPI 2
    '<div class="zp-dyn-box" style="' + kpiCardBase + ' display:flex; justify-content:space-between; align-items:center; gap:10px;">' +
    '<div><div style="display:flex; align-items:center; gap:7px;">' +
    '<span style="' + iconBadgeBase + ' width:24px; height:24px; font-size:12px; background:linear-gradient(180deg,#ef4444,#b91c1c); color:#fff;">🔥</span>' +
    '<span style="font-size:12px; font-weight:900; letter-spacing:0.6px; color:#991b1b;">PEAK HOUR</span></div>' +
    '<div id="zp-kpi-peak" style="margin-top:5px; font-size:21px; font-weight:900; color:#c2410c; font-variant-numeric:tabular-nums;">--:-- (0 Units)</div>' +
    '<div id="zp-kpi-peak-sub" style="margin-top:2px; font-size:12.5px; color:#334155; font-weight:700;">0.0% of total throughput</div></div>' +
    '<div id="zp-spark-peak"></div></div>' +
    // KPI 3
    '<div class="zp-dyn-box" style="' + kpiCardBase + ' display:flex; flex-direction:column; justify-content:space-between; gap:6px;">' +
    '<div style="display:flex; justify-content:space-between; align-items:center;">' +
    '<div style="display:flex; align-items:center; gap:7px;">' +
    '<span style="' + iconBadgeBase + ' width:24px; height:24px; font-size:12px; background:linear-gradient(180deg,#9333ea,#6b21a8); color:#fff;">🏆</span>' +
    '<span style="font-size:12px; font-weight:900; letter-spacing:0.6px; color:#5b21b6;">TOP ZONE</span></div>' +
    '<span style="padding:2px 8px; border-radius:6px; background:#f3e8ff; border:1px solid #a855f7; color:#6b21a8; font-size:11px; font-weight:900;">#1 RANK</span></div>' +
    '<div style="display:flex; justify-content:space-between; align-items:baseline; gap:6px;">' +
    '<span id="zp-kpi-top1-name" style="font-size:18.5px; font-weight:900; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">--</span>' +
    '<span id="zp-kpi-top1-val" style="font-size:18.5px; font-weight:900; color:#7e22ce; font-variant-numeric:tabular-nums; white-space:nowrap;">0 Units</span></div>' +
    '<div style="display:flex; align-items:center; gap:8px;"><div style="flex:1; height:8px; border-radius:999px; background:#e0f2fe; border:1px solid #c084fc; overflow:hidden;">' +
    '<div id="zp-kpi-top1-bar" style="width:0%; height:100%; border-radius:999px; background:linear-gradient(90deg, #7c3aed, #c084fc);"></div></div>' +
    '<span id="zp-kpi-top1-share" style="font-size:12.5px; color:#5b21b6; font-weight:800; font-variant-numeric:tabular-nums;">0.0% share</span></div></div>' +
    // KPI 4
    '<div class="zp-dyn-box" style="' + kpiCardBase + ' display:flex; flex-direction:column; justify-content:space-between; gap:6px;">' +
    '<div style="display:flex; justify-content:space-between; align-items:center;">' +
    '<div style="display:flex; align-items:center; gap:7px;">' +
    '<span style="' + iconBadgeBase + ' width:24px; height:24px; font-size:12px; background:linear-gradient(180deg,#2563eb,#1d4ed8); color:#fff;">🥈</span>' +
    '<span style="font-size:12px; font-weight:900; letter-spacing:0.6px; color:#1d4ed8;">SECOND ZONE</span></div>' +
    '<span style="padding:2px 8px; border-radius:6px; background:#dbeafe; border:1px solid #3b82f6; color:#1e40af; font-size:11px; font-weight:900;">#2 RANK</span></div>' +
    '<div style="display:flex; justify-content:space-between; align-items:baseline; gap:6px;">' +
    '<span id="zp-kpi-top2-name" style="font-size:18.5px; font-weight:900; color:#0f172a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">--</span>' +
    '<span id="zp-kpi-top2-val" style="font-size:18.5px; font-weight:900; color:#1d4ed8; font-variant-numeric:tabular-nums; white-space:nowrap;">0 Units</span></div>' +
    '<div style="display:flex; align-items:center; gap:8px;"><div style="flex:1; height:8px; border-radius:999px; background:#e0f2fe; border:1px solid #60a5fa; overflow:hidden;">' +
    '<div id="zp-kpi-top2-bar" style="width:0%; height:100%; border-radius:999px; background:linear-gradient(90deg, #1d4ed8, #38bdf8);"></div></div>' +
    '<span id="zp-kpi-top2-share" style="font-size:12.5px; color:#1e40af; font-weight:800; font-variant-numeric:tabular-nums;">0.0% share</span></div></div>' +
    "</div>" +
    // Main Zone-Wise Matrix Table with Animated Border & White Hourly Data Rows
    '<div class="zp-dyn-box" style="flex:1.4 1 auto; border-radius:14px; background-image:linear-gradient(#ffffff, #ffffff), ' + animatedConicBorder + '; box-shadow:0 14px 32px rgba(30,58,138,0.2); display:flex; flex-direction:column; overflow:hidden;">' +
    '<div style="flex:1; overflow-x:auto; background:#ffffff; display:flex; flex-direction:column;">' +
    '<table style="width:100%; height:100%; border-collapse:collapse; text-align:right; font-size:15px; font-variant-numeric:tabular-nums;">' +
    '<thead id="zp-thead" style="box-shadow:0 3px 10px rgba(30,58,138,0.2);"></thead>' +
    '<tbody id="zp-tbody"></tbody>' +
    '<tfoot id="zp-tfoot" style="font-weight:900; box-shadow:0 -3px 10px rgba(30,58,138,0.2);"></tfoot>' +
    "</table></div></div>" +
    // Bottom 3 Analytics Cards with Animated Dynamic Borders & Light Blue Pastel Mix
    '<div style="flex:1 1 auto; display:grid; grid-template-columns:1.1fr 1.25fr 1.05fr; gap:10px; min-height:270px;">' +
    '<div class="zp-dyn-box" style="' + lightMixCardStyle + ' padding:14px 16px; display:flex; flex-direction:column; justify-content:space-between;">' +
    '<div id="zp-trend-title" style="font-size:14px; font-weight:900; letter-spacing:0.5px; color:#1e3a8a; margin-bottom:6px;">HOURLY VOLUME TREND</div>' +
    '<div id="zp-trend-chart" style="flex:1; display:flex; align-items:center;"></div></div>' +
    '<div class="zp-dyn-box" style="' + lightMixCardStyle + ' padding:14px 16px; display:flex; flex-direction:column; justify-content:space-between;">' +
    '<div style="font-size:14px; font-weight:900; letter-spacing:0.5px; color:#1e3a8a; margin-bottom:4px; text-align:center;">ZONE VOLUME SHARE (3D EXPLODED PIE)</div>' +
    '<div id="zp-pie-chart" style="flex:1; display:flex; align-items:center; justify-content:center;"></div></div>' +
    '<div class="zp-dyn-box" style="' + lightMixCardStyle + ' padding:14px 16px; display:flex; flex-direction:column; gap:6px;">' +
    '<div style="font-size:14px; font-weight:900; letter-spacing:0.5px; color:#1e3a8a; margin-bottom:4px;">ZONE RANKING BY VOLUME</div>' +
    '<div id="zp-ranking-list" style="flex:1; overflow:auto; padding-right:4px; display:flex; flex-direction:column; justify-content:space-between;"></div></div>' +
    "</div>";

  document.body.appendChild(app);

  // 3-dot menu toggle logic
  const menuBtn = document.getElementById("zp-menu-btn");
  const menuDropdown = document.getElementById("zp-menu-dropdown");
  menuBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    const isOpen = menuDropdown.style.display === "flex";
    menuDropdown.style.display = isOpen ? "none" : "flex";
  });
  menuDropdown.addEventListener("click", function (e) {
    e.stopPropagation();
  });
  app.addEventListener("click", function () {
    if (menuDropdown.style.display === "flex") {
      menuDropdown.style.display = "none";
    }
  });

  let rawRecords = [];
  let latestPivot = { hours: [], matrixRows: [], hourTotals: {}, grandTotal: 0 };
  let secondsLeft = COUNTDOWN_SECONDS;
  let isFetching = false;

  function updateCountdownDisplay() {
    const el = document.getElementById("zp-countdown");
    if (!el) return;
    const enabled = document.getElementById("zp-auto-toggle")?.checked;
    if (!enabled) {
      el.textContent = "PAUSED";
      el.style.color = "#64748b";
      return;
    }
    el.textContent = fmtCountdown(secondsLeft);
    el.style.color = secondsLeft <= 15 ? "#be123c" : "#0c4a6e";
  }

  function syncPicklistOptions() {
    const select = document.getElementById("zp-picklist-type");
    const currentVal = select.value;
    const base = ["NO_BATCH", "ALL", "BATCH", "LONG_TAIL", "ZONE"];
    const extra = Array.from(
      new Set(
        rawRecords
          .map(function (r) {
            return String(r && r.picklist_type ? r.picklist_type : "").trim();
          })
          .filter(function (t) {
            return t && base.indexOf(t) === -1;
          })
      )
    );
    const all = base.concat(extra);
    const labels = {
      NO_BATCH: "Exclude BATCH",
      ALL: "ALL",
      BATCH: "BATCH",
      LONG_TAIL: "LONG_TAIL",
      ZONE: "ZONE"
    };
    select.innerHTML = all
      .map(function (v) {
        return '<option value="' + escHtml(v) + '">' + escHtml(labels[v] || v) + "</option>";
      })
      .join("");
    select.value = all.indexOf(currentVal) !== -1 ? currentVal : "NO_BATCH";
  }

  function renderDashboard() {
    const selectedDate = document.getElementById("zp-date").value;
    const selectedType = document.getElementById("zp-picklist-type").value;
    const zoneFilter = document.getElementById("zp-zone-search").value.trim().toLowerCase();

    const filtered = rawRecords.filter(function (item) {
      const rowDate = String(item && item.date_ist ? item.date_ist : "").trim();
      if (selectedDate && rowDate !== selectedDate) return false;

      const rowType = String(item && item.picklist_type ? item.picklist_type : "").trim();
      if (selectedType === "NO_BATCH") return rowType.toUpperCase() !== "BATCH";
      if (selectedType === "ALL") return true;
      return rowType.toUpperCase() === selectedType.toUpperCase();
    });

    const zoneMap = new Map();
    const hoursSet = new Set();

    for (const item of filtered) {
      const zone = String(item && item.zone_code ? item.zone_code : "UNKNOWN").trim() || "UNKNOWN";
      const hr = normalizeHour(item && item.hour_ist);
      const qty = Number(item && item.total_quantity_picked ? item.total_quantity_picked : 0) || 0;
      if (!hr) continue;

      hoursSet.add(hr);
      if (!zoneMap.has(zone)) {
        zoneMap.set(zone, { zone_code: zone, hours: {}, total: 0 });
      }
      const z = zoneMap.get(zone);
      z.hours[hr] = (z.hours[hr] || 0) + qty;
      z.total += qty;
    }

    const hours = Array.from(hoursSet).sort(function (a, b) {
      return Number(a) - Number(b);
    });
    let matrixRows = Array.from(zoneMap.values()).sort(function (a, b) {
      return a.zone_code.localeCompare(b.zone_code);
    });

    if (zoneFilter) {
      matrixRows = matrixRows.filter(function (r) {
        return r.zone_code.toLowerCase().indexOf(zoneFilter) !== -1;
      });
    }

    const hourTotals = {};
    let grandTotal = 0;
    for (const hr of hours) {
      let sum = 0;
      for (const r of matrixRows) {
        sum += r.hours[hr] || 0;
      }
      hourTotals[hr] = sum;
      grandTotal += sum;
    }

    latestPivot = { hours: hours, matrixRows: matrixRows, hourTotals: hourTotals, grandTotal: grandTotal };

    const rankedZones = matrixRows.slice().sort(function (a, b) {
      return b.total - a.total;
    });

    let peakHr = "--";
    let peakVal = 0;
    for (const hr of hours) {
      const hv = hourTotals[hr] || 0;
      if (hv >= peakVal) {
        peakVal = hv;
        peakHr = hr;
      }
    }

    const top1 = rankedZones[0] || { zone_code: "--", total: 0 };
    const top2 = rankedZones[1] || { zone_code: "--", total: 0 };

    document.getElementById("zp-kpi-total").textContent = fmtNum(grandTotal) + " Units";
    document.getElementById("zp-kpi-total-sub").textContent = "Total across " + matrixRows.length + " zones";
    document.getElementById("zp-spark-total").innerHTML = buildSparklineSvg(
      hours.map(function (h) {
        return hourTotals[h] || 0;
      }),
      "#16a34a",
      "zpSpTotal",
      "#22c55e"
    );

    document.getElementById("zp-kpi-peak").textContent =
      hours.length ? formatHourAmPm(peakHr) + " (" + fmtNum(peakVal) + " Units)" : "--:-- (0 Units)";
    document.getElementById("zp-kpi-peak-sub").textContent = fmtPct(peakVal, grandTotal) + " of total throughput";
    document.getElementById("zp-spark-peak").innerHTML = buildSparklineSvg(
      hours.map(function (h) {
        return hourTotals[h] || 0;
      }),
      "#ea580c",
      "zpSpPeak",
      "#f97316"
    );

    document.getElementById("zp-kpi-top1-name").textContent = top1.zone_code;
    document.getElementById("zp-kpi-top1-val").textContent = fmtNum(top1.total) + " Units";
    document.getElementById("zp-kpi-top1-bar").style.width =
      (grandTotal ? Math.min(100, (top1.total / grandTotal) * 100) : 0) + "%";
    document.getElementById("zp-kpi-top1-share").textContent = fmtPct(top1.total, grandTotal) + " share";

    document.getElementById("zp-kpi-top2-name").textContent = top2.zone_code;
    document.getElementById("zp-kpi-top2-val").textContent = fmtNum(top2.total) + " Units";
    document.getElementById("zp-kpi-top2-bar").style.width =
      (grandTotal ? Math.min(100, (top2.total / grandTotal) * 100) : 0) + "%";
    document.getElementById("zp-kpi-top2-share").textContent = fmtPct(top2.total, grandTotal) + " share";

    const thead = document.getElementById("zp-thead");
    const tbody = document.getElementById("zp-tbody");
    const tfoot = document.getElementById("zp-tfoot");

    // Royal Blue + Violet + Crimson Mix Header Band with AM/PM Time Labels
    const mixHeaderBg =
      "background:linear-gradient(90deg, #1d4ed8 0%, #6d28d9 50%, #be123c 100%); color:#ffffff; font-weight:900; " +
      "border-bottom:2px solid #38bdf8; border-right:1px solid rgba(255, 255, 255, 0.2); font-size:13.5px; text-shadow:0 1px 2px rgba(0,0,0,0.65);";

    thead.innerHTML =
      "<tr>" +
      '<th style="padding:9px 14px; text-align:left; white-space:nowrap; position:sticky; left:0; z-index:3; background:linear-gradient(90deg, #1e3a8a 0%, #1d4ed8 100%); color:#e0f2fe; font-weight:900; border-bottom:2px solid #38bdf8; border-right:1.5px solid rgba(255,255,255,0.22); font-size:14px;">zone_code</th>' +
      hours
        .map(function (h) {
          return '<th style="padding:9px 9px; text-align:right; white-space:nowrap; ' + mixHeaderBg + '">' + escHtml(formatHourAmPm(h)) + "</th>";
        })
        .join("") +
      '<th style="padding:9px 14px; text-align:right; white-space:nowrap; background:linear-gradient(90deg, #9f1239 0%, #881337 100%); color:#ffe4e6; font-weight:900; border-bottom:2px solid #fb7185; font-size:14px;">Grand Total</th>' +
      "</tr>";

    if (!matrixRows.length) {
      tbody.innerHTML =
        '<tr><td colspan="' + (hours.length + 2) + '" style="padding:22px; text-align:center; background:#ffffff; color:#475569; font-size:15px;">No records for ' + escHtml(selectedDate) + "</td></tr>";
      tfoot.innerHTML = "";
    } else {
      tbody.innerHTML = matrixRows
        .map(function (r, rowIdx) {
          const isEvenRow = rowIdx % 2 === 0;
          const cellBorder = "border-right:1px solid #bae6fd;";

          let lastActiveVal = 0;
          let hasPrevActive = false;

          const hourCellsHtml = hours
            .map(function (h) {
              const val = r.hours[h] || 0;
              const cellStyle = getWhiteRowHourCellStyle(val, lastActiveVal, hasPrevActive, isEvenRow);
              if (val > 0) {
                lastActiveVal = val;
                hasPrevActive = true;
              }
              return '<td style="padding:6px 10px; text-align:right; white-space:nowrap; font-size:14.5px; ' + cellBorder + cellStyle + '">' + (val ? fmtNum(val) : "—") + "</td>";
            })
            .join("");

          return (
            '<tr style="border-bottom:1px solid #bae6fd;">' +
            '<td style="padding:6px 14px; text-align:left; font-weight:800; white-space:nowrap; position:sticky; left:0; z-index:2; background:linear-gradient(90deg, #e0f2fe 0%, #ede9fe 100%); color:#0f172a; font-size:14.5px; border-right:1.5px solid #38bdf8; box-shadow:3px 0 8px rgba(30,58,138,0.12);">' + escHtml(r.zone_code) + "</td>" +
            hourCellsHtml +
            '<td style="padding:6px 14px; text-align:right; white-space:nowrap; font-weight:900; color:#1e3a8a; background:linear-gradient(90deg, #e0f2fe 0%, #ffe4e6 100%); border-left:1.5px solid #38bdf8; font-size:15px;">' + fmtNum(r.total) + "</td>" +
            "</tr>"
          );
        })
        .join("");

      const mixFooterBg =
        "background:linear-gradient(90deg, #1d4ed8 0%, #6d28d9 50%, #be123c 100%); color:#ffffff; font-weight:900; " +
        "border-top:2px solid #38bdf8; border-right:1px solid rgba(255, 255, 255, 0.2); font-size:14.5px; text-shadow:0 1px 2px rgba(0,0,0,0.65);";

      tfoot.innerHTML =
        "<tr>" +
        '<td style="padding:9px 14px; text-align:left; white-space:nowrap; position:sticky; left:0; z-index:3; background:linear-gradient(90deg, #1e3a8a 0%, #1d4ed8 100%); color:#e0f2fe; font-weight:900; border-top:2px solid #38bdf8; border-right:1.5px solid rgba(255,255,255,0.22); font-size:14.5px;">Grand Total</td>' +
        hours
          .map(function (h) {
            return '<td style="padding:9px 10px; text-align:right; white-space:nowrap; ' + mixFooterBg + '">' + fmtNum(hourTotals[h] || 0) + "</td>";
          })
          .join("") +
        '<td style="padding:9px 14px; text-align:right; white-space:nowrap; background:linear-gradient(90deg, #9f1239 0%, #881337 100%); color:#ffe4e6; font-weight:900; border-top:2px solid #fb7185; font-size:15.5px;">' + fmtNum(grandTotal) + "</td>" +
        "</tr>";
    }

    document.getElementById("zp-trend-title").textContent = hours.length
      ? "HOURLY VOLUME TREND (" + formatHourAmPm(hours[0]) + " - " + formatHourAmPm(hours[hours.length - 1]) + ")"
      : "HOURLY VOLUME TREND";
    document.getElementById("zp-trend-chart").innerHTML = buildTrendChartSvg(hours, hourTotals);
    document.getElementById("zp-pie-chart").innerHTML = buildPieChartHtml(rankedZones, grandTotal);
    document.getElementById("zp-ranking-list").innerHTML = buildRankingHtml(rankedZones, grandTotal);
  }

  function downloadCsv() {
    const hours = latestPivot.hours;
    const matrixRows = latestPivot.matrixRows;
    const hourTotals = latestPivot.hourTotals;
    const grandTotal = latestPivot.grandTotal;
    if (!matrixRows.length) return;

    const esc = function (v) {
      return '"' + String(v ?? "").replace(/"/g, '""') + '"';
    };
    const headers = ["zone_code"].concat(hours.map(formatHourAmPm), ["Grand Total"]);
    const lines = [headers.map(esc).join(",")];

    for (const r of matrixRows) {
      lines.push([r.zone_code].concat(hours.map(function (h) { return r.hours[h] || 0; }), [r.total]).map(esc).join(","));
    }
    lines.push(["Grand Total"].concat(hours.map(function (h) { return hourTotals[h] || 0; }), [grandTotal]).map(esc).join(","));

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const d = document.getElementById("zp-date").value || todayIst;
    const t = document.getElementById("zp-picklist-type").value;
    link.href = url;
    link.download = "hourly_report_" + t + "_" + d + ".csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function silentFetch() {
    if (isFetching) return;
    isFetching = true;
    try {
      const token = getDynamicToken();
      const headers = {
        "accept": "application/json",
        "accept-language": "en-GB,en-US;q=0.9,en;q=0.8",
        "content-type": "application/json"
      };
      if (token) headers.authorization = token;

      const controller = new AbortController();
      const timeoutId = setTimeout(function () {
        controller.abort();
      }, 15000);

      const res = await fetch(API_URL, {
        method: "POST",
        headers: headers,
        body: JSON.stringify({
          store_id: [DEFAULT_STORE_ID],
          plan_type: ["REGULAR"],
          batch_type: ["Batch_1"]
        }),
        mode: "cors",
        credentials: "include",
        signal: controller.signal
      });

      clearTimeout(timeoutId);
      if (!res.ok) return;

      const json = await res.json();
      rawRecords = extractRecords(json);
      syncPicklistOptions();
      renderDashboard();
    } catch (_) {
    } finally {
      isFetching = false;
      secondsLeft = COUNTDOWN_SECONDS;
      updateCountdownDisplay();
    }
  }

  function startCountdown() {
    if (window.__zpOpsTimer) {
      clearInterval(window.__zpOpsTimer);
      window.__zpOpsTimer = null;
    }
    secondsLeft = COUNTDOWN_SECONDS;
    updateCountdownDisplay();

    window.__zpOpsTimer = setInterval(async function () {
      if (!document.getElementById("zp-auto-toggle")?.checked) {
        updateCountdownDisplay();
        return;
      }
      secondsLeft -= 1;
      if (secondsLeft <= 0) {
        secondsLeft = COUNTDOWN_SECONDS;
        updateCountdownDisplay();
        await silentFetch();
      } else {
        updateCountdownDisplay();
      }
    }, 1000);
  }

  document.getElementById("zp-refresh").onclick = async function () {
    menuDropdown.style.display = "none";
    secondsLeft = COUNTDOWN_SECONDS;
    updateCountdownDisplay();
    await silentFetch();
  };
  document.getElementById("zp-csv").onclick = function () {
    menuDropdown.style.display = "none";
    downloadCsv();
  };
  document.getElementById("zp-date").addEventListener("change", renderDashboard);
  document.getElementById("zp-picklist-type").addEventListener("change", renderDashboard);
  document.getElementById("zp-zone-search").addEventListener("input", renderDashboard);
  document.getElementById("zp-auto-toggle").addEventListener("change", function () {
    secondsLeft = COUNTDOWN_SECONDS;
    updateCountdownDisplay();
  });

  document.getElementById("zp-close").onclick = function () {
    if (window.__zpOpsTimer) {
      clearInterval(window.__zpOpsTimer);
      window.__zpOpsTimer = null;
    }
    app.remove();
  };

  await silentFetch();
  startCountdown();
})();
