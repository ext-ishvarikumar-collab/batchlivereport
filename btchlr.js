(function () {
  if (window.__ZEPTO_RT_BATCH_TIMER__) {
    clearInterval(window.__ZEPTO_RT_BATCH_TIMER__);
    window.__ZEPTO_RT_BATCH_TIMER__ = null;
  }
  var oldApp = document.getElementById("zepto-rt-batch-dashboard");
  if (oldApp) oldApp.remove();
  var oldStyle = document.getElementById("zepto-rt-batch-style");
  if (oldStyle) oldStyle.remove();

  // 1. DYNAMIC AUTH & HEADERS
  window.__ZEPTO_RT_AUTH__ = window.__ZEPTO_RT_AUTH__ || {
    token: null,
    cityId: "bb5bb05a-5c71-4038-b342-4f1aab72d9a6",
    locationId: "dfd4d259-b44b-42dd-82bc-1bae2e8a57d2",
    instanceId: "MH"
  };

  function isJwtToken(str) {
    if (typeof str !== "string") return false;
    var clean = str.split("Bearer ").join("").trim();
    var parts = clean.split(".");
    return parts.length === 3 && clean.indexOf("eyJ") === 0 && clean.length > 60;
  }

  function findJwtInString(raw) {
    if (typeof raw !== "string" || raw.indexOf("eyJ") === -1) return null;
    var m = raw.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
    return m && isJwtToken(m[0]) ? m[0] : null;
  }

  if (!window.__ZEPTO_RT_HOOKED__) {
    window.__ZEPTO_RT_HOOKED__ = true;

    var origFetch = window.fetch;
    window.fetch = async function () {
      try {
        var opts = arguments[1];
        var headers = opts && opts.headers;
        if (headers) {
          var getH = function (k) {
            return headers[k] || headers[k.toLowerCase()] || (typeof headers.get === "function" && headers.get(k));
          };
          var auth = getH("authorization") || getH("Authorization");
          var city = getH("x-city-id");
          var loc = getH("x-location-id");
          var inst = getH("x-instance-id");

          if (auth && typeof auth === "string" && auth.indexOf("eyJ") !== -1) {
            window.__ZEPTO_RT_AUTH__.token = auth.split("Bearer ").join("").trim();
          }
          if (city) window.__ZEPTO_RT_AUTH__.cityId = city;
          if (loc) window.__ZEPTO_RT_AUTH__.locationId = loc;
          if (inst) window.__ZEPTO_RT_AUTH__.instanceId = inst;
        }
      } catch (e) {}
      return origFetch.apply(this, arguments);
    };

    var origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
      if (k && v) {
        var low = k.toLowerCase();
        if (low === "authorization" && v.indexOf("eyJ") !== -1) {
          window.__ZEPTO_RT_AUTH__.token = v.split("Bearer ").join("").trim();
        }
        if (low === "x-city-id") window.__ZEPTO_RT_AUTH__.cityId = v;
        if (low === "x-location-id") window.__ZEPTO_RT_AUTH__.locationId = v;
        if (low === "x-instance-id") window.__ZEPTO_RT_AUTH__.instanceId = v;
      }
      return origSetHeader.apply(this, arguments);
    };
  }

  function extractLiveCredentials() {
    var cur = window.__ZEPTO_RT_AUTH__;
    var token = cur.token;
    var cityId = cur.cityId;
    var locationId = cur.locationId;
    var instanceId = cur.instanceId;

    try {
      for (var i = 0; i < sessionStorage.length; i++) {
        var sv = sessionStorage.getItem(sessionStorage.key(i));
        var sFound = findJwtInString(sv);
        if (sFound) {
          token = sFound;
          break;
        }
      }

      for (var j = 0; j < localStorage.length; j++) {
        var lk = localStorage.key(j);
        var lv = localStorage.getItem(lk);
        if (!token) {
          var lFound = findJwtInString(lv);
          if (lFound) token = lFound;
        }
        if (lk.toLowerCase().indexOf("city") !== -1 && typeof lv === "string" && lv.length > 20) {
          var cClean = lv.replace(/['"]/g, "").trim();
          if (cClean.indexOf("-") !== -1 && cClean.length <= 40) cityId = cClean;
        }
        if (lk.toLowerCase().indexOf("location") !== -1 && typeof lv === "string" && lv.length > 20) {
          var lClean = lv.replace(/['"]/g, "").trim();
          if (lClean.indexOf("-") !== -1 && lClean.length <= 40) locationId = lClean;
        }
        if (lk.toLowerCase().indexOf("instance") !== -1 && typeof lv === "string" && lv.length < 20) {
          var iClean = lv.replace(/['"]/g, "").trim();
          if (iClean) instanceId = iClean;
        }
      }

      if (!token && document.cookie) {
        var cFound = findJwtInString(document.cookie);
        if (cFound) token = cFound;
      }
    } catch (e) {}

    window.__ZEPTO_RT_AUTH__ = {
      token: token,
      cityId: cityId,
      locationId: locationId,
      instanceId: instanceId || "MH"
    };
    return window.__ZEPTO_RT_AUTH__;
  }

  function getHeaders() {
    var auth = extractLiveCredentials();
    if (!auth.token) {
      throw new Error("Token nahi mila! Page Refresh (F5) karein.");
    }
    return {
      "accept": "application/json",
      "accept-language": "en-GB,en-US;q=0.9,en;q=0.8",
      "authorization": auth.token,
      "priority": "u=1, i",
      "x-city-id": auth.cityId,
      "x-instance-id": auth.instanceId || "MH",
      "x-location-id": auth.locationId
    };
  }

  // 2. HELPERS: IST TODAY, SLASH & "0 (Done) / 124 (Pending)" PARSER
  var istDateFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });

  var istDateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });

  function getTodayIstKey() {
    return istDateFormatter.format(new Date());
  }

  function isTodayInIST(isoStr) {
    if (!isoStr) return false;
    var d = new Date(isoStr);
    if (isNaN(d.getTime())) return false;
    return istDateFormatter.format(d) === getTodayIstKey();
  }

  function formatIstDateTime(isoStr) {
    if (!isoStr) return "-";
    var d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr);
    return istDateTimeFormatter.format(d);
  }

  function splitSlashMetric(val) {
    if (val === null || val === undefined || val === "") {
      return { done: 0, pending: 0, raw: "0/0" };
    }
    var s = String(val).trim();
    if (s.indexOf("/") !== -1) {
      var parts = s.split("/");
      var leftMatch = String(parts[0] || "0").replace(/,/g, "").match(/-?\d+(\.\d+)?/);
      var rightMatch = String(parts[1] || "0").replace(/,/g, "").match(/-?\d+(\.\d+)?/);
      var first = leftMatch ? Number(leftMatch[0]) : 0;
      var second = rightMatch ? Number(rightMatch[0]) : 0;
      return { done: first, pending: second, raw: s };
    }
    var numMatch = s.replace(/,/g, "").match(/-?\d+(\.\d+)?/);
    var num = numMatch ? Number(numMatch[0]) : 0;
    return { done: num, pending: 0, raw: s };
  }

  function extractPicklistPickedAndPending(row) {
    if (!row || typeof row !== "object") return { picked: 0, pending: 0 };

    var slashCandidates = [row.pickedQtyText, row.pickedQty, row.pendingQty, row.pickedAndPendingQty];
    for (var i = 0; i < slashCandidates.length; i++) {
      var c = slashCandidates[i];
      if (typeof c === "string" && c.indexOf("/") !== -1) {
        var sp = splitSlashMetric(c);
        return { picked: sp.done, pending: sp.pending };
      }
    }

    var hasDirectPicked = row.pickedQty !== undefined && row.pickedQty !== null && String(row.pickedQty).indexOf("/") === -1;
    var hasDirectPending =
      (row.pendingQty !== undefined && row.pendingQty !== null) ||
      (row.unpickedQty !== undefined && row.unpickedQty !== null) ||
      (row.remainingQty !== undefined && row.remainingQty !== null);

    var pickedVal = hasDirectPicked ? (Number(String(row.pickedQty).replace(/[^\d.-]/g, "")) || 0) : 0;
    var rawPend = row.pendingQty !== undefined && row.pendingQty !== null
      ? row.pendingQty
      : (row.unpickedQty !== undefined && row.unpickedQty !== null ? row.unpickedQty : row.remainingQty);

    if (hasDirectPending) {
      var pendVal = Number(String(rawPend).replace(/[^\d.-]/g, "")) || 0;
      return { picked: pickedVal, pending: pendVal };
    }

    var assigned = extractAssignedQty(row);
    if (hasDirectPicked && assigned >= pickedVal) {
      return { picked: pickedVal, pending: assigned - pickedVal };
    }

    return { picked: pickedVal, pending: 0 };
  }

  function extractAssignedQty(row) {
    if (!row || typeof row !== "object") return 0;
    var raw =
      row.assignedQty !== undefined && row.assignedQty !== null ? row.assignedQty :
      row.allocatedQty !== undefined && row.allocatedQty !== null ? row.allocatedQty :
      row.totalQty !== undefined && row.totalQty !== null ? row.totalQty :
      row.quantity !== undefined && row.quantity !== null ? row.quantity :
      row.orderedQty;

    if (raw === undefined || raw === null || raw === "") return 0;
    var s = String(raw).trim();
    if (s.indexOf("/") !== -1) {
      return splitSlashMetric(s).done;
    }
    var m = s.replace(/,/g, "").match(/-?\d+(\.\d+)?/);
    return m ? Number(m[0]) : 0;
  }

  function extractUniqueZonesString(val) {
    if (val === null || val === undefined || val === "") return "-";
    var parts = [];
    if (Array.isArray(val)) {
      val.forEach(function (v) {
        if (v !== null && v !== undefined) {
          String(v).split(/[,|]/).forEach(function (s) {
            var clean = s.trim();
            if (clean) parts.push(clean);
          });
        }
      });
    } else {
      String(val).split(/[,|]/).forEach(function (s) {
        var clean = s.trim();
        if (clean) parts.push(clean);
      });
    }
    var uniq = Array.from(new Set(parts)).sort();
    return uniq.length ? uniq.join(", ") : "-";
  }

  function fmtNum(n) {
    var num = Number(n);
    return isNaN(num) ? String(n || "0") : num.toLocaleString("en-IN");
  }

  function extractArray(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    var keys = ["batches", "batchPicklists", "picklists", "items", "data", "content", "results", "records", "list"];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(raw[keys[i]])) return raw[keys[i]];
    }
    if (raw.data && typeof raw.data === "object") {
      for (var j = 0; j < keys.length; j++) {
        if (Array.isArray(raw.data[keys[j]])) return raw.data[keys[j]];
      }
    }
    var vals = Object.values(raw);
    for (var k = 0; k < vals.length; k++) {
      if (Array.isArray(vals[k])) return vals[k];
    }
    return [];
  }

  function extractRowBatchCode(row) {
    if (!row || typeof row !== "object") return "";
    var direct =
      row.batchCode ||
      row.batch_code ||
      (row.batch && row.batch.batchCode) ||
      (row.batch && row.batch.code) ||
      "";
    if (direct) return String(direct).trim();

    var codeStr = String(row.picklistCode || row.batchPicklistCode || row.code || "").trim();
    if (codeStr.indexOf("-") !== -1) {
      return codeStr.split("-")[0].trim();
    }
    return "";
  }

  function fmtCell(v) {
    if (v === null || v === undefined || v === "") return "-";
    if (Array.isArray(v)) {
      return v.length
        ? v.map(function (x) { return typeof x === "object" ? JSON.stringify(x) : String(x); }).join(" | ")
        : "-";
    }
    if (typeof v === "object") return JSON.stringify(v);
    var s = String(v);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return formatIstDateTime(s);
    return s;
  }

  // 3. UI STYLING: SHARP CLEAR CIRCULAR TEXT + NO "Qty:" PREFIX + LARGER SCREEN TEXT
  var styleEl = document.createElement("style");
  styleEl.id = "zepto-rt-batch-style";
  styleEl.textContent = [
    ".zrt-app { position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; z-index: 2147483646; display: flex; flex-direction: column; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #fdf2f8; color: #1e1b4b; overflow: hidden; box-sizing: border-box; font-size: 16px; }",
    ".zrt-panel { background: #ffffff; border: 2px solid #f472b6; border-radius: 14px; box-shadow: 0 4px 14px rgba(219,39,119,0.09); }",
    ".zrt-table { width: 100%; border-collapse: collapse; border: 2.5px solid #ec4899; text-align: left; }",
    ".zrt-table th { padding: 11px 14px; font-size: 15px; font-weight: 900; color: #831843; background: linear-gradient(90deg, #fbcfe8, #fce7f3); border: 1.5px solid #f472b6; border-bottom: 2.5px solid #db2777; position: sticky; top: 0; z-index: 5; white-space: nowrap; }",
    ".zrt-table td { padding: 10px 14px; font-size: 16px; font-weight: 800; color: #1e1b4b; border: 1.5px solid #f9a8d4; border-bottom: 2px solid #f472b6; vertical-align: middle; white-space: nowrap; }",
    ".zrt-batch-row { cursor: pointer; transition: background 0.1s ease; }",
    ".zrt-batch-row:hover { background: #fce7f3 !important; }",
    ".zrt-batch-selected { background: #fbcfe8 !important; outline: 2.5px solid #be185d; }",
    ".zrt-pl-row:hover { background: #fdf2f8 !important; }",
    /* CRISP CLEAR CIRCULAR BADGES */
    ".zrt-top-circles-row { display: flex; align-items: center; justify-content: space-between; gap: 9px; width: 100%; overflow-x: auto; padding: 3px 2px; }",
    ".zrt-circle-kpi { width: 94px; height: 94px; min-width: 94px; border-radius: 50%; background: #fdf2f8; border: 2.5px solid #f472b6; box-shadow: 0 4px 10px rgba(219,39,119,0.12); display: inline-flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 6px; box-sizing: border-box; flex-shrink: 0; line-height: 1.2; }",
    ".zrt-circle-st { width: 104px; height: 104px; min-width: 104px; border-radius: 50%; border: 2.5px solid; box-shadow: 0 4px 10px rgba(15,23,42,0.08); display: inline-flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 6px; box-sizing: border-box; flex-shrink: 0; line-height: 1.2; }",
    ".zrt-circle-bpt { width: 106px; height: 106px; min-width: 106px; border-radius: 50%; background: linear-gradient(135deg, #ffffff, #faf5ff); border: 2.5px solid #a855f7; box-shadow: 0 4px 12px rgba(126,34,206,0.14); display: inline-flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 6px; box-sizing: border-box; cursor: pointer; transition: transform 0.14s ease, box-shadow 0.14s ease; flex-shrink: 0; line-height: 1.18; }",
    ".zrt-circle-bpt:hover { transform: scale(1.05); border-color: #7e22ce; background: #f3e8ff; }",
    ".zrt-circle-bpt-active { background: #ede9fe !important; border-color: #6d28d9 !important; box-shadow: 0 0 0 3px rgba(109,40,217,0.28) !important; }",
    ".zrt-c-lbl { font-size: 10.5px; font-weight: 900; letter-spacing: 0.2px; text-transform: uppercase; }",
    ".zrt-c-num { font-size: 17.5px; font-weight: 900; margin: 2px 0; font-variant-numeric: tabular-nums; }",
    ".zrt-c-val { font-size: 13px; font-weight: 900; font-family: monospace; font-variant-numeric: tabular-nums; }",
    ".zrt-icon-btn { background: #fdf2f8; border: 2.5px solid #ec4899; color: #831843; width: 42px; height: 42px; border-radius: 50%; font-size: 21px; font-weight: 900; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; line-height: 1; flex-shrink: 0; }",
    ".zrt-icon-btn:hover { background: #fce7f3; }",
    ".zrt-menu-box { position: absolute; top: 104px; right: 14px; width: 270px; background: #ffffff; border: 2.5px solid #ec4899; border-radius: 14px; box-shadow: 0 18px 44px rgba(131,24,67,0.26); padding: 12px; z-index: 9999; display: none; flex-direction: column; gap: 9px; }",
    ".zrt-menu-btn { width: 100%; text-align: left; padding: 10px 14px; border-radius: 9px; border: 1.5px solid #fbcfe8; background: #fff1f5; color: #831843; font-weight: 800; font-size: 14.5px; cursor: pointer; display: flex; align-items: center; justify-content: space-between; }",
    ".zrt-menu-btn:hover { background: #fce7f3; border-color: #ec4899; }",
    ".zrt-inp { background: #fff; border: 2px solid #ec4899; color: #1e1b4b; font-weight: 800; padding: 7px 12px; border-radius: 999px; font-size: 14.5px; outline: none; }",
    ".zrt-scroll::-webkit-scrollbar, .zrt-top-circles-row::-webkit-scrollbar { width: 8px; height: 8px; }",
    ".zrt-scroll::-webkit-scrollbar-track, .zrt-top-circles-row::-webkit-scrollbar-track { background: #fdf2f8; }",
    ".zrt-scroll::-webkit-scrollbar-thumb, .zrt-top-circles-row::-webkit-scrollbar-thumb { background: #ec4899; border-radius: 8px; }"
  ].join("\n");
  document.head.appendChild(styleEl);

  var app = document.createElement("div");
  app.id = "zepto-rt-batch-dashboard";
  app.className = "zrt-app";
  app.innerHTML = [
    // SINGLE UNIFIED TOP HEADER: ALL CIRCULAR ITEMS + PICKING TYPES SHIFTED INTO RIGHT SPACE
    '<header class="zrt-panel" style="margin: 6px 10px 0; padding: 8px 14px; position: relative;">',
      '<div class="zrt-top-circles-row">',

        // LEFT & CENTER: 5 BATCH CIRCLES + 4 STATUS CIRCLES (ONLY QTY VALUE, NO "Qty:" TEXT)
        '<div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">',
          '<div class="zrt-circle-kpi"><span class="zrt-c-lbl" style="color:#9d174d;">ORDERED</span><span id="kpi-ord-qty" class="zrt-c-num" style="color:#1e1b4b;font-size:16px;">0</span></div>',
          '<div class="zrt-circle-kpi" style="background:#ecfdf5;border-color:#34d399;"><span class="zrt-c-lbl" style="color:#047857;">PICKED</span><span id="kpi-picked" class="zrt-c-num" style="color:#047857;font-size:16px;">0</span></div>',
          '<div class="zrt-circle-kpi" style="background:#fffbeb;border-color:#fbbf24;"><span class="zrt-c-lbl" style="color:#b45309;">PICK PEND</span><span id="kpi-pick-pend" class="zrt-c-num" style="color:#d97706;font-size:16px;">0</span></div>',
          '<div class="zrt-circle-kpi" style="background:#eff6ff;border-color:#60a5fa;"><span class="zrt-c-lbl" style="color:#1d4ed8;">SORTED</span><span id="kpi-sorted" class="zrt-c-num" style="color:#1d4ed8;font-size:16px;">0</span></div>',
          '<div class="zrt-circle-kpi" style="background:#fef2f2;border-color:#f87171;"><span class="zrt-c-lbl" style="color:#b91c1c;">SORT PEND</span><span id="kpi-sort-pend" class="zrt-c-num" style="color:#dc2626;font-size:16px;">0</span></div>',

          '<div style="width: 2px; height: 62px; background: #f9a8d4; margin: 0 3px;"></div>',

          // 4 PICKLIST STATUS CIRCLES: LABEL / COUNT / ONLY QTY NUMBER
          '<div class="zrt-circle-st" style="background:#eff6ff;border-color:#3b82f6;">',
            '<span class="zrt-c-lbl" style="color:#1d4ed8;">IN_PROGRESS</span>',
            '<span id="st-cnt-inprog" class="zrt-c-num" style="color:#1e3a8a;">0</span>',
            '<span id="st-qty-inprog" class="zrt-c-val" style="color:#1d4ed8;">0</span>',
          '</div>',
          '<div class="zrt-circle-st" style="background:#f8fafc;border-color:#64748b;">',
            '<span class="zrt-c-lbl" style="color:#334155;">NOT_STARTED</span>',
            '<span id="st-cnt-notstart" class="zrt-c-num" style="color:#0f172a;">0</span>',
            '<span id="st-qty-notstart" class="zrt-c-val" style="color:#334155;">0</span>',
          '</div>',
          '<div class="zrt-circle-st" style="background:#faf5ff;border-color:#a855f7;">',
            '<span class="zrt-c-lbl" style="color:#7e22ce;">PACK_ASSIGN</span>',
            '<span id="st-cnt-assigned" class="zrt-c-num" style="color:#581c87;">0</span>',
            '<span id="st-qty-assigned" class="zrt-c-val" style="color:#7e22ce;">0</span>',
          '</div>',
          '<div class="zrt-circle-st" style="background:#ecfdf5;border-color:#10b981;">',
            '<span class="zrt-c-lbl" style="color:#047857;">COMPLETED</span>',
            '<span id="st-cnt-comp" class="zrt-c-num" style="color:#064e3b;">0</span>',
            '<span id="st-qty-comp" class="zrt-c-val" style="color:#047857;">0</span>',
          '</div>',
        '</div>',

        // RIGHT SIDE SPACE: SHIFTED batchPickingType CIRCLES + 3-DOT & CLOSE
        '<div style="display: flex; align-items: center; gap: 9px; margin-left: auto; flex-shrink: 0;">',
          '<div style="width: 2px; height: 62px; background: #e9d5ff; margin-right: 2px;"></div>',

          '<div id="zrt-bpt-top-container" style="display: flex; align-items: center; gap: 8px;">',
            '<div class="zrt-circle-bpt"><span class="zrt-c-lbl" style="color:#6b21a8;">TYPES</span><span class="zrt-c-val" style="margin-top:4px;"><span style="color:#047857;">0</span>/<span style="color:#d97706;">0</span></span></div>',
          '</div>',

          '<div style="display: flex; flex-direction: column; align-items: flex-end; gap: 5px; margin-left: 4px;">',
            '<div style="display: flex; align-items: center; gap: 6px;">',
              '<button id="zrt-back-summary-btn" style="display:none; background:#be185d; color:#fff; border:none; border-radius:999px; padding:8px 15px; font-weight:900; font-size:13.5px; cursor:pointer;">← Summary</button>',
              '<button id="zrt-3dot-btn" class="zrt-icon-btn" title="Options & Raw Data">⋮</button>',
              '<button id="zrt-btn-close" class="zrt-icon-btn" style="background:#ffe4e6; border-color:#fb7185; color:#be123c; font-size:17px;" title="Close">✕</button>',
            '</div>',
            '<span id="zrt-sync-dot" style="font-size:12.5px; font-weight:900; color:#047857; white-space:nowrap;">Sync...</span>',
          '</div>',
        '</div>',

      '</div>',

      // 3-DOT DROPDOWN MENU
      '<div id="zrt-3dot-menu" class="zrt-menu-box">',
        '<button id="zrt-menu-toggle-page" class="zrt-menu-btn" style="background:linear-gradient(135deg,#ec4899,#be185d); color:#fff; border:none;"><span>📋 View Raw Data</span><span id="zrt-raw-badge">0</span></button>',
        '<button id="zrt-menu-refresh" class="zrt-menu-btn"><span>🔄 Refresh Now</span><span>⚡</span></button>',
        '<button id="zrt-menu-reset-filter" class="zrt-menu-btn" style="display:none;"><span>✖ Clear Filter</span><span id="zrt-filter-code"></span></button>',
        '<button id="zrt-menu-export" class="zrt-menu-btn" style="background:#ecfdf5; color:#047857; border-color:#6ee7b7;"><span>📥 Export CSV</span><span>⬇</span></button>',
        '<div style="border-top:1.5px solid #fce7f3; margin:2px 0;"></div>',
        '<div style="display:flex; align-items:center; justify-content:space-between; font-size:13.5px; font-weight:800; color:#831843;">',
          '<span>Auto-Refresh</span>',
          '<select id="zrt-refresh-sec" class="zrt-inp" style="width:118px; padding:5px 10px;">',
            '<option value="0">Off</option>',
            '<option value="20">20 sec</option>',
            '<option value="30" selected>30 sec</option>',
            '<option value="60">60 sec</option>',
          '</select>',
        '</div>',
        '<div style="display:flex; align-items:center; justify-content:space-between; font-size:13.5px; font-weight:800; color:#831843;">',
          '<span>Scan Limit</span>',
          '<select id="zrt-max-scan" class="zrt-inp" style="width:118px; padding:5px 10px;">',
            '<option value="500">500 Rows</option>',
            '<option value="1000" selected>1000 Rows</option>',
            '<option value="2000">2000 Rows</option>',
            '<option value="4000">4000 Rows</option>',
          '</select>',
        '</div>',
      '</div>',
    '</header>',

    // THIN PROGRESS BAR
    '<div style="margin: 5px 10px 0; height: 4px; background: #fbcfe8; border-radius: 99px; overflow: hidden;">',
      '<div id="zrt-progress" style="height: 100%; width: 0%; background: linear-gradient(90deg, #ec4899, #8b5cf6); transition: width 0.2s;"></div>',
    '</div>',

    // ==================== PAGE 1: MAIN SUMMARY VIEW ====================
    '<div id="zrt-page-summary" style="flex: 1; display: flex; flex-direction: column; gap: 8px; margin: 6px 10px 8px; overflow: hidden;">',

      // TOP TABLE: 📌 TODAY'S BATCH SUMMARY
      '<section class="zrt-panel" style="padding: 8px 12px; display: flex; flex-direction: column; gap: 6px; max-height: 38vh; min-height: 135px;">',
        '<div style="display: flex; align-items: center; justify-content: space-between;">',
          '<span style="background: #be185d; color: #fff; font-weight: 900; font-size: 13.5px; padding: 4px 12px; border-radius: 8px;">📌 TODAY\'S BATCH SUMMARY</span>',
          '<span id="zrt-batch-count-pill" style="font-size: 14px; font-weight: 900; color: #831843;">0</span>',
        '</div>',
        '<div class="zrt-scroll" style="overflow: auto; flex: 1; border-radius: 8px;">',
          '<table class="zrt-table">',
            '<thead>',
              '<tr>',
                '<th style="text-align:center;">#</th>',
                '<th>batchCode</th>',
                '<th>batchType</th>',
                '<th>status</th>',
                '<th>orderType</th>',
                '<th>orderAllocationTime</th>',
                '<th style="text-align:right;">orderedQty</th>',
                '<th style="text-align:right;">skuCount</th>',
                '<th style="text-align:right;">ordersCount</th>',
                '<th style="text-align:center;">allocatedQty</th>',
                '<th style="text-align:right; background:#dcfce7; color:#166534;">Picked</th>',
                '<th style="text-align:right; background:#fef3c7; color:#92400e;">Picking Pending</th>',
                '<th style="text-align:right; background:#dbeafe; color:#1e40af;">Sorted</th>',
                '<th style="text-align:right; background:#fee2e2; color:#991b1b;">Sorting Pending</th>',
                '<th style="text-align:center;">Picklists</th>',
              '</tr>',
            '</thead>',
            '<tbody id="zrt-batch-tbody">',
              '<tr><td colspan="15" style="text-align:center; padding: 20px; color:#9d174d; font-size:16px;">Loading...</td></tr>',
            '</tbody>',
          '</table>',
        '</div>',
      '</section>',

      // BOTTOM TABLE (ON MAIN PAGE): 📦 PICKING SUMMARY
      '<section class="zrt-panel" style="flex: 1; padding: 8px 12px; display: flex; flex-direction: column; gap: 6px; overflow: hidden;">',
        '<div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">',
          '<div style="display:flex; align-items:center; gap:10px;">',
            '<span style="background: #6d28d9; color: #fff; font-weight: 900; font-size: 13.5px; padding: 4px 12px; border-radius: 8px;">📦 PICKING SUMMARY</span>',
            '<span id="zrt-pick-sum-pill" style="font-size: 14px; font-weight: 900; color: #6b21a8;">0 Unique Zones</span>',
          '</div>',
          '<input id="zrt-pick-sum-search" class="zrt-inp" type="text" placeholder="🔎 Filter zone..." style="width: 240px;" />',
        '</div>',
        '<div class="zrt-scroll" style="flex: 1; overflow: auto; border-radius: 8px;">',
          '<table class="zrt-table">',
            '<thead>',
              '<tr>',
                '<th style="text-align:center; width:50px;">#</th>',
                '<th>zoneCodes (Unique)</th>',
                '<th style="text-align:right; background:#dcfce7; color:#166534;">Picked (Done)</th>',
                '<th style="text-align:right; background:#fef3c7; color:#92400e;">Pending</th>',
                '<th style="text-align:center; background:#fae8ff; color:#86198f;">👤 Active Picker (packerId)</th>',
                '<th style="text-align:right;">assignedQty</th>',
                '<th style="text-align:center;">IN_PROGRESS</th>',
                '<th style="text-align:center;">PACKER_ASSIGNED</th>',
                '<th style="text-align:center;">NOT_STARTED</th>',
                '<th style="text-align:center;">COMPLETED</th>',
                '<th style="text-align:center;">Picklists</th>',
              '</tr>',
            '</thead>',
            '<tbody id="zrt-picking-sum-tbody">',
              '<tr><td colspan="11" style="text-align:center; padding: 26px; color:#9d174d; font-size:16px;">Loading Picking Summary...</td></tr>',
            '</tbody>',
          '</table>',
        '</div>',
      '</section>',
    '</div>',

    // ==================== PAGE 2: SEPARATE RAW DATA VIEW ====================
    '<div id="zrt-page-raw" class="zrt-panel" style="display: none; flex: 1; margin: 6px 10px 8px; padding: 8px 12px; flex-direction: column; gap: 6px; overflow: hidden;">',
      '<div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">',
        '<div style="display: flex; align-items: center; gap: 10px;">',
          '<span style="background: #be185d; color: #fff; font-weight: 900; font-size: 13.5px; padding: 4px 12px; border-radius: 8px;">📋 MATCHED BATCH-PICKLIST RAW DATA</span>',
          '<span id="zrt-picklist-count" style="font-size: 14.5px; font-weight: 900; color: #db2777;">0 Rows</span>',
        '</div>',
        '<input id="zrt-search-input" class="zrt-inp" type="text" placeholder="🔎 Search raw picklist data..." style="width: 280px;" />',
      '</div>',
      '<div class="zrt-scroll" style="flex: 1; overflow: auto; border-radius: 8px;">',
        '<table class="zrt-table">',
          '<thead id="zrt-picklist-thead"></thead>',
          '<tbody id="zrt-picklist-tbody"></tbody>',
        '</table>',
      '</div>',
    '</div>'
  ].join("");

  document.body.appendChild(app);

  // STATE
  var todayBatches = [];
  var matchedPicklists = [];
  var picklistColumns = [];
  var selectedBatchCode = null;
  var selectedPickingType = null;
  var currentView = "SUMMARY";
  var isFetching = false;

  var menuEl = document.getElementById("zrt-3dot-menu");
  var menuBtn = document.getElementById("zrt-3dot-btn");
  var pageSummaryEl = document.getElementById("zrt-page-summary");
  var pageRawEl = document.getElementById("zrt-page-raw");
  var backSummaryBtn = document.getElementById("zrt-back-summary-btn");
  var menuTogglePageBtn = document.getElementById("zrt-menu-toggle-page");

  menuBtn.onclick = function (e) {
    e.stopPropagation();
    menuEl.style.display = menuEl.style.display === "flex" ? "none" : "flex";
  };
  menuEl.onclick = function (e) {
    e.stopPropagation();
  };
  app.onclick = function () {
    menuEl.style.display = "none";
  };

  function switchPage(targetPage) {
    currentView = targetPage;
    menuEl.style.display = "none";
    if (targetPage === "RAW") {
      pageSummaryEl.style.display = "none";
      pageRawEl.style.display = "flex";
      backSummaryBtn.style.display = "inline-block";
      menuTogglePageBtn.innerHTML = '<span>📊 Back to Summary</span><span>←</span>';
      renderMatchedPicklistTable();
    } else {
      pageRawEl.style.display = "none";
      pageSummaryEl.style.display = "flex";
      backSummaryBtn.style.display = "none";
      menuTogglePageBtn.innerHTML = '<span>📋 View Raw Data</span><span id="zrt-raw-badge">' + getFilteredPicklists().length + '</span>';
    }
  }

  menuTogglePageBtn.onclick = function () {
    switchPage(currentView === "SUMMARY" ? "RAW" : "SUMMARY");
  };
  backSummaryBtn.onclick = function () {
    switchPage("SUMMARY");
  };

  document.getElementById("zrt-btn-close").onclick = function () {
    if (window.__ZEPTO_RT_BATCH_TIMER__) {
      clearInterval(window.__ZEPTO_RT_BATCH_TIMER__);
      window.__ZEPTO_RT_BATCH_TIMER__ = null;
    }
    app.remove();
    styleEl.remove();
  };

  function setupAutoRefresh() {
    if (window.__ZEPTO_RT_BATCH_TIMER__) {
      clearInterval(window.__ZEPTO_RT_BATCH_TIMER__);
      window.__ZEPTO_RT_BATCH_TIMER__ = null;
    }
    var sec = Number(document.getElementById("zrt-refresh-sec").value) || 0;
    if (sec > 0) {
      window.__ZEPTO_RT_BATCH_TIMER__ = setInterval(function () {
        if (!isFetching) refreshDashboard();
      }, sec * 1000);
    }
  }

  document.getElementById("zrt-refresh-sec").onchange = setupAutoRefresh;
  document.getElementById("zrt-menu-refresh").onclick = function () {
    menuEl.style.display = "none";
    if (!isFetching) refreshDashboard();
  };

  function updateResetMenuButton() {
    var resetBtn = document.getElementById("zrt-menu-reset-filter");
    var codeSpan = document.getElementById("zrt-filter-code");
    var tags = [];
    if (selectedBatchCode) tags.push(selectedBatchCode);
    if (selectedPickingType) tags.push(selectedPickingType);
    if (tags.length) {
      resetBtn.style.display = "flex";
      codeSpan.textContent = tags.join(" | ");
    } else {
      resetBtn.style.display = "none";
    }
  }

  document.getElementById("zrt-menu-reset-filter").onclick = function () {
    selectedBatchCode = null;
    selectedPickingType = null;
    updateResetMenuButton();
    menuEl.style.display = "none";
    renderAllViews();
  };

  document.getElementById("zrt-pick-sum-search").oninput = function () {
    renderPickingSummaryTable();
  };

  document.getElementById("zrt-search-input").oninput = function () {
    renderMatchedPicklistTable();
  };

  function getRowPickingType(r) {
    return String(r.batchPickingType || r.pickingType || r.picklistType || "OTHER").trim() || "OTHER";
  }

  function getBatchOnlyFilteredPicklists() {
    if (!selectedBatchCode) return matchedPicklists;
    return matchedPicklists.filter(function (r) {
      return r.__matchedBatchCode === selectedBatchCode;
    });
  }

  function getFilteredPicklists() {
    var rows = getBatchOnlyFilteredPicklists();
    if (!selectedPickingType) return rows;
    return rows.filter(function (r) {
      return getRowPickingType(r) === selectedPickingType;
    });
  }

  function getVisibleRawPicklists() {
    var base = getFilteredPicklists();
    var q = document.getElementById("zrt-search-input").value.toLowerCase().trim();
    if (!q) return base;
    return base.filter(function (r) {
      return JSON.stringify(r).toLowerCase().indexOf(q) !== -1;
    });
  }

  // RENDER CIRCULAR batchPickingType CONTAINERS IN TOP RIGHT SPACE ("Picked/Pending" -> "0/0")
  function renderTopBatchPickingTypeContainers() {
    var stripEl = document.getElementById("zrt-bpt-top-container");
    var baseRows = getBatchOnlyFilteredPicklists();

    if (!baseRows.length) {
      stripEl.innerHTML =
        '<div class="zrt-circle-bpt" style="cursor:default;">' +
          '<span class="zrt-c-lbl" style="color:#6b21a8;">NO TYPE</span>' +
          '<span class="zrt-c-val" style="margin-top:4px;"><span style="color:#047857;">0</span>/<span style="color:#d97706;">0</span></span>' +
        '</div>';
      return;
    }

    var typeMap = new Map();
    baseRows.forEach(function (r) {
      var bType = getRowPickingType(r);
      if (!typeMap.has(bType)) {
        typeMap.set(bType, { typeName: bType, picked: 0, pending: 0 });
      }
      var item = typeMap.get(bType);
      var pp = extractPicklistPickedAndPending(r);
      item.picked += pp.picked;
      item.pending += pp.pending;
    });

    var typeList = Array.from(typeMap.values()).sort(function (a, b) {
      return b.pending - a.pending || b.picked - a.picked;
    });

    var cardsHtml = [];
    typeList.forEach(function (t) {
      var isAct = selectedPickingType === t.typeName;
      cardsHtml.push(
        '<div class="zrt-circle-bpt ' + (isAct ? "zrt-circle-bpt-active" : "") + '" data-bptype="' + t.typeName + '" title="' + t.typeName + ' • Picked: ' + fmtNum(t.picked) + ' / Pending: ' + fmtNum(t.pending) + ' (Click to filter)">' +
          '<span class="zrt-c-lbl" style="color:#6b21a8;word-break:break-word;">' + t.typeName + '</span>' +
          '<span class="zrt-c-val" style="margin-top:3px;color:#047857;">' + fmtNum(t.picked) + '</span>' +
          '<span style="width:54px;height:1.5px;background:#d8b4fe;margin:2px 0;"></span>' +
          '<span class="zrt-c-val" style="color:#d97706;">' + fmtNum(t.pending) + '</span>' +
        '</div>'
      );
    });

    stripEl.innerHTML = cardsHtml.join("");

    stripEl.querySelectorAll(".zrt-circle-bpt").forEach(function (card) {
      card.onclick = function () {
        var clickedType = card.getAttribute("data-bptype");
        if (!clickedType) return;
        selectedPickingType = selectedPickingType === clickedType ? null : clickedType;
        updateResetMenuButton();
        renderAllViews();
      };
    });
  }

  // UPDATE TOP CIRCULAR PICKLIST STATUS + ONLY ASSIGNED QTY VALUE (NO "Qty:" PREFIX)
  function renderTopStatusAndAssignedKpis() {
    var rows = getFilteredPicklists();
    var stats = {
      IN_PROGRESS: { count: 0, assignedQty: 0 },
      NOT_STARTED: { count: 0, assignedQty: 0 },
      PACKER_ASSIGNED: { count: 0, assignedQty: 0 },
      COMPLETED: { count: 0, assignedQty: 0 }
    };

    rows.forEach(function (r) {
      var st = String(r.status || "").trim().toUpperCase();
      var aQty = extractAssignedQty(r);
      if (stats[st]) {
        stats[st].count += 1;
        stats[st].assignedQty += aQty;
      }
    });

    document.getElementById("st-cnt-inprog").textContent = fmtNum(stats.IN_PROGRESS.count);
    document.getElementById("st-qty-inprog").textContent = fmtNum(stats.IN_PROGRESS.assignedQty);

    document.getElementById("st-cnt-notstart").textContent = fmtNum(stats.NOT_STARTED.count);
    document.getElementById("st-qty-notstart").textContent = fmtNum(stats.NOT_STARTED.assignedQty);

    document.getElementById("st-cnt-assigned").textContent = fmtNum(stats.PACKER_ASSIGNED.count);
    document.getElementById("st-qty-assigned").textContent = fmtNum(stats.PACKER_ASSIGNED.assignedQty);

    document.getElementById("st-cnt-comp").textContent = fmtNum(stats.COMPLETED.count);
    document.getElementById("st-qty-comp").textContent = fmtNum(stats.COMPLETED.assignedQty);

    var rawBadge = document.getElementById("zrt-raw-badge");
    if (rawBadge) rawBadge.textContent = rows.length;
  }

  // RENDER TOP HEADING: TODAY'S BATCH SUMMARY
  function renderBatchHeadingTable() {
    var tbody = document.getElementById("zrt-batch-tbody");
    var countPill = document.getElementById("zrt-batch-count-pill");

    var plCountByBatch = {};
    matchedPicklists.forEach(function (r) {
      var bc = r.__matchedBatchCode;
      plCountByBatch[bc] = (plCountByBatch[bc] || 0) + 1;
    });

    var sumOrdQty = 0, sumPicked = 0, sumPickPend = 0, sumSorted = 0, sumSortPend = 0;

    if (!todayBatches.length) {
      countPill.textContent = "0 Batches";
      document.getElementById("kpi-ord-qty").textContent = "0";
      document.getElementById("kpi-picked").textContent = "0";
      document.getElementById("kpi-pick-pend").textContent = "0";
      document.getElementById("kpi-sorted").textContent = "0";
      document.getElementById("kpi-sort-pend").textContent = "0";
      tbody.innerHTML = '<tr><td colspan="15" style="text-align:center; padding: 20px; color:#be185d; font-size:16px; font-weight:800;">No Today Batch Found (' + getTodayIstKey() + ')</td></tr>';
      return;
    }

    var rowsHtml = [];
    todayBatches.forEach(function (b, idx) {
      var pSplit = splitSlashMetric(b.pickedQtyText);
      var sSplit = splitSlashMetric(b.sortedQtyText);

      sumOrdQty += Number(b.orderedQty || 0);
      sumPicked += pSplit.done;
      sumPickPend += pSplit.pending;
      sumSorted += sSplit.done;
      sumSortPend += sSplit.pending;

      var isSel = selectedBatchCode === b.batchCode;
      var bg = idx % 2 === 0 ? "#ffffff" : "#fff1f5";
      var plCount = plCountByBatch[b.batchCode] || 0;

      rowsHtml.push(
        '<tr class="zrt-batch-row ' + (isSel ? "zrt-batch-selected" : "") + '" data-bcode="' + b.batchCode + '" style="background:' + bg + ';">' +
          '<td style="text-align:center; font-weight:900; color:#831843;">' + (idx + 1) + '</td>' +
          '<td style="font-family:monospace; font-weight:900; font-size:16.5px; color:#be185d;">' + b.batchCode + '</td>' +
          '<td><span style="background:#ede9fe; color:#6d28d9; border:1.5px solid #c4b5fd; padding:3px 9px; border-radius:999px; font-weight:900; font-size:13.5px;">' + b.batchType + '</span></td>' +
          '<td><span style="background:#dcfce7; color:#166534; border:1.5px solid #86efac; padding:3px 9px; border-radius:999px; font-weight:900; font-size:13.5px;">' + (b.status || "-") + '</span></td>' +
          '<td style="font-weight:900;">' + (b.orderType || "-") + '</td>' +
          '<td style="font-family:monospace; font-size:14.5px; color:#334155; font-weight:800;">' + formatIstDateTime(b.orderAllocationTime) + '</td>' +
          '<td style="text-align:right; font-weight:900; font-size:16.5px;">' + fmtNum(b.orderedQty || 0) + '</td>' +
          '<td style="text-align:right; font-weight:900; color:#6b21a8;">' + fmtNum(b.skuCount || 0) + '</td>' +
          '<td style="text-align:right; font-weight:900;">' + fmtNum(b.ordersCount || 0) + '</td>' +
          '<td style="text-align:center; font-family:monospace; font-weight:900; color:#0369a1;">' + (b.allocatedQty || "-") + '</td>' +
          '<td style="text-align:right; font-weight:900; font-size:17px; color:#047857; background:rgba(16,185,129,0.08);">' + fmtNum(pSplit.done) + '</td>' +
          '<td style="text-align:right; font-weight:900; font-size:17px; color:#d97706; background:rgba(245,158,11,0.10);">' + fmtNum(pSplit.pending) + '</td>' +
          '<td style="text-align:right; font-weight:900; font-size:17px; color:#1d4ed8; background:rgba(59,130,246,0.08);">' + fmtNum(sSplit.done) + '</td>' +
          '<td style="text-align:right; font-weight:900; font-size:17px; color:#dc2626; background:rgba(239,68,68,0.08);">' + fmtNum(sSplit.pending) + '</td>' +
          '<td style="text-align:center;"><span style="background:#fce7f3; color:#be185d; border:1.5px solid #f472b6; padding:3px 11px; border-radius:999px; font-weight:900; font-size:14.5px;">' + plCount + '</span></td>' +
        '</tr>'
      );
    });

    countPill.textContent = todayBatches.length + " Batches" + (selectedBatchCode ? " • Filter: " + selectedBatchCode : "");
    document.getElementById("kpi-ord-qty").textContent = fmtNum(sumOrdQty);
    document.getElementById("kpi-picked").textContent = fmtNum(sumPicked);
    document.getElementById("kpi-pick-pend").textContent = fmtNum(sumPickPend);
    document.getElementById("kpi-sorted").textContent = fmtNum(sumSorted);
    document.getElementById("kpi-sort-pend").textContent = fmtNum(sumSortPend);

    tbody.innerHTML = rowsHtml.join("");

    tbody.querySelectorAll(".zrt-batch-row").forEach(function (tr) {
      tr.onclick = function () {
        var bc = tr.getAttribute("data-bcode");
        selectedBatchCode = selectedBatchCode === bc ? null : bc;
        updateResetMenuButton();
        renderAllViews();
      };
    });
  }

  // RENDER PICKING SUMMARY TABLE
  function renderPickingSummaryTable() {
    var tbody = document.getElementById("zrt-picking-sum-tbody");
    var pill = document.getElementById("zrt-pick-sum-pill");
    var q = document.getElementById("zrt-pick-sum-search").value.toLowerCase().trim();

    var rows = getFilteredPicklists();
    if (!rows.length) {
      pill.textContent = "0 Unique Zones";
      tbody.innerHTML = '<tr><td colspan="11" style="text-align:center; padding: 26px; color:#be185d; font-size:16px; font-weight:800;">No matched picklist data for Picking Summary.</td></tr>';
      return;
    }

    var groupMap = new Map();
    var totalActivePickerSet = new Set();

    rows.forEach(function (r) {
      var uniqZone = extractUniqueZonesString(r.zoneCodes !== undefined ? r.zoneCodes : (r.zoneCode || r.zone));

      if (!groupMap.has(uniqZone)) {
        groupMap.set(uniqZone, {
          zoneCodes: uniqZone,
          picked: 0,
          pending: 0,
          assignedQty: 0,
          packerSet: new Set(),
          IN_PROGRESS: 0,
          PACKER_ASSIGNED: 0,
          NOT_STARTED: 0,
          COMPLETED: 0,
          totalPicklists: 0
        });
      }

      var grp = groupMap.get(uniqZone);
      var pp = extractPicklistPickedAndPending(r);
      grp.picked += pp.picked;
      grp.pending += pp.pending;
      grp.assignedQty += extractAssignedQty(r);
      grp.totalPicklists += 1;

      var st = String(r.status || "").trim().toUpperCase();
      if (grp[st] !== undefined) grp[st] += 1;

      var pid = r.packerId !== undefined && r.packerId !== null ? String(r.packerId).trim() : "";
      if (pid && pid.toLowerCase() !== "null" && pid.toLowerCase() !== "unassigned" && pid !== "-") {
        if (st !== "COMPLETED") {
          grp.packerSet.add(pid);
          totalActivePickerSet.add(pid);
        }
      }
    });

    var groups = Array.from(groupMap.values());
    if (q) {
      groups = groups.filter(function (g) {
        return g.zoneCodes.toLowerCase().indexOf(q) !== -1;
      });
    }

    groups.sort(function (a, b) {
      return b.pending - a.pending || b.picked - a.picked;
    });

    pill.textContent =
      groups.length + " Unique Zones • Active Pickers: " + totalActivePickerSet.size +
      (selectedPickingType ? " • Type: " + selectedPickingType : "");

    if (!groups.length) {
      tbody.innerHTML = '<tr><td colspan="11" style="text-align:center; padding: 22px; color:#be185d; font-size:16px; font-weight:800;">No matching zone found.</td></tr>';
      return;
    }

    var sumPicked = 0, sumPending = 0, sumAssigned = 0, sumInProg = 0, sumPackAss = 0, sumNotStart = 0, sumComp = 0, sumPl = 0;
    var html = [];

    groups.forEach(function (g, i) {
      sumPicked += g.picked;
      sumPending += g.pending;
      sumAssigned += g.assignedQty;
      sumInProg += g.IN_PROGRESS;
      sumPackAss += g.PACKER_ASSIGNED;
      sumNotStart += g.NOT_STARTED;
      sumComp += g.COMPLETED;
      sumPl += g.totalPicklists;

      var bg = i % 2 === 0 ? "#ffffff" : "#fff1f5";
      html.push(
        '<tr class="zrt-pl-row" style="background:' + bg + ';">' +
          '<td style="text-align:center; font-weight:900; color:#831843;">' + (i + 1) + '</td>' +
          '<td style="font-family:monospace; font-weight:900; font-size:16.5px; color:#be185d;">' + g.zoneCodes + '</td>' +
          '<td style="text-align:right; font-weight:900; font-size:17.5px; color:#047857; background:rgba(16,185,129,0.08);">' + fmtNum(g.picked) + '</td>' +
          '<td style="text-align:right; font-weight:900; font-size:17.5px; color:#d97706; background:rgba(245,158,11,0.10);">' + fmtNum(g.pending) + '</td>' +
          '<td style="text-align:center; background:rgba(217,70,239,0.08);"><span style="display:inline-flex; align-items:center; justify-content:center; min-width:34px; height:34px; background:#fdf4ff; color:#86198f; border:2px solid #e879f9; padding:0 10px; border-radius:999px; font-weight:900; font-size:15.5px;">' + g.packerSet.size + '</span></td>' +
          '<td style="text-align:right; font-weight:900; font-size:16.5px; color:#1e1b4b;">' + fmtNum(g.assignedQty) + '</td>' +
          '<td style="text-align:center; font-weight:900; font-size:16px; color:#1d4ed8;">' + fmtNum(g.IN_PROGRESS) + '</td>' +
          '<td style="text-align:center; font-weight:900; font-size:16px; color:#7e22ce;">' + fmtNum(g.PACKER_ASSIGNED) + '</td>' +
          '<td style="text-align:center; font-weight:900; font-size:16px; color:#475569;">' + fmtNum(g.NOT_STARTED) + '</td>' +
          '<td style="text-align:center; font-weight:900; font-size:16px; color:#047857;">' + fmtNum(g.COMPLETED) + '</td>' +
          '<td style="text-align:center; font-weight:900; font-size:16px; color:#831843;">' + fmtNum(g.totalPicklists) + '</td>' +
        '</tr>'
      );
    });

    html.push(
      '<tr style="background:linear-gradient(90deg,#fce7f3,#fbcfe8); font-weight:900; border-top:2.5px solid #be185d;">' +
        '<td colspan="2" style="text-align:right; font-weight:900; font-size:16.5px; color:#831843;">TOTAL</td>' +
        '<td style="text-align:right; font-weight:900; font-size:18px; color:#047857;">' + fmtNum(sumPicked) + '</td>' +
        '<td style="text-align:right; font-weight:900; font-size:18px; color:#b45309;">' + fmtNum(sumPending) + '</td>' +
        '<td style="text-align:center; font-weight:900; font-size:18px; color:#86198f;">' + fmtNum(totalActivePickerSet.size) + '</td>' +
        '<td style="text-align:right; font-weight:900; font-size:17.5px; color:#1e1b4b;">' + fmtNum(sumAssigned) + '</td>' +
        '<td style="text-align:center; font-weight:900; font-size:17px; color:#1d4ed8;">' + fmtNum(sumInProg) + '</td>' +
        '<td style="text-align:center; font-weight:900; font-size:17px; color:#7e22ce;">' + fmtNum(sumPackAss) + '</td>' +
        '<td style="text-align:center; font-weight:900; font-size:17px; color:#334155;">' + fmtNum(sumNotStart) + '</td>' +
        '<td style="text-align:center; font-weight:900; font-size:17px; color:#047857;">' + fmtNum(sumComp) + '</td>' +
        '<td style="text-align:center; font-weight:900; font-size:17px; color:#831843;">' + fmtNum(sumPl) + '</td>' +
      '</tr>'
    );

    tbody.innerHTML = html.join("");
  }

  // RENDER PAGE 2: RAW MATCHED BATCH-PICKLIST TABLE
  function renderMatchedPicklistTable() {
    var thead = document.getElementById("zrt-picklist-thead");
    var tbody = document.getElementById("zrt-picklist-tbody");
    var countEl = document.getElementById("zrt-picklist-count");

    var visible = getVisibleRawPicklists();
    countEl.textContent = visible.length + " / " + matchedPicklists.length + " Rows";

    if (!visible.length) {
      thead.innerHTML = "";
      tbody.innerHTML = '<tr><td style="text-align:center; padding: 40px; color:#be185d; font-size:16px; font-weight:800;">No matched raw rows.</td></tr>';
      return;
    }

    var colMap = {};
    matchedPicklists.forEach(function (r) {
      Object.keys(r).forEach(function (k) {
        if (k.indexOf("__") !== 0) colMap[k] = true;
      });
    });

    var priorityCols = ["batchCode", "batchPickingType", "zoneCodes", "code", "picklistCode", "status", "assignedQty", "pickedQty", "pendingQty", "pickedQtyText", "packerId", "packerName"];
    var orderedCols = [];
    priorityCols.forEach(function (p) {
      if (colMap[p]) {
        orderedCols.push(p);
        delete colMap[p];
      }
    });
    picklistColumns = orderedCols.concat(Object.keys(colMap));

    thead.innerHTML =
      "<tr><th style='text-align:center;'>#</th><th>Matched batchCode</th><th>Picked (Done)</th><th>Pending</th>" +
      picklistColumns.map(function (c) { return "<th>" + c + "</th>"; }).join("") +
      "</tr>";

    var html = [];
    for (var i = 0; i < visible.length; i++) {
      var r = visible[i];
      var pp = extractPicklistPickedAndPending(r);
      var bg = i % 2 === 0 ? "#ffffff" : "#fff1f5";
      var cells =
        "<td style='text-align:center; font-weight:900; color:#831843;'>" + (i + 1) + "</td>" +
        "<td style='font-family:monospace; font-weight:900; color:#be185d; background:#fdf2f8;'>" + r.__matchedBatchCode + "</td>" +
        "<td style='text-align:right; font-weight:900; color:#047857; background:rgba(16,185,129,0.08);'>" + fmtNum(pp.picked) + "</td>" +
        "<td style='text-align:right; font-weight:900; color:#d97706; background:rgba(245,158,11,0.10);'>" + fmtNum(pp.pending) + "</td>";

      for (var j = 0; j < picklistColumns.length; j++) {
        var col = picklistColumns[j];
        var valStr = fmtCell(r[col]);
        var style = "";
        if (col.toLowerCase().indexOf("status") !== -1) style = "color:#047857; font-weight:900;";
        else if (col.toLowerCase().indexOf("code") !== -1 || col.toLowerCase().indexOf("id") !== -1) style = "font-family:monospace; color:#6b21a8; font-weight:800;";
        cells += "<td style='" + style + "max-width:320px; overflow:hidden; text-overflow:ellipsis;' title='" + String(valStr).replace(/'/g, "'") + "'>" + valStr + "</td>";
      }
      html.push("<tr class='zrt-pl-row' style='background:" + bg + ";'>" + cells + "</tr>");
    }
    tbody.innerHTML = html.join("");
  }

  function renderAllViews() {
    renderTopBatchPickingTypeContainers();
    renderTopStatusAndAssignedKpis();
    renderBatchHeadingTable();
    renderPickingSummaryTable();
    if (currentView === "RAW") {
      renderMatchedPicklistTable();
    }
  }

  // CSV EXPORT
  document.getElementById("zrt-menu-export").onclick = function () {
    menuEl.style.display = "none";
    if (!todayBatches.length && !matchedPicklists.length) {
      return alert("No data to export!");
    }

    var lines = [];
    if (currentView === "RAW" && matchedPicklists.length > 0) {
      var rawRows = getVisibleRawPicklists();
      var cols = Object.keys(matchedPicklists[0]).filter(function (k) { return k.indexOf("__") !== 0; });
      lines.push(["Matched_BatchCode", "Picked_Done", "Pending"].concat(cols).join(","));
      rawRows.forEach(function (r) {
        var pp = extractPicklistPickedAndPending(r);
        var prefix = ['"' + r.__matchedBatchCode + '"', pp.picked, pp.pending];
        var rest = cols.map(function (c) { return '"' + String(fmtCell(r[c])).split('"').join('""') + '"'; });
        lines.push(prefix.concat(rest).join(","));
      });
    } else {
      lines.push(["zoneCodes", "Picked_Done", "Pending", "Active_Picker_Count", "assignedQty", "IN_PROGRESS", "PACKER_ASSIGNED", "NOT_STARTED", "COMPLETED", "Total_Picklists"].join(","));
      var trs = document.querySelectorAll("#zrt-picking-sum-tbody tr.zrt-pl-row");
      trs.forEach(function (tr) {
        var tds = tr.querySelectorAll("td");
        if (tds.length >= 11) {
          var rowVals = [];
          for (var k = 1; k < 11; k++) {
            rowVals.push('"' + tds[k].textContent.trim().split('"').join('""') + '"');
          }
          lines.push(rowVals.join(","));
        }
      });
    }

    var blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "zepto_" + currentView.toLowerCase() + "_" + getTodayIstKey() + "_" + Date.now() + ".csv";
    a.click();
  };

  // 4. FETCH & MATCH WORKFLOW
  async function refreshDashboard() {
    isFetching = true;
    var syncDot = document.getElementById("zrt-sync-dot");
    var progEl = document.getElementById("zrt-progress");
    var maxScan = Number(document.getElementById("zrt-max-scan").value) || 1000;

    try {
      var headers = getHeaders();
      progEl.style.width = "15%";
      syncDot.textContent = "Syncing...";

      var allFetchedBatches = [];
      var seenBatches = new Set();
      var bPageSize = 50;

      for (var bp = 0; bp < 3; bp++) {
        var bUrl = "https://thor.zepto.co.in/api/v1/batch?pageNo=" + bp + "&pageSize=" + bPageSize;
        var bRes = await fetch(bUrl, {
          headers: headers,
          referrer: "https://wms-ui.zepto.co.in/",
          method: "GET",
          mode: "cors",
          credentials: "include"
        });

        if (bRes.status === 401) throw new Error("401 Unauthorized: Refresh WMS page (F5).");
        if (!bRes.ok && bPageSize > 20 && bp === 0) {
          bPageSize = 20;
          bp = -1;
          continue;
        }
        if (!bRes.ok) throw new Error("Batch HTTP " + bRes.status);

        var bJson = await bRes.json();
        var bList = extractArray(bJson);
        if (!bList.length) break;

        bList.forEach(function (item) {
          var key = item.id || item.batchCode;
          if (key && !seenBatches.has(key)) {
            seenBatches.add(key);
            allFetchedBatches.push(item);
          }
        });

        if (bJson.hasNext === false || bJson.last === true || bList.length < bPageSize) break;
      }

      todayBatches = allFetchedBatches.filter(function (b) {
        var hasValidBatchType =
          b.batchType !== null &&
          b.batchType !== undefined &&
          String(b.batchType).trim() !== "" &&
          String(b.batchType).trim().toLowerCase() !== "null";
        return hasValidBatchType && isTodayInIST(b.orderAllocationTime) && Boolean(b.batchCode);
      });

      var validBatchCodeSet = new Set(
        todayBatches.map(function (b) { return String(b.batchCode).trim(); })
      );

      if (selectedBatchCode && !validBatchCodeSet.has(selectedBatchCode)) {
        selectedBatchCode = null;
        updateResetMenuButton();
      }

      if (validBatchCodeSet.size === 0) {
        matchedPicklists = [];
        renderAllViews();
        progEl.style.width = "100%";
        syncDot.textContent = "● " + new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        return;
      }

      progEl.style.width = "35%";
      var newMatchedPicklists = [];
      var seenPl = new Set();
      var scannedCount = 0;
      var plPage = 0;
      var plPageSize = 100;

      while (scannedCount < maxScan) {
        syncDot.textContent = "P" + plPage + " (" + newMatchedPicklists.length + ")";
        var plUrl = "https://thor.zepto.co.in/api/v1/batch-picklist?pageNo=" + plPage + "&pageSize=" + plPageSize;
        var plRes = await fetch(plUrl, {
          headers: headers,
          referrer: "https://wms-ui.zepto.co.in/",
          method: "GET",
          mode: "cors",
          credentials: "include"
        });

        if (plRes.status === 401) throw new Error("401 Unauthorized: Refresh WMS page (F5).");
        if (!plRes.ok) {
          if (plPageSize > 17 && plPage === 0) {
            plPageSize = 17;
            continue;
          }
          throw new Error("Picklist HTTP " + plRes.status);
        }

        var plJson = await plRes.json();
        var plList = extractArray(plJson);
        if (!plList.length) break;

        var addedOnPage = 0;
        for (var i = 0; i < plList.length; i++) {
          var row = plList[i];
          var uid = String(row.id || row.batchPicklistId || row.picklistCode || row.code || JSON.stringify(row));
          if (seenPl.has(uid)) continue;
          seenPl.add(uid);
          scannedCount++;
          addedOnPage++;

          var rowBCode = extractRowBatchCode(row);
          var matchedCode = "";

          if (rowBCode && validBatchCodeSet.has(rowBCode)) {
            matchedCode = rowBCode;
          } else {
            var rowStr = JSON.stringify(row);
            validBatchCodeSet.forEach(function (bc) {
              if (!matchedCode && rowStr.indexOf(bc) !== -1) matchedCode = bc;
            });
          }

          if (matchedCode) {
            newMatchedPicklists.push(Object.assign({}, row, { __matchedBatchCode: matchedCode }));
          }
        }

        progEl.style.width = (35 + Math.min(65, Math.round((scannedCount / maxScan) * 65))) + "%";

        if (addedOnPage === 0) break;
        if (plJson.hasNext === false || plJson.last === true) break;
        if (plList.length < plPageSize && plPageSize === 17) break;

        plPage++;
      }

      matchedPicklists = newMatchedPicklists;
      renderAllViews();

      progEl.style.width = "100%";
      syncDot.textContent = "● " + new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      syncDot.style.color = "#047857";
    } catch (err) {
      console.error(err);
      syncDot.textContent = "⚠ Error";
      syncDot.style.color = "#dc2626";
      document.getElementById("zrt-batch-tbody").innerHTML =
        '<tr><td colspan="15" style="text-align:center; padding: 20px; color:#dc2626; font-size:16px; font-weight:900;">' + err.message + '</td></tr>';
    } finally {
      isFetching = false;
    }
  }

  setupAutoRefresh();
  refreshDashboard();
})();
