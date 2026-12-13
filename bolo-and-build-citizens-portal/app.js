(function () {
  "use strict";

  var STORAGE_KEY = "infinitiq_nagarpulse_cfpb_sqlite_v8";
  var THEME_KEY = "infinitiq_nagarpulse_theme_v8";

  var SAMPLES = {
    streetlight: {
      location: "Ward 14, Nehru Nagar Main Junction, Kurnool",
      urgency: "auto",
      text: "Two streetlights near Ward 14 main junction have been flickering and completely dark for three nights, creating an urgent safety hazard for commuters and students at night."
    },
    water: {
      location: "Ward 7, Gandhi Bazaar Cross Street, Kurnool",
      urgency: "auto",
      text: "There is an urgent water supply pipeline leak on Gandhi Bazaar Cross Street wasting clean drinking water and causing low water pressure in nearby homes since morning."
    },
    road: {
      location: "Ward 22, Station Approach Road, Kurnool",
      urgency: "auto",
      text: "Deep road potholes and rainwater waterlogging on Station Approach Road are slowing traffic and causing two-wheeler skids near the bus stop."
    },
    garbage: {
      location: "Ward 11, Market Lane Behind Vegetable Yard, Kurnool",
      urgency: "auto",
      text: "Household garbage collection has been missed for four days behind the vegetable market, leading to overflowing bins and foul odor."
    }
  };

  var CATEGORIES = [
    "Streetlights & Power",
    "Water Supply",
    "Roads & Drainage",
    "Sanitation & Waste",
    "General Civic"
  ];

  var OPEN_RESOURCES_TEXT = [
    "CFPB Consumer Complaints 2024: https://www.consumerfinance.gov/data-research/consumer-complaints/",
    "OpenStreetMap Nominatim Geocoding API: https://nominatim.openstreetmap.org/",
    "Open-Meteo Weather & Rainfall API: https://open-meteo.com/",
    "Data.gov.in (India Open Government Data): https://data.gov.in/",
    "NYC 311 Service Requests Open Data: https://data.cityofnewyork.us/Social-Services/311-Service-Requests-from-2010-to-Present/erm2-nwe9"
  ].join("\n");

  function seedRecords() {
    var stamp = new Date().toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
    return [
      {
        id: "PULSE-2026-01",
        reporterName: "Ward Resident",
        location: SAMPLES.streetlight.location,
        text: SAMPLES.streetlight.text,
        category: "Streetlights & Power",
        urgency: "High",
        department: "Municipal Electrical & Streetlight Wing",
        sla: "Target SLA: Within 24-48 hours",
        slaShort: "24-48 hrs",
        status: "Routed",
        timestamp: stamp
      },
      {
        id: "PULSE-2026-02",
        reporterName: "Street Citizen",
        location: SAMPLES.water.location,
        text: SAMPLES.water.text,
        category: "Water Supply",
        urgency: "High",
        department: "Municipal Water Works & Supply Wing",
        sla: "Target SLA: Within 12-24 hours",
        slaShort: "12-24 hrs",
        status: "Routed",
        timestamp: stamp
      },
      {
        id: "PULSE-2026-03",
        reporterName: "Daily Commuter",
        location: SAMPLES.road.location,
        text: SAMPLES.road.text,
        category: "Roads & Drainage",
        urgency: "Medium",
        department: "Municipal Engineering & Roads Wing",
        sla: "Target SLA: Within 48-72 hours",
        slaShort: "48-72 hrs",
        status: "Draft Ready",
        timestamp: stamp
      }
    ];
  }

  function readLocalStore() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    var seeded = seedRecords();
    writeLocalStore(seeded);
    return seeded;
  }

  function writeLocalStore(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {}
  }

  var backendConnected = false;
  var storageModeBadge = document.getElementById("storageModeBadge");
  var cfpbPayloadCache = null;

  function setStorageBadge(isSql) {
    backendConnected = isSql;
    if (!storageModeBadge) return;
    storageModeBadge.textContent = isSql
      ? "DB: SQLite API Connected (nagarpulse.db)"
      : "DB: LocalStorage + CFPB Ready";
  }

  function loadCfpbJson() {
    if (cfpbPayloadCache) return Promise.resolve(cfpbPayloadCache);
    return fetch("cfpb_dataset.json")
      .then(function (r) { return r.json(); })
      .then(function (d) {
        cfpbPayloadCache = d;
        var countSpan = document.getElementById("cfpbTotalCount");
        if (countSpan && d && typeof d.totalRows === "number") {
          countSpan.textContent = String(d.totalRows);
        }
        return d;
      })
      .catch(function () {
        return null;
      });
  }

  function importCfpbIntoRecords() {
    loadCfpbJson().then(function (d) {
      if (!d || !Array.isArray(d.samples) || d.samples.length === 0) return;
      var stamp = new Date().toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
      var existingIds = {};
      for (var i = 0; i < records.length; i += 1) {
        existingIds[records[i].id] = true;
      }
      var added = 0;
      for (var j = 0; j < Math.min(8, d.samples.length); j += 1) {
        var s = d.samples[j];
        if (existingIds[s.id]) continue;
        var info = classifyIssue(s.text + " " + s.issue + " " + s.product, s.location, "auto");
        var item = {
          id: s.id,
          reporterName: s.reporterName,
          location: s.location,
          text: s.text,
          category: info.category,
          urgency: info.urgency,
          department: info.department,
          sla: info.sla,
          slaShort: info.slaShort,
          status: "Routed",
          timestamp: stamp
        };
        records.push(item);
        added += 1;
        if (backendConnected) {
          fetch("/api/grievances", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item)
          }).catch(function () {});
        }
      }
      writeLocalStore(records);
      renderAll();
      if (records.length > 0) setActiveTicket(records[0].id, true);
      if (voiceStatusLine) {
        voiceStatusLine.textContent =
          "Imported " + added + " CFPB 2024 dataset records (total " + d.totalRows + " rows in CFPB_Consumer_Complaints_2024.csv).";
      }
    });
  }

  function syncFromBackend() {
    if (window.location.protocol === "file:") {
      setStorageBadge(false);
      return Promise.resolve(false);
    }
    return fetch("/api/grievances")
      .then(function (resp) {
        if (!resp.ok) throw new Error("API unavailable");
        return resp.json();
      })
      .then(function (rows) {
        if (Array.isArray(rows)) {
          records = rows.map(function (r) {
            r.slaShort = r.slaShort || (r.sla && r.sla.indexOf("12") !== -1 ? "12-24 hrs" : r.sla && r.sla.indexOf("24-48") !== -1 ? "24-48 hrs" : r.sla && r.sla.indexOf("Within 24") !== -1 ? "Within 24 hrs" : "48-72 hrs");
            return r;
          });
          writeLocalStore(records);
          setStorageBadge(true);
          if (records.length > 0 && !getRecordById(activeTicketId)) {
            activeTicketId = records[0].id;
          }
          renderAll();
          showTicketMatch(activeTicketId);
          return true;
        }
        return false;
      })
      .catch(function () {
        setStorageBadge(false);
        return false;
      });
  }

  function fetchLiveOpenWeather() {
    var badge = document.getElementById("liveWeatherBadge");
    var summary = document.getElementById("liveWeatherSummary");
    if (!summary) return;
    fetch("https://api.open-meteo.com/v1/forecast?latitude=15.8281&longitude=78.0373&current_weather=true")
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.current_weather) {
          var cw = d.current_weather;
          if (badge) badge.textContent = "LIVE API";
          summary.textContent =
            "Open-Meteo Live Feed (Kurnool): " + cw.temperature + "°C, Wind " + cw.windspeed + " km/h — paired with CFPB 2024 & civic routing.";
        }
      })
      .catch(function () {
        if (badge) badge.textContent = "OFFLINE";
        summary.textContent = "CFPB 2024 dataset + SQLite & LocalStorage active offline; Open-Meteo ready when online.";
      });
  }

  function classifyIssue(text, location, urgencyOverride) {
    var combined = (text + " " + location).toLowerCase();
    var category = "General Civic";
    var department = "Municipal Citizen Facilitation Cell";
    var sla = "Target SLA: Within 48-72 hours";
    var slaShort = "48-72 hrs";

    if (/(streetlight|street light|lamp|pole|dark|flicker|power|electric|wire|transformer|outage|credit|bank|loan|mortgage|debt)/i.test(combined)) {
      category = "Streetlights & Power";
      department = "Municipal Electrical & Streetlight Wing";
      sla = "Target SLA: Within 24-48 hours";
      slaShort = "24-48 hrs";
    } else if (/(water|pipe|pipeline|leak|leaking|supply|tap|borewell|drinking water|pressure|flood)/i.test(combined) && !/(pothole|road|highway|asphalt|pavement)/i.test(combined)) {
      category = "Water Supply";
      department = "Municipal Water Works & Supply Wing";
      sla = "Target SLA: Within 12-24 hours";
      slaShort = "12-24 hrs";
    } else if (/(pothole|road|street|asphalt|pavement|manhole|waterlogging|drain|drainage)/i.test(combined)) {
      category = "Roads & Drainage";
      department = "Municipal Engineering & Roads Wing";
      sla = "Target SLA: Within 48-72 hours";
      slaShort = "48-72 hrs";
    } else if (/(garbage|trash|waste|dump|bin|sanitation|sweeping|sewage|odor|smell|mosquito|collection)/i.test(combined)) {
      category = "Sanitation & Waste";
      department = "Solid Waste & Sanitation Wing";
      sla = "Target SLA: Within 24 hours";
      slaShort = "Within 24 hrs";
    }

    var urgency = "Medium";
    if (urgencyOverride && urgencyOverride !== "auto") {
      urgency = urgencyOverride;
    } else if (/(urgent|emergency|danger|dangerous|hazard|accident|skid|burst|flood|spark|wire exposed|no water|unhealthy|overflow|immediately|critical|fraud|unauthorized)/i.test(combined)) {
      urgency = "High";
    } else if (/(minor|sometimes|occasionally|request|suggestion|repaint|faded|low)/i.test(combined)) {
      urgency = "Low";
    }

    return {
      category: category,
      urgency: urgency,
      department: department,
      sla: sla,
      slaShort: slaShort
    };
  }

  function buildSummary(item) {
    return [
      "CITIZEN GRIEVANCE SUMMARY",
      "-------------------------",
      "Ticket ID: " + (item.id || "PULSE-2026-01"),
      "Track: Citizens (Bolo & Build 2026 - Team InfinitIQ)",
      "Status: " + (item.status || "Draft Ready"),
      "Category: " + item.category,
      "Urgency: " + item.urgency,
      "Department: " + item.department,
      "Location: " + (item.location || "Not specified"),
      "Timestamp: " + (item.timestamp || new Date().toLocaleString()),
      "",
      "Grievance Details:",
      (item.text || "").trim() || "[No grievance entered yet]"
    ].join("\n");
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function copyClipboard(text, done) {
    if (!text) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(done, function () {
        fallbackCopy(text, done);
      });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch (e) {}
    document.body.removeChild(ta);
    if (done) done();
  }

  var records = readLocalStore();
  var activeCategory = "All";
  var draftStatus = "Draft Ready";
  var autoRead = true;
  var activeTicketId = records.length > 0 ? records[0].id : "PULSE-2026-01";

  var navList = document.getElementById("navList");
  var menuBtn = document.getElementById("menuBtn");
  var tabViews = document.querySelectorAll(".tab-view");

  function openTab(tabName) {
    if (!tabName) return;
    var target = document.getElementById("tab-" + tabName);
    if (!target) return;

    for (var i = 0; i < tabViews.length; i += 1) {
      tabViews[i].classList.toggle("active", tabViews[i].id === "tab-" + tabName);
    }

    var navBtns = document.querySelectorAll(".nav-list [data-tab]");
    for (var j = 0; j < navBtns.length; j += 1) {
      navBtns[j].classList.toggle("active", navBtns[j].getAttribute("data-tab") === tabName);
    }

    if (navList) navList.classList.remove("open");
    if (menuBtn) menuBtn.setAttribute("aria-expanded", "false");
    window.scrollTo(0, 0);
  }

  if (menuBtn && navList) {
    menuBtn.addEventListener("click", function () {
      var isOpen = navList.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });
  }

  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-tab]");
    if (btn) {
      var tab = btn.getAttribute("data-tab");
      if (tab) openTab(tab);
    }
  });

  var themeBtn = document.getElementById("themeBtn");
  function setTheme(mode) {
    document.documentElement.setAttribute("data-theme", mode);
    if (themeBtn) themeBtn.textContent = mode === "dark" ? "Light" : "Dark";
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch (e) {}
  }

  try {
    var savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme);
  } catch (e) {}

  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme") || "light";
      setTheme(cur === "dark" ? "light" : "dark");
    });
  }

  var activeIdBadge = document.getElementById("activeIdBadge");
  var activeIdMeta = document.getElementById("activeIdMeta");
  var outTicketIdEl = document.getElementById("outTicketId");
  var homeTrackInputEl = document.getElementById("homeTrackInput");
  var trackSearchInputEl = document.getElementById("trackSearchInput");

  function getRecordById(id) {
    if (!id) return null;
    for (var i = 0; i < records.length; i += 1) {
      if (records[i].id.toLowerCase() === id.toLowerCase()) return records[i];
    }
    return null;
  }

  function setActiveTicket(id, syncInputs) {
    var rec = getRecordById(id) || (records.length > 0 ? records[0] : null);
    activeTicketId = rec ? rec.id : (id || "PULSE-2026-01");
    if (activeIdBadge) activeIdBadge.textContent = activeTicketId;
    if (outTicketIdEl) outTicketIdEl.textContent = activeTicketId;
    if (activeIdMeta) {
      activeIdMeta.textContent = rec
        ? (rec.category + " · " + rec.urgency + " · " + rec.status)
        : "Ready to track or file";
    }
    if (syncInputs) {
      if (homeTrackInputEl) homeTrackInputEl.value = activeTicketId;
      if (trackSearchInputEl) trackSearchInputEl.value = activeTicketId;
    }

    var idChips = document.querySelectorAll("[data-lookup-id]");
    for (var k = 0; k < idChips.length; k += 1) {
      idChips[k].classList.toggle("active", idChips[k].getAttribute("data-lookup-id") === activeTicketId);
    }
  }

  document.getElementById("copyActiveIdBtn").addEventListener("click", function () {
    var btn = this;
    copyClipboard(activeTicketId, function () {
      var prev = btn.textContent;
      btn.textContent = "Copied!";
      window.setTimeout(function () {
        btn.textContent = prev;
      }, 1500);
    });
  });

  document.getElementById("trackActiveIdBtn").addEventListener("click", function () {
    if (trackSearchInputEl) trackSearchInputEl.value = activeTicketId;
    openTab("track");
    renderAll();
    showTicketMatch(activeTicketId);
  });

  document.getElementById("cycleTicketBtn").addEventListener("click", function () {
    if (records.length === 0) return;
    var curIdx = 0;
    for (var i = 0; i < records.length; i += 1) {
      if (records[i].id === activeTicketId) {
        curIdx = i;
        break;
      }
    }
    var nextItem = records[(curIdx + 1) % records.length];
    setActiveTicket(nextItem.id, true);
    showTicketMatch(nextItem.id);
  });

  var loadCfpbBtn = document.getElementById("loadCfpbBtn");
  var homeLoadCfpbBtn = document.getElementById("homeLoadCfpbBtn");
  var trackLoadCfpbBtn = document.getElementById("trackLoadCfpbBtn");
  if (loadCfpbBtn) loadCfpbBtn.addEventListener("click", importCfpbIntoRecords);
  if (homeLoadCfpbBtn) homeLoadCfpbBtn.addEventListener("click", importCfpbIntoRecords);
  if (trackLoadCfpbBtn) trackLoadCfpbBtn.addEventListener("click", importCfpbIntoRecords);

  var grievanceForm = document.getElementById("grievanceForm");
  var citizenNameEl = document.getElementById("citizenName");
  var locationFieldEl = document.getElementById("locationField");
  var urgencySelectEl = document.getElementById("urgencySelect");
  var grievanceTextEl = document.getElementById("grievanceText");
  var charCountEl = document.getElementById("charCount");
  var errorAlertEl = document.getElementById("errorAlert");
  var successAlertEl = document.getElementById("successAlert");

  var outCategoryEl = document.getElementById("outCategory");
  var outUrgencyEl = document.getElementById("outUrgency");
  var outDepartmentEl = document.getElementById("outDepartment");
  var outSlaEl = document.getElementById("outSla");
  var outSlaShortEl = document.getElementById("outSlaShort");
  var draftStatusBadge = document.getElementById("draftStatusBadge");
  var summaryOutputEl = document.getElementById("summaryOutput");
  var flipStatusBtn = document.getElementById("flipStatusBtn");
  var copySummaryBtn = document.getElementById("copySummaryBtn");
  var copyNoticeEl = document.getElementById("copyNotice");

  function flashNotice(el, msg) {
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    window.clearTimeout(el._t);
    el._t = window.setTimeout(function () {
      el.classList.add("hidden");
    }, 2400);
  }

  function updatePreview() {
    var txt = grievanceTextEl.value;
    var loc = locationFieldEl.value.trim();
    var urg = urgencySelectEl.value;

    charCountEl.textContent = txt.length + " character" + (txt.length === 1 ? "" : "s");
    var info = classifyIssue(txt, loc, urg);

    if (outTicketIdEl) outTicketIdEl.textContent = activeTicketId;
    outCategoryEl.textContent = info.category;
    outDepartmentEl.textContent = info.department;
    outSlaEl.textContent = info.sla;
    if (outSlaShortEl) outSlaShortEl.textContent = info.slaShort;

    outUrgencyEl.textContent = info.urgency;
    outUrgencyEl.className = "badge " + (info.urgency === "High" ? "badge-high" : info.urgency === "Low" ? "badge-low" : "badge-med");

    draftStatusBadge.textContent = draftStatus;
    draftStatusBadge.className = "badge " + (draftStatus === "Routed" ? "badge-routed" : "badge-draft");
    flipStatusBtn.textContent = draftStatus === "Routed" ? "Mark Draft" : "Mark Routed";

    summaryOutputEl.value = buildSummary({
      id: activeTicketId,
      text: txt,
      location: loc,
      category: info.category,
      urgency: info.urgency,
      department: info.department,
      status: draftStatus
    });
  }

  function createRecord(rawText, rawLoc, rawName, rawUrg) {
    var cleanText = (rawText || "").trim();
    if (!cleanText) {
      errorAlertEl.textContent = "Please speak or enter a grievance description before saving.";
      errorAlertEl.classList.remove("hidden");
      grievanceTextEl.focus();
      return null;
    }
    errorAlertEl.classList.add("hidden");

    var cleanLoc = (rawLoc || "").trim() || "Not specified";
    var info = classifyIssue(cleanText, cleanLoc, rawUrg || "auto");
    var seq = records.length + 1;
    var item = {
      id: "PULSE-2026-" + String(seq).padStart(2, "0") + "-" + Math.floor(10 + Math.random() * 89),
      reporterName: (rawName || "").trim() || "Citizen",
      location: cleanLoc,
      text: cleanText,
      category: info.category,
      urgency: info.urgency,
      department: info.department,
      sla: info.sla,
      slaShort: info.slaShort,
      status: draftStatus,
      timestamp: new Date().toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      })
    };

    records.unshift(item);
    writeLocalStore(records);
    setActiveTicket(item.id, true);
    renderAll();
    summaryOutputEl.value = buildSummary(item);
    successAlertEl.textContent = "Saved ticket " + item.id + " under " + item.category + " (" + item.urgency + " urgency).";
    successAlertEl.classList.remove("hidden");

    if (backendConnected) {
      fetch("/api/grievances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item)
      }).catch(function () {});
    }

    return item;
  }

  var geoLookupBtn = document.getElementById("geoLookupBtn");
  var geoResultText = document.getElementById("geoResultText");
  if (geoLookupBtn && geoResultText) {
    geoLookupBtn.addEventListener("click", function () {
      var q = locationFieldEl.value.trim() || "Kurnool";
      geoResultText.textContent = "Checking OpenStreetMap Nominatim...";
      fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(q))
        .then(function (r) { return r.json(); })
        .then(function (arr) {
          if (Array.isArray(arr) && arr.length > 0) {
            var hit = arr[0];
            geoResultText.textContent = "Verified: " + hit.display_name.slice(0, 75) + " (" + Number(hit.lat).toFixed(4) + ", " + Number(hit.lon).toFixed(4) + ")";
          } else {
            geoResultText.textContent = "No exact OSM pin found—keeping your entered ward/landmark text.";
          }
        })
        .catch(function () {
          geoResultText.textContent = "Offline mode—keeping your entered ward/landmark text.";
        });
    });
  }

  function renderVisualBars() {
    var catBarsEl = document.getElementById("categoryBars");
    var urgBarsEl = document.getElementById("urgencyBars");
    var total = records.length;

    if (catBarsEl) {
      catBarsEl.innerHTML = CATEGORIES.map(function (cat) {
        var count = records.filter(function (r) { return r.category === cat; }).length;
        var pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return (
          '<div>' +
            '<div class="bar-row-head"><span>' + esc(cat) + '</span><span>' + count + ' (' + pct + '%)</span></div>' +
            '<div class="bar-track"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
          '</div>'
        );
      }).join("");
    }

    if (urgBarsEl) {
      var levels = [
        { label: "High", cls: "bar-fill-high" },
        { label: "Medium", cls: "bar-fill-med" },
        { label: "Low", cls: "bar-fill-low" }
      ];
      urgBarsEl.innerHTML = levels.map(function (lv) {
        var cnt = records.filter(function (r) { return r.urgency === lv.label; }).length;
        var p = total > 0 ? Math.round((cnt / total) * 100) : 0;
        return (
          '<div>' +
            '<div class="bar-row-head"><span>' + esc(lv.label) + ' Urgency</span><span>' + cnt + ' (' + p + '%)</span></div>' +
            '<div class="bar-track"><div class="bar-fill ' + lv.cls + '" style="width:' + p + '%"></div></div>' +
          '</div>'
        );
      }).join("");
    }
  }

  function renderQuickIdChips() {
    var homeChipsEl = document.getElementById("homeQuickIdChips");
    var trackChipsEl = document.getElementById("trackQuickIdChips");
    var html = records.length === 0
      ? '<span class="muted small">No tickets yet. Click "Seed Sample Cases" or "Load CFPB 2024 Data".</span>'
      : records.slice(0, 6).map(function (r) {
          var isCur = r.id === activeTicketId;
          return '<button type="button" class="id-chip ' + (isCur ? "active" : "") + '" data-lookup-id="' + esc(r.id) + '">' + esc(r.id) + '</button>';
        }).join("");

    if (homeChipsEl) homeChipsEl.innerHTML = html;
    if (trackChipsEl) trackChipsEl.innerHTML = html;
  }

  function renderAll() {
    document.getElementById("statTotal").textContent = String(records.length);
    document.getElementById("statHigh").textContent = String(records.filter(function (r) { return r.urgency === "High"; }).length);
    document.getElementById("statRouted").textContent = String(records.filter(function (r) { return r.status === "Routed"; }).length);
    document.getElementById("statDraft").textContent = String(records.filter(function (r) { return r.status !== "Routed"; }).length);

    renderVisualBars();
    renderQuickIdChips();
    setActiveTicket(activeTicketId, false);

    var searchQ = (trackSearchInputEl ? trackSearchInputEl.value : "").trim().toLowerCase();
    var filtered = records.filter(function (item) {
      var catOk = activeCategory === "All" || item.category === activeCategory;
      var qOk = !searchQ ||
        item.id.toLowerCase().indexOf(searchQ) !== -1 ||
        item.text.toLowerCase().indexOf(searchQ) !== -1 ||
        item.category.toLowerCase().indexOf(searchQ) !== -1 ||
        item.department.toLowerCase().indexOf(searchQ) !== -1;
      return catOk && qOk;
    });

    var feedEl = document.getElementById("savedFeed");
    if (filtered.length === 0) {
      feedEl.innerHTML = '<div class="feed-item muted">No grievances match this filter. Submit one or click "Seed Sample Cases".</div>';
    } else {
      feedEl.innerHTML = filtered.map(function (item) {
        var uCls = item.urgency === "High" ? "badge-high" : item.urgency === "Low" ? "badge-low" : "badge-med";
        var sCls = item.status === "Routed" ? "badge-routed" : "badge-draft";
        return (
          '<article class="feed-item">' +
            '<div class="feed-top">' +
              '<div class="feed-tags">' +
                '<span class="badge badge-id">' + esc(item.id) + '</span>' +
                '<span class="badge badge-routed">' + esc(item.category) + '</span>' +
                '<span class="badge ' + uCls + '">' + esc(item.urgency) + '</span>' +
                '<span class="badge ' + sCls + '">' + esc(item.status) + '</span>' +
              '</div>' +
              '<span class="muted small">' + esc(item.timestamp) + '</span>' +
            '</div>' +
            '<p style="margin:6px 0">' + esc(item.text) + '</p>' +
            '<div class="feed-foot">' +
              '<span><strong>Wing:</strong> ' + esc(item.department) + ' · <strong>Location:</strong> ' + esc(item.location) + '</span>' +
              '<div class="btn-group">' +
                '<button type="button" class="btn btn-xs btn-outline" data-act="select" data-id="' + esc(item.id) + '">Set Active ID</button>' +
                '<button type="button" class="btn btn-xs btn-outline" data-act="load" data-id="' + esc(item.id) + '">Load</button>' +
                '<button type="button" class="btn btn-xs btn-outline" data-act="flip" data-id="' + esc(item.id) + '">' + (item.status === "Routed" ? "Draft" : "Route") + '</button>' +
                '<button type="button" class="btn btn-xs btn-primary" data-act="copy" data-id="' + esc(item.id) + '">Copy</button>' +
                '<button type="button" class="btn btn-xs btn-danger" data-act="remove" data-id="' + esc(item.id) + '">Delete</button>' +
              '</div>' +
            '</div>' +
          '</article>'
        );
      }).join("");
    }

    var tbody = document.getElementById("queueTableBody");
    if (records.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="muted">No grievances in dispatch queue.</td></tr>';
    } else {
      tbody.innerHTML = records.map(function (item) {
        var uCls = item.urgency === "High" ? "badge-high" : item.urgency === "Low" ? "badge-low" : "badge-med";
        var sCls = item.status === "Routed" ? "badge-routed" : "badge-draft";
        return (
          '<tr>' +
            '<td><strong>' + esc(item.id) + '</strong></td>' +
            '<td>' + esc(item.category) + '</td>' +
            '<td><span class="badge ' + uCls + '">' + esc(item.urgency) + '</span></td>' +
            '<td>' + esc(item.department) + '</td>' +
            '<td><span class="badge ' + sCls + '">' + esc(item.status) + '</span></td>' +
            '<td>' +
              '<div class="btn-group">' +
                '<button type="button" class="btn btn-xs btn-outline" data-act="flip" data-id="' + esc(item.id) + '">' + (item.status === "Routed" ? "Draft" : "Route") + '</button>' +
                '<button type="button" class="btn btn-xs btn-primary" data-act="copy" data-id="' + esc(item.id) + '">Copy</button>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join("");
    }
  }

  grievanceForm.addEventListener("submit", function (e) {
    e.preventDefault();
    successAlertEl.classList.add("hidden");
    createRecord(grievanceTextEl.value, locationFieldEl.value, citizenNameEl.value, urgencySelectEl.value);
  });

  document.getElementById("previewBtn").addEventListener("click", function () {
    if (!grievanceTextEl.value.trim()) {
      errorAlertEl.textContent = "Enter or speak a grievance first to preview routing.";
      errorAlertEl.classList.remove("hidden");
      grievanceTextEl.focus();
      return;
    }
    errorAlertEl.classList.add("hidden");
    updatePreview();
  });

  document.getElementById("clearFormBtn").addEventListener("click", function () {
    citizenNameEl.value = "";
    locationFieldEl.value = "";
    urgencySelectEl.value = "auto";
    grievanceTextEl.value = "";
    draftStatus = "Draft Ready";
    errorAlertEl.classList.add("hidden");
    successAlertEl.classList.add("hidden");
    if (geoResultText) geoResultText.textContent = "";
    updatePreview();
  });

  flipStatusBtn.addEventListener("click", function () {
    draftStatus = draftStatus === "Routed" ? "Draft Ready" : "Routed";
    updatePreview();
  });

  copySummaryBtn.addEventListener("click", function () {
    copyClipboard(summaryOutputEl.value, function () {
      flashNotice(copyNoticeEl, "Complaint summary copied to clipboard!");
    });
  });

  grievanceTextEl.addEventListener("input", function () {
    errorAlertEl.classList.add("hidden");
    updatePreview();
  });

  grievanceTextEl.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      grievanceForm.requestSubmit();
    }
  });

  locationFieldEl.addEventListener("input", updatePreview);
  urgencySelectEl.addEventListener("change", updatePreview);

  var presetBtns = document.querySelectorAll(".preset-btn");
  for (var i = 0; i < presetBtns.length; i += 1) {
    presetBtns[i].addEventListener("click", function () {
      var key = this.getAttribute("data-preset");
      var s = SAMPLES[key];
      if (!s) return;
      locationFieldEl.value = s.location;
      urgencySelectEl.value = s.urgency;
      grievanceTextEl.value = s.text;
      draftStatus = "Draft Ready";
      errorAlertEl.classList.add("hidden");
      updatePreview();
    });
  }

  var categoryPills = document.getElementById("categoryPills");
  categoryPills.addEventListener("click", function (e) {
    var pill = e.target.closest(".pill");
    if (!pill) return;
    activeCategory = pill.getAttribute("data-cat") || "All";
    var all = categoryPills.querySelectorAll(".pill");
    for (var j = 0; j < all.length; j += 1) {
      all[j].classList.toggle("active", all[j] === pill);
    }
    renderAll();
  });

  document.addEventListener("click", function (e) {
    var chipLookup = e.target.closest("[data-lookup-id]");
    if (chipLookup) {
      var targetId = chipLookup.getAttribute("data-lookup-id");
      setActiveTicket(targetId, true);
      openTab("track");
      renderAll();
      showTicketMatch(targetId);
      return;
    }

    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var act = btn.getAttribute("data-act");
    var id = btn.getAttribute("data-id");
    var idx = -1;
    for (var i = 0; i < records.length; i += 1) {
      if (records[i].id === id) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return;
    var item = records[idx];

    if (act === "select") {
      setActiveTicket(item.id, true);
      showTicketMatch(item.id);
    } else if (act === "load") {
      setActiveTicket(item.id, false);
      citizenNameEl.value = item.reporterName || "";
      locationFieldEl.value = item.location === "Not specified" ? "" : item.location;
      grievanceTextEl.value = item.text;
      draftStatus = item.status;
      updatePreview();
      openTab("submit");
    } else if (act === "flip") {
      item.status = item.status === "Routed" ? "Draft Ready" : "Routed";
      writeLocalStore(records);
      renderAll();
      if (activeTicketId === item.id) setActiveTicket(item.id, false);
      if (backendConnected) {
        fetch("/api/grievances/" + encodeURIComponent(item.id), { method: "PATCH" }).catch(function () {});
      }
    } else if (act === "copy") {
      copyClipboard(buildSummary(item), function () {
        flashNotice(document.getElementById("queueNotice"), "Copied summary for " + item.id + "!");
        flashNotice(copyNoticeEl, "Copied summary for " + item.id + "!");
      });
    } else if (act === "remove") {
      records.splice(idx, 1);
      writeLocalStore(records);
      if (activeTicketId === id) {
        activeTicketId = records.length > 0 ? records[0].id : "PULSE-2026-01";
      }
      renderAll();
      if (backendConnected) {
        fetch("/api/grievances/" + encodeURIComponent(id), { method: "DELETE" }).catch(function () {});
      }
    }
  });

  document.getElementById("seedBtn").addEventListener("click", function () {
    records = seedRecords().concat(records);
    writeLocalStore(records);
    renderAll();
    if (backendConnected) {
      fetch("/api/grievances/seed", { method: "POST" }).then(syncFromBackend).catch(function () {});
    }
  });

  document.getElementById("clearAllBtn").addEventListener("click", function () {
    records = [];
    writeLocalStore(records);
    renderAll();
    showTicketMatch("");
    if (backendConnected) {
      fetch("/api/grievances", { method: "DELETE" }).catch(function () {});
    }
  });

  function showTicketMatch(raw) {
    var clean = (raw || "").trim();
    var box = document.getElementById("ticketMatchBox");
    if (!clean) {
      if (records.length > 0) {
        var first = records[0];
        box.innerHTML =
          '<div class="info-box mb-0">' +
            '<strong>Active Ticket ID: ' + esc(first.id) + '</strong> · ' + esc(first.category) + ' · <strong>' + esc(first.urgency) + '</strong> · Status: <strong>' + esc(first.status) + '</strong><br />' +
            '<strong>Department:</strong> ' + esc(first.department) + ' (' + esc(first.sla) + ')<br />' +
            '<strong>Location:</strong> ' + esc(first.location) + '<br />' +
            '<span>' + esc(first.text) + '</span>' +
          '</div>';
      } else {
        box.innerHTML = '<div class="info-box mb-0">No tickets saved yet. Submit a grievance or click Seed Sample Cases.</div>';
      }
      return;
    }

    var found = null;
    for (var i = 0; i < records.length; i += 1) {
      if (records[i].id.toLowerCase() === clean.toLowerCase() || records[i].id.toLowerCase().indexOf(clean.toLowerCase()) !== -1) {
        found = records[i];
        break;
      }
    }
    if (!found) {
      box.innerHTML = '<div class="notice notice-err mb-0">No ticket matched "' + esc(clean) + '". Click an active ID chip above or check the list below.</div>';
    } else {
      setActiveTicket(found.id, false);
      box.innerHTML =
        '<div class="info-box mb-0">' +
          '<strong>Ticket ID: ' + esc(found.id) + '</strong> · ' + esc(found.category) + ' · <strong>' + esc(found.urgency) + '</strong> · Status: <strong>' + esc(found.status) + '</strong><br />' +
          '<strong>Department:</strong> ' + esc(found.department) + ' (' + esc(found.sla) + ')<br />' +
          '<strong>Location:</strong> ' + esc(found.location) + '<br />' +
          '<span>' + esc(found.text) + '</span>' +
        '</div>';
    }
  }

  document.getElementById("homeTrackForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var q = homeTrackInputEl.value.trim();
    if (trackSearchInputEl) trackSearchInputEl.value = q;
    openTab("track");
    renderAll();
    showTicketMatch(q);
  });

  document.getElementById("trackSearchForm").addEventListener("submit", function (e) {
    e.preventDefault();
    renderAll();
    showTicketMatch(trackSearchInputEl ? trackSearchInputEl.value : "");
  });

  document.getElementById("resetSearchBtn").addEventListener("click", function () {
    if (trackSearchInputEl) trackSearchInputEl.value = "";
    renderAll();
    showTicketMatch("");
  });

  document.getElementById("copyAllBtn").addEventListener("click", function () {
    if (records.length === 0) return;
    var all = records.map(buildSummary).join("\n\n====================\n\n");
    copyClipboard(all, function () {
      flashNotice(document.getElementById("queueNotice"), "Copied all " + records.length + " summaries!");
    });
  });

  var copySqlBtn = document.getElementById("copySqlBtn");
  if (copySqlBtn) {
    copySqlBtn.addEventListener("click", function () {
      var sqlEl = document.getElementById("sqlSchemaView");
      copyClipboard(sqlEl ? sqlEl.value : "", function () {
        flashNotice(document.getElementById("sqlCopyNotice"), "SQL schema copied to clipboard!");
      });
    });
  }

  var copyOpenSourcesBtn = document.getElementById("copyOpenSourcesBtn");
  if (copyOpenSourcesBtn) {
    copyOpenSourcesBtn.addEventListener("click", function () {
      copyClipboard(OPEN_RESOURCES_TEXT, function () {
        flashNotice(document.getElementById("openSourcesNotice"), "Open civic resource links copied!");
      });
    });
  }

  function speakOut(text, lang) {
    if (!autoRead) return;
    if (!("speechSynthesis" in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = lang || "en-IN";
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  document.getElementById("readGuideBtn").addEventListener("click", function () {
    var prev = autoRead;
    autoRead = true;
    speakOut("Enter or dictate your citizen grievance, verify location on OpenStreetMap, inspect automatic routing, and click save.", "en-IN");
    autoRead = prev;
  });

  function answerVoiceQuery(query, lang) {
    var q = (query || "").toLowerCase();
    var isTe = (lang && lang.indexOf("te") === 0) || /[\u0C00-\u0C7F]/.test(query);
    var isHi = (lang && lang.indexOf("hi") === 0) || /[\u0900-\u097F]/.test(query);

    if (/(water|pipe|leak|tap|pressure|నీళ్లు|నీరు|పైపు|पानी|पाइप)/i.test(q)) {
      if (isTe) return "నీటి సరఫరా మరియు పైపు లీకేజీ ఫిర్యాదులు Municipal Water Works & Supply Wing కు వెళ్తాయి. Target SLA 12 నుండి 24 గంటలు.";
      if (isHi) return "पानी की आपूर्ति और पाइप लीकेज की शिकायतें Municipal Water Works & Supply Wing को जाती हैं। लक्ष्य SLA 12 से 24 घंटे है।";
      return "Water supply and pipeline leak grievances route to the Municipal Water Works & Supply Wing with a target SLA of 12 to 24 hours.";
    }
    if (/(streetlight|street light|lamp|pole|dark|power|electric|wire|కరెంట్|విద్యుత్|దీప|बिजली|लाइट)/i.test(q)) {
      if (isTe) return "వీధి దీపాలు మరియు విద్యుత్ సమస్యలు Municipal Electrical & Streetlight Wing కు వెళ్తాయి. Target SLA 24 నుండి 48 గంటలు.";
      if (isHi) return "स्ट्रीटलाइट और बिजली की समस्याएं Municipal Electrical & Streetlight Wing को जाती हैं। लक्ष्य SLA 24 से 48 घंटे है।";
      return "Streetlight outages and electrical issues route to the Municipal Electrical & Streetlight Wing with a target SLA of 24 to 48 hours.";
    }
    if (/(road|pothole|drain|waterlogging|రోడ్డు|గుంత|सड़क|गड्ढा)/i.test(q)) {
      if (isTe) return "రోడ్డు గుంతలు మరియు డ్రైనేజీ సమస్యలు Municipal Engineering & Roads Wing కు వెళ్తాయి.";
      if (isHi) return "सड़क के गड्ढे और जलभराव की शिकायतें Municipal Engineering & Roads Wing को जाती हैं।";
      return "Potholes and drainage issues route to the Municipal Engineering & Roads Wing with a target SLA of 48 to 72 hours.";
    }
    if (/(garbage|waste|trash|sanitation|bin|చెత్త|పారిశుద్ధ్యం|कचरा|सफाई)/i.test(q)) {
      if (isTe) return "చెత్త తొలగింపు మరియు పారిశుద్ధ్య సమస్యలు Solid Waste & Sanitation Wing కు వెళ్తాయి. Target SLA 24 గంటలలోపు.";
      if (isHi) return "कचरा संग्रहण और स्वच्छता की शिकायतें Solid Waste & Sanitation Wing को जाती हैं।";
      return "Garbage pickup and sanitation issues route to the Solid Waste & Sanitation Wing within 24 hours.";
    }
    if (/(track|ticket|pulse-2026|cfpb|id|ట్రాక్|టికెట్|ट्रैक|टिकट)/i.test(q)) {
      if (isTe) return "ప్రస్తుత యాక్టివ్ టికెట్ " + activeTicketId + ". Track & Filter ట్యాబ్ లో ఈ ID తో స్థితిని చూడవచ్చు.";
      if (isHi) return "वर्तमान सक्रिय टिकट " + activeTicketId + " है। Track & Filter टैब में इसकी स्थिति देखें।";
      return "The active ticket ID is " + activeTicketId + ". Open the Track & Filter tab to inspect its department routing and status.";
    }

    var classified = classifyIssue(query, "", "auto");
    if (isTe) {
      return "మీ సందేహం ఆధారంగా ఇది " + classified.category + " గా గుర్తించబడింది మరియు " + classified.department + " కు పంపవచ్చు. ఫిర్యాదుగా దాఖలు చేయాలంటే Submit as Grievance నొక్కండి.";
    }
    if (isHi) {
      return "आपके प्रश्न के आधार पर यह " + classified.category + " श्रेणी में आता है और " + classified.department + " को भेजा जा सकता है। इसे शिकायत के रूप में दर्ज करने के लिए Submit as Grievance दबाएं।";
    }
    return "Based on what you said, this fits " + classified.category + " (" + classified.urgency + " urgency) and routes to " + classified.department + ". Click Submit as Grievance to file it immediately.";
  }

  var voiceChatLog = document.getElementById("voiceChatLog");
  var voiceHubInput = document.getElementById("voiceHubInput");
  var voiceLangSelect = document.getElementById("voiceLangSelect");
  var readToggleBtn = document.getElementById("readToggleBtn");
  var voiceStatusLine = document.getElementById("voiceStatusLine");

  readToggleBtn.addEventListener("click", function () {
    autoRead = !autoRead;
    readToggleBtn.textContent = autoRead ? "Auto-Read: On" : "Auto-Read: Off";
    if (!autoRead && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  });

  document.getElementById("focusVoiceBtn").addEventListener("click", function () {
    openTab("home");
    voiceHubInput.scrollIntoView({ behavior: "smooth", block: "center" });
    voiceHubInput.focus();
  });

  function askVoiceHub(question) {
    var clean = (question || "").trim();
    if (!clean) return;
    var lang = voiceLangSelect.value;
    var reply = answerVoiceQuery(clean, lang);

    voiceChatLog.innerHTML += '<div class="bubble bubble-user"><strong>You:</strong> ' + esc(clean) + '</div>';
    voiceChatLog.innerHTML += '<div class="bubble bubble-ai"><strong>AI Voice:</strong> ' + esc(reply) + '</div>';
    voiceChatLog.scrollTop = voiceChatLog.scrollHeight;
    voiceStatusLine.textContent = autoRead ? "AI Voice reading reply aloud..." : "Reply posted (Auto-Read is off).";
    speakOut(reply, lang);
  }

  document.getElementById("voiceHubForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var q = voiceHubInput.value;
    voiceHubInput.value = "";
    askVoiceHub(q);
  });

  document.getElementById("voiceFileBtn").addEventListener("click", function () {
    var clean = voiceHubInput.value.trim();
    if (!clean) {
      voiceStatusLine.textContent = "Speak or type your civic problem first, then click Submit as Grievance.";
      voiceHubInput.focus();
      return;
    }
    grievanceTextEl.value = clean;
    updatePreview();
    var created = createRecord(clean, locationFieldEl.value, citizenNameEl.value, urgencySelectEl.value);
    if (created) {
      var confirmMsg = "Ticket " + created.id + " submitted to " + created.department + ".";
      voiceChatLog.innerHTML += '<div class="bubble bubble-ai"><strong>AI Voice:</strong> ' + esc(confirmMsg) + '</div>';
      voiceChatLog.scrollTop = voiceChatLog.scrollHeight;
      voiceStatusLine.textContent = "Filed ticket " + created.id + " under " + created.category + ".";
      voiceHubInput.value = "";
      speakOut(confirmMsg, voiceLangSelect.value);
    }
  });

  var chips = document.querySelectorAll(".chip");
  for (var c = 0; c < chips.length; c += 1) {
    chips[c].addEventListener("click", function () {
      askVoiceHub(this.getAttribute("data-q"));
    });
  }

  var SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  function wireSpeechButton(btnEl, inputEl, idleLabel, onFinal) {
    if (!btnEl) return;
    if (!SpeechRec) {
      btnEl.addEventListener("click", function () {
        voiceStatusLine.textContent = "Browser speech recognition is unavailable here—use your voice typing tool or type directly.";
      });
      return;
    }

    var rec = null;
    var active = false;

    btnEl.addEventListener("click", function () {
      if (!active) {
        rec = new SpeechRec();
        rec.lang = voiceLangSelect.value || "en-IN";
        rec.interimResults = true;
        rec.continuous = false;

        rec.onstart = function () {
          active = true;
          btnEl.textContent = "Stop";
          voiceStatusLine.textContent = "Listening to your voice...";
        };

        rec.onresult = function (ev) {
          var heard = "";
          for (var i = 0; i < ev.results.length; i += 1) {
            heard += ev.results[i][0].transcript;
          }
          inputEl.value = heard.trim();
          inputEl.dispatchEvent(new Event("input"));
          if (ev.results[ev.results.length - 1].isFinal && onFinal) {
            onFinal(heard.trim());
          }
        };

        rec.onerror = function () {
          active = false;
          btnEl.textContent = idleLabel;
          voiceStatusLine.textContent = "Mic stopped or blocked—you can type or use your voice typing tool.";
        };

        rec.onend = function () {
          active = false;
          btnEl.textContent = idleLabel;
          voiceStatusLine.textContent = "Voice capture complete.";
        };

        try {
          rec.start();
        } catch (e) {
          active = false;
        }
      } else if (rec) {
        rec.stop();
      }
    });
  }

  wireSpeechButton(document.getElementById("voiceListenBtn"), voiceHubInput, "Listen", function (spoken) {
    if (spoken) askVoiceHub(spoken);
  });

  wireSpeechButton(document.getElementById("formDictateBtn"), grievanceTextEl, "Start Voice Dictation", function () {
    updatePreview();
  });

  loadCfpbJson();
  setActiveTicket(activeTicketId, true);
  updatePreview();
  renderAll();
  showTicketMatch(activeTicketId);
  syncFromBackend();
  fetchLiveOpenWeather();
})();
