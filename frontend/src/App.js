import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  Eye,
  Grid2x2,
  Heart,
  LayoutDashboard,
  Thermometer,
  Wifi,
  Wind,
} from "lucide-react";
import { jsPDF } from "jspdf";
import PatientVideoStream from "./PatientVideoStream";


/* ---------------------------
   CONFIG
--------------------------- */

const currentUser = "Dr. S. Miller";

const thresholds = {
  hr: { high: 110, warning: 100 },
  spo2: { low: 92, warning: 94 },
  temp: { high: 37.8 },
};

const VITALS_INTERVAL_MS = 3500; // slow updates
const MAX_POINTS = 60; // trend buffer size

function makeId() {
  return `id_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}
function clsx(...p) {
  return p.filter(Boolean).join(" ");
}
function fmtAgo(msAgo) {
  if (msAgo < 1500) return "just now";
  const s = Math.round(msAgo / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return `${m}m ago`;
}
function severityRank(sev) {
  if (sev === "critical") return 3;
  if (sev === "warning") return 2;
  return 1;
}

/* ---------------------------
   DATA ADAPTERS (separated)
--------------------------- */

function getCameraStreamsLocal() {
  return [
    { id: "cam-bed", label: "Main Bed", src: "/videos/cam-bed.mp4" },
    { id: "cam-face", label: "Face", src: "/videos/cam-face.mp4" },
    { id: "cam-wide", label: "Room Wide", src: "/videos/cam-wide.mp4" },
  ];
}

function TrendRowExpanded({ label, value, data, variant }) {
  return (
    <div className="grid grid-cols-12 gap-3 items-center h-full min-h-0">
      <div className="col-span-2 text-xs text-gray-600 font-medium">
        {label}
      </div>

      <div className="col-span-8 h-full min-h-0 overflow-hidden">
        <SparklineBehance data={data} variant={variant} />
      </div>

      <div className="col-span-2 text-right text-xs text-gray-700 tabular-nums">
        {value}
      </div>
    </div>
  );
}

function SparklineBehance({ data = [], variant = "hr" }) {
  // Closer to Behance: richer stroke, soft fill, minimal noise
  const palette = {
    hr: {
      stroke: "#b4233a",
      fillTop: "rgba(180,35,58,0.10)",
      fillBottom: "rgba(180,35,58,0.00)",
    },
    spo2: {
      stroke: "#1f5f9e",
      fillTop: "rgba(31,95,158,0.10)",
      fillBottom: "rgba(31,95,158,0.00)",
    },
    temp: {
      stroke: "#b4531e",
      fillTop: "rgba(180,83,30,0.10)",
      fillBottom: "rgba(180,83,30,0.00)",
    },
  };
  const c = palette[variant] || palette.hr;

  if (!data || data.length < 2) {
    return (
      <div className="h-full rounded-xl bg-white border border-gray-200 flex items-center justify-center text-[11px] text-gray-400">
        Not enough data yet
      </div>
    );
  }

  // --- Behance-like chart padding (prevents border touching) ---
  const PAD_X = 1.5; // percent units in viewBox
  const PAD_Y = 12; // percent units in viewBox

  // Robust scaling even when data range is tiny
  const rawMin = Math.min(...data);
  const rawMax = Math.max(...data);
  const rawRange = rawMax - rawMin;

  // If values are almost constant, fake a small range to avoid ugly flat-on-border rendering
  const min = rawMin - (rawRange < 0.5 ? 0.5 : 0);
  const max = rawMax + (rawRange < 0.5 ? 0.5 : 0);
  const range = max - min || 1;

  // Build normalized points inside padded plot area
  const pts = data.map((v, i) => {
    const t = i / (data.length - 1);
    const x = PAD_X + t * (100 - 2 * PAD_X);

    const yn = (v - min) / range; // 0..1
    // invert and map into padded space:
    const y = PAD_Y + (1 - yn) * (100 - 2 * PAD_Y);

    return { x, y };
  });

  // Smooth curve as cubic Bezier path (Catmull–Rom -> Bezier), with tension tuned
  const tension = 0.75; // higher = smoother/rounder (Behance feel)
  const linePath = catmullRomToBezierPathTension(pts, tension);

  // Area under the curve down to bottom padding (not full 100)
  const bottomY = 100 - PAD_Y;
  const firstX = pts[0].x;
  const lastX = pts[pts.length - 1].x;
  const areaPath = `${linePath} L ${lastX.toFixed(2)} ${bottomY.toFixed(
    2
  )} L ${firstX.toFixed(2)} ${bottomY.toFixed(2)} Z`;

  // unique gradient id per render
  const gradId = `grad-${variant}-${data.length}-${Math.round(
    pts[0].y
  )}-${Math.round(lastX)}`;

  return (
    <div className="h-full overflow-hidden rounded-xl bg-white border border-gray-200">
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="w-full h-full"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={c.fillTop} />
            <stop offset="100%" stopColor={c.fillBottom} />
          </linearGradient>
        </defs>

        {/* area fill (soft) */}
        <path d={areaPath} fill={`url(#${gradId})`} />

        {/* smooth thick line */}
        <path
          d={linePath}
          fill="none"
          stroke={c.stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

/**
 * Catmull–Rom to Bezier with adjustable tension (Behance-like smoothing).
 * tension: 0..1 (0 = straight-ish, 1 = smooth/round)
 */
function catmullRomToBezierPathTension(points, tension = 0.8) {
  if (!points || points.length < 2) return "";

  const pts = [points[0], ...points, points[points.length - 1]];
  let d = `M ${pts[1].x.toFixed(2)} ${pts[1].y.toFixed(2)}`;

  // Convert segment by segment
  for (let i = 1; i < pts.length - 2; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2];

    // Tension scales handle lengths
    const t = tension;

    const c1x = p1.x + ((p2.x - p0.x) / 6) * t;
    const c1y = p1.y + ((p2.y - p0.y) / 6) * t;

    const c2x = p2.x - ((p3.x - p1.x) / 6) * t;
    const c2y = p2.y - ((p3.y - p1.y) / 6) * t;

    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(
      2
    )} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }

  return d;
}

// --- Smoothing helper: Catmull–Rom spline converted to cubic Bezier path ---
function catmullRomToBezierPath(points) {
  if (!points || points.length < 2) return "";

  // Clone endpoints for boundaries
  const pts = [points[0], ...points, points[points.length - 1]];

  // Move to first point
  let d = `M ${pts[1].x.toFixed(2)} ${pts[1].y.toFixed(2)}`;

  for (let i = 1; i < pts.length - 2; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2];

    // Catmull-Rom to Bezier conversion
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(
      2
    )} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }

  return d;
}

function getVitalsTickSlow(prevVitals, prevStatus) {
  const now = Date.now();

  const nextStatus = {
    hr: { ...prevStatus.hr, lastUpdated: now },
    spo2: { ...prevStatus.spo2, lastUpdated: now },
    temp: { ...prevStatus.temp, lastUpdated: now },
  };

  const updateStatus = (key) => {
    const st = nextStatus[key];
    const r = Math.random();
    if (r < 0.005) st.connected = false; // rare disconnect
    if (r >= 0.005 && r < 0.02) st.unstable = true; // rare instability
    if (r > 0.97) {
      st.connected = true;
      st.unstable = false;
    }
  };

  updateStatus("hr");
  updateStatus("spo2");
  updateStatus("temp");

  const base = {
    hr: prevVitals.hr ?? 72,
    spo2: prevVitals.spo2 ?? 98,
    temp: prevVitals.temp ?? 36.8,
  };

  const drift = {
    hr: Math.max(
      50,
      Math.min(
        130,
        base.hr + (Math.random() < 0.6 ? 0 : Math.random() < 0.5 ? -1 : 1)
      )
    ),
    spo2: Math.max(
      85,
      Math.min(
        100,
        base.spo2 + (Math.random() < 0.7 ? 0 : Math.random() < 0.5 ? -1 : 1)
      )
    ),
    temp: Number(
      (
        base.temp +
        (Math.random() < 0.85 ? 0 : Math.random() < 0.5 ? -0.1 : 0.1)
      ).toFixed(1)
    ),
  };

  const nextVitals = {
    hr: nextStatus.hr.connected ? drift.hr : base.hr,
    spo2: nextStatus.spo2.connected ? drift.spo2 : base.spo2,
    temp: nextStatus.temp.connected ? drift.temp : base.temp,
  };

  return { nextVitals, nextStatus };
}

/* ---------------------------
   APP
--------------------------- */

export default function App() {
  const patient = useMemo(
    () => ({
      name: "Johnathan Doe",
      room: "304",
      tags: ["Critical", "Extra electrodes (iEEG)"],
    }),
    []
  );

  const [cameras, setCameras] = useState([]);
  const [focusedCamId, setFocusedCamId] = useState(null);

  useEffect(() => {
    async function loadStreams() {
      try {
        const res = await fetch("http://localhost:4001/api/streams");
        const data = await res.json();

        setCameras(data);
        if (data.length > 0) setFocusedCamId(data[0].id);
      } catch (e) {
        console.error("Failed to load streams", e);
      }
    }

    loadStreams();
  }, []);

  const mainCam =
    cameras.find((c) => c.id === focusedCamId) || cameras[0];

  const sideCams = cameras.filter((c) => c.id !== mainCam?.id);

  const patientHistory = useMemo(
    () => ({
      monitoringGoal:
        "Diagnostic clarification (epileptic vs non-epileptic) and event characterization",
      monitoringSetup:
        "EEG + legacy video remain on existing Micromed screens. Third screen shows 3-camera view + own sensor data.",
      electrodeType:
        "Invasive/extra electrodes (iEEG) — higher acuity monitoring",
      keyRisks: [
        "Sensors may detach during movement",
        "No automatic seizure alerting (manual vigilance)",
      ],
      notesForMonitoring: [
        "Use camera context to confirm activity when sensor signals appear abnormal.",
        "If suspicious activity, mark event immediately and add a short note.",
      ],
    }),
    []
  );

  const [activeTab, setActiveTab] = useState("monitor");
  const [layout, setLayout] = useState("focus");
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString("en-GB")
  );
  

  const [vitals, setVitals] = useState({ hr: null, spo2: null, temp: null });
  const [sensorStatus, setSensorStatus] = useState({
    hr: { connected: false, unstable: false, lastUpdated: null },
    spo2: { connected: false, unstable: false, lastUpdated: null },
    temp: { connected: false, unstable: false, lastUpdated: null },
  });

  const [hrSeries, setHrSeries] = useState([]);
  const [spo2Series, setSpo2Series] = useState([]);
  const [tempSeries, setTempSeries] = useState([]);

  const [logs, setLogs] = useState(() => [
    {
      id: makeId(),
      time: "09:15:22",
      type: "Alert",
      description: "HR elevated (>105bpm) for 30s",
      loggedBy: "System Auto",
    },
    {
      id: makeId(),
      time: "08:00:00",
      type: "Routine",
      description: "Shift handover completed",
      loggedBy: currentUser,
    },
  ]);

  const [quickNote, setQuickNote] = useState("");
  const [shiftNotes, setShiftNotes] = useState("");

  const [markFeedback, setMarkFeedback] = useState(false);
  const [historySearch, setHistorySearch] = useState("");

  const [issues, setIssues] = useState([]);

  const [markerOpen, setMarkerOpen] = useState(false);
  const [markerType, setMarkerType] = useState("Vitals anomaly");
  const [markerNote, setMarkerNote] = useState("");

  useEffect(() => {
    const t = setInterval(
      () => setClock(new Date().toLocaleTimeString("en-GB")),
      1000
    );
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
  let ws;

  async function loadInitialVitals() {
    try {
      const res = await fetch("http://localhost:4001/api/latest/p001");
      const data = await res.json();

      if (data) {
        const now = Date.now();

        setVitals({
          hr: data.hr ?? null,
          spo2: data.spo2 ?? null,
          temp: data.temp ?? null,
        });

        setSensorStatus({
          hr: {
            connected: data.hr != null,
            unstable: false,
            lastUpdated: now,
          },
          spo2: {
            connected: data.spo2 != null,
            unstable: false,
            lastUpdated: now,
          },
          temp: {
            connected: data.temp != null,
            unstable: false,
            lastUpdated: now,
          },
        });

        if (data.hr != null) setHrSeries([data.hr]);
        if (data.spo2 != null) setSpo2Series([data.spo2]);
        if (data.temp != null) setTempSeries([data.temp]);
      }
    } catch (e) {
      console.error("Failed to fetch initial vitals", e);
    }
  }

  function connectWS() {
    ws = new WebSocket("ws://localhost:4001/ws");

    ws.onopen = () => {
      console.log("Vitals WS connected");
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);

        if (msg.type !== "vitals" || msg.patientId !== "p001") return;

        const now = Date.now();

        setVitals({
          hr: msg.hr ?? null,
          spo2: msg.spo2 ?? null,
          temp: msg.temp ?? null,
        });

        setSensorStatus({
          hr: {
            connected: msg.hr != null,
            unstable: false,
            lastUpdated: now,
          },
          spo2: {
            connected: msg.spo2 != null,
            unstable: false,
            lastUpdated: now,
          },
          temp: {
            connected: msg.temp != null,
            unstable: false,
            lastUpdated: now,
          },
        });

        if (msg.hr != null) {
          setHrSeries((prev) => [...prev, msg.hr].slice(-MAX_POINTS));
        }
        if (msg.spo2 != null) {
          setSpo2Series((prev) => [...prev, msg.spo2].slice(-MAX_POINTS));
        }
        if (msg.temp != null) {
          setTempSeries((prev) => [...prev, msg.temp].slice(-MAX_POINTS));
        }
      } catch (e) {
        console.error("Invalid WS vitals message", e);
      }
    };

    ws.onerror = (e) => {
      console.error("Vitals WS error", e);
    };

    ws.onclose = () => {
      console.log("Vitals WS disconnected");
      setSensorStatus((prev) => ({
        hr: { ...prev.hr, connected: false },
        spo2: { ...prev.spo2, connected: false },
        temp: { ...prev.temp, connected: false },
      }));
    };
  }

  loadInitialVitals();
  connectWS();

  return () => {
    if (ws) ws.close();
  };
}, []);

  const derived = useMemo(() => {
    const hrHigh = vitals.hr != null && vitals.hr > thresholds.hr.high;
    const hrWarn =
      vitals.hr != null &&
      vitals.hr > thresholds.hr.warning &&
      vitals.hr <= thresholds.hr.high;

    const spo2Low = vitals.spo2 != null && vitals.spo2 < thresholds.spo2.low;
    const spo2Warn =
      vitals.spo2 != null &&
      vitals.spo2 < thresholds.spo2.warning &&
      vitals.spo2 >= thresholds.spo2.low;

    const tempHigh = vitals.temp != null && vitals.temp > thresholds.temp.high;

    return { hrHigh, hrWarn, spo2Low, spo2Warn, tempHigh };
  }, [vitals]);

  useEffect(() => {
    const now = Date.now();
    const proposals = [];

    const sensorIssue = (key, label) => {
      const st = sensorStatus[key];
      if (!st.connected) {
        proposals.push({
          sourceKey: `sensor:${key}:disconnected`,
          label: `${label} sensor disconnected`,
          detail: "Value may be stale/unavailable.",
          severity: "critical",
        });
      } else if (st.unstable) {
        proposals.push({
          sourceKey: `sensor:${key}:unstable`,
          label: `${label} signal unstable`,
          detail: "Artifacts likely; interpret with caution.",
          severity: "warning",
        });
      }
    };

    sensorIssue("hr", "HR");
    sensorIssue("spo2", "SpO₂");
    sensorIssue("temp", "Temp");

    if (sensorStatus.hr.connected && derived.hrHigh) {
      proposals.push({
        sourceKey: "vital:hr:high",
        label: "High heart rate",
        detail: `HR = ${vitals.hr} bpm`,
        severity: "critical",
      });
    } else if (sensorStatus.hr.connected && derived.hrWarn) {
      proposals.push({
        sourceKey: "vital:hr:warn",
        label: "Elevated heart rate",
        detail: `HR = ${vitals.hr} bpm`,
        severity: "warning",
      });
    }

    if (sensorStatus.spo2.connected && derived.spo2Low) {
      proposals.push({
        sourceKey: "vital:spo2:low",
        label: "Low oxygen saturation",
        detail: `SpO₂ = ${vitals.spo2}%`,
        severity: "critical",
      });
    } else if (sensorStatus.spo2.connected && derived.spo2Warn) {
      proposals.push({
        sourceKey: "vital:spo2:warn",
        label: "Oxygen saturation warning",
        detail: `SpO₂ = ${vitals.spo2}%`,
        severity: "warning",
      });
    }

    if (sensorStatus.temp.connected && derived.tempHigh) {
      proposals.push({
        sourceKey: "vital:temp:high",
        label: "High temperature",
        detail: `Temp = ${vitals.temp}°C`,
        severity: "warning",
      });
    }

    setIssues((prev) => {
      const byKey = new Map(prev.map((i) => [i.sourceKey, i]));
      const proposedKeys = new Set(proposals.map((p) => p.sourceKey));

      for (const p of proposals) {
        const ex = byKey.get(p.sourceKey);
        if (!ex) {
          byKey.set(p.sourceKey, {
            id: makeId(),
            ...p,
            createdAt: now,
            acknowledged: false,
          });
        } else {
          ex.detail = p.detail;
          ex.severity = p.severity;
        }
      }

      const next = Array.from(byKey.values()).filter(
        (i) => proposedKeys.has(i.sourceKey) || i.acknowledged
      );
      return next;
    });
  }, [sensorStatus, derived, vitals]);

  const sortedIssues = useMemo(() => {
    const copy = [...issues];
    copy.sort((a, b) => {
      if (a.acknowledged !== b.acknowledged) return a.acknowledged ? 1 : -1;
      const s = severityRank(b.severity) - severityRank(a.severity);
      if (s !== 0) return s;
      return b.createdAt - a.createdAt;
    });
    return copy.slice(0, 5);
  }, [issues]);

  function addLogEntry(type, description, isManual = true) {
    const timeStr = new Date().toLocaleTimeString("en-GB");
    setLogs((prev) => [
      {
        id: makeId(),
        time: timeStr,
        type,
        description,
        loggedBy: isManual ? currentUser : "System Auto",
      },
      ...prev,
    ]);
  }

  function markEvent() {
    setMarkFeedback(true);
    addLogEntry("Seizure", "Manual trigger: Visual onset observed", true);
    setTimeout(() => setMarkFeedback(false), 900);
  }

  function submitQuickNote() {
    const text = quickNote.trim();
    if (!text) return;
    addLogEntry("Note", text, true);
    setQuickNote("");
  }

  function logVitalsMarker() {
    const note = markerNote.trim();

    const trust = (s) =>
      !s.connected ? "DOWN" : s.unstable ? "UNSTABLE" : "OK";

    const snapshot = [
      `HR=${vitals.hr ?? "--"} bpm (${trust(sensorStatus.hr)})`,
      `SpO₂=${vitals.spo2 ?? "--"}% (${trust(sensorStatus.spo2)})`,
      `Temp=${vitals.temp ?? "--"}°C (${trust(sensorStatus.temp)})`,
    ].join(" • ");

    const description =
      `${markerType}` + (note ? ` — ${note}` : "") + ` | ${snapshot}`;

    addLogEntry("Marker", description, true);

    // close/reset
    setMarkerOpen(false);
    setMarkerNote("");
    setMarkerType("Vitals anomaly");
  }

  function acknowledgeIssue(id) {
    setIssues((prev) =>
      prev.map((i) => (i.id === id ? { ...i, acknowledged: true } : i))
    );
  }

  function logIssueAsMarker(issue) {
    addLogEntry(
      "Alert",
      `[Auto marker] ${issue.label} — ${issue.detail}`,
      false
    );
    acknowledgeIssue(issue.id);
  }

  const filteredLogs = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) =>
      [l.time, l.type, l.description, l.loggedBy].some((x) =>
        String(x).toLowerCase().includes(q)
      )
    );
  }, [logs, historySearch]);

  function downloadPdfReport() {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 40;
    let y = 52;

    const ensure = (need = 80) => {
      if (y + need > pageHeight - margin) {
        doc.addPage();
        y = 52;
      }
    };

    const h1 = (t) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.text(t, margin, y);
      y += 18;
      doc.setDrawColor(220);
      doc.line(margin, y, pageWidth - margin, y);
      y += 16;
    };

    const h2 = (t) => {
      ensure(40);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text(t, margin, y);
      y += 16;
    };

    const p = (t) => {
      ensure(40);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      const lines = doc.splitTextToSize(String(t), pageWidth - margin * 2);
      doc.text(lines, margin, y);
      y += lines.length * 12 + 6;
    };

    h1("NeuroSense – Monitoring Export (Prototype)");
    p(`Generated: ${new Date().toLocaleString("en-GB")}`);
    p(`On shift: ${currentUser}`);

    h2("Patient Summary");
    p(`Name: ${patient.name}`);
    p(`Room: ${patient.room}`);
    p(`Tags: ${patient.tags.join(", ")}`);

    h2("Patient History");
    p(`Monitoring goal: ${patientHistory.monitoringGoal}`);
    p(`Monitoring setup: ${patientHistory.monitoringSetup}`);
    p(`Electrodes/setup: ${patientHistory.electrodeType}`);
    p(`Key risks: ${patientHistory.keyRisks.join(" | ")}`);

    h2("Shift Notes");
    p(shiftNotes?.trim() ? shiftNotes.trim() : "(No shift notes entered.)");

    h2("Event Log (latest)");
    const rows = logs.slice(0, 25);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    ensure(60);
    doc.text("Time", margin, y);
    doc.text("Type", margin + 70, y);
    doc.text("Description", margin + 140, y);
    doc.text("By", pageWidth - margin - 140, y);
    y += 10;
    doc.setDrawColor(230);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);

    for (const r of rows) {
      ensure(70);
      const descLines = doc.splitTextToSize(
        String(r.description),
        pageWidth - margin * 2 - 260
      );
      doc.text(String(r.time), margin, y);
      doc.text(String(r.type), margin + 70, y);
      doc.text(descLines, margin + 140, y);
      doc.text(String(r.loggedBy), pageWidth - margin - 140, y);
      y += Math.max(14, descLines.length * 11) + 8;
      doc.setDrawColor(245);
      doc.line(margin, y - 6, pageWidth - margin, y - 6);
    }

    doc.save(
      `Patient_${patient.room}_${patient.name.replaceAll(" ", "_")}_Report.pdf`
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brandBadge" aria-hidden="true">
            NS
          </div>

          <div className="brandTitle">
            <div style={{ fontWeight: 750 }}>NeuroSense</div>
            <div className="breadcrumb">Ward 3 / Room {patient.room}</div>
          </div>

          <nav className="tabs" style={{ marginLeft: 18 }}>
            <TabButton
              active={activeTab === "monitor"}
              onClick={() => setActiveTab("monitor")}
            >
              Monitor
            </TabButton>
            <TabButton
              active={activeTab === "vitals"}
              onClick={() => setActiveTab("vitals")}
            >
              Vitals
            </TabButton>
            <TabButton
              active={activeTab === "history"}
              onClick={() => setActiveTab("history")}
            >
              Logs
            </TabButton>
          </nav>
        </div>

        <div className="topRight">
          <span className="statusDot" />
          <span>System Operational</span>

          <span style={{ opacity: 0.45 }}>|</span>

          <div className="clock">{clock}</div>
          <div className="avatar">SM</div>
        </div>
      </header>

      <main className="flex-1 relative overflow-hidden">
        {/* MONITOR TAB */}
        {activeTab === "monitor" && (
          <section className="absolute inset-0 grid grid-cols-12">
            <div className="col-span-9 p-3 flex flex-col gap-3 h-full overflow-hidden">
              <div className="flex justify-between items-center">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Live Feeds
                </h2>

                <div className="bg-white border border-gray-200 rounded-md shadow-sm flex p-0.5">
                  <IconToggle
                    active={layout === "focus"}
                    onClick={() => setLayout("focus")}
                    icon={<LayoutDashboard className="w-4 h-4" />}
                  />
                  <IconToggle
                    active={layout === "grid"}
                    onClick={() => setLayout("grid")}
                    icon={<Grid2x2 className="w-4 h-4" />}
                  />
                </div>
              </div>

              {layout === "focus" ? (
                <div className="flex-1 grid grid-cols-3 gap-3 min-h-0">
                  <div className="col-span-2 min-h-0 h-full">
                    {mainCam && (
                      <PatientVideoStream
                        label={mainCam.label}
                        streamUrl={mainCam.streamUrl}
                        isMain
                      />
                    )}
                  </div>

                  <div
                    className="col-span-1 grid gap-3 min-h-0 h-full"
                    style={{
                      gridTemplateRows: "minmax(0, 1fr) minmax(0, 1fr)",
                    }}
                  >
                    {sideCams.map((cam) => (
                      <PatientVideoStream
                        key={cam.id}
                        label={cam.label}
                         streamUrl={cam.streamUrl}
                         onClick={() => setFocusedCamId(cam.id)}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex-1 grid grid-cols-2 grid-rows-2 gap-3 min-h-0">
                  {cameras.map((cam) => (
                    <PatientVideoStream
                      key={cam.id}
                      label={cam.label}
                      streamUrl={cam.streamUrl}
                      onClick={() => setFocusedCamId(cam.id)}
                      isMain={cam.id === focusedCamId}
                     />
                  ))}
                  <div className="rounded-xl border border-dashed border-gray-300 bg-white flex items-center justify-center text-xs text-gray-400">
                    (Reserved)
                  </div>
                </div>
              )}
            </div>

            <aside className="col-span-3 bg-white border-l border-gray-200 h-full flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto min-h-0">
                <div className="card cardPad" style={{ margin: 12 }}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs uppercase tracking-wider text-gray-500 font-semibold">
                        Patient
                      </div>
                      <div className="text-sm font-semibold text-gray-900 truncate mt-1">
                        {patient.name}
                      </div>
                      <div className="text-[11px] text-gray-500">
                        Room {patient.room}
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveTab("history")}
                      className="shrink-0 text-[10px] px-2 py-1 rounded-md border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700"
                    >
                      Open history
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    {patient.tags.map((t) => (
                      <span
                        key={t}
                        className="text-[10px] font-medium px-2 py-1 rounded-full border border-gray-200 bg-gray-50 text-gray-700"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="card cardPad" style={{ margin: 12 }}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                      Active issues
                    </span>
                    <span className="text-[10px] text-gray-400">
                      {issues.filter((i) => !i.acknowledged).length} open
                    </span>
                  </div>

                  <div className="space-y-2">
                    {sortedIssues.length === 0 ? (
                      <div className="text-xs text-gray-500 bg-white border border-gray-200 rounded-lg p-3">
                        No active issues detected.
                      </div>
                    ) : (
                      sortedIssues.map((iss) => (
                        <IssueRow
                          key={iss.id}
                          issue={iss}
                          onAcknowledge={() => acknowledgeIssue(iss.id)}
                          onLogMarker={() => logIssueAsMarker(iss)}
                        />
                      ))
                    )}
                  </div>
                </div>

                <div className="card cardPad" style={{ margin: 12 }}>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                      Live vitals
                    </span>
                    <button
                      onClick={() => setActiveTab("vitals")}
                      className="text-[10px] text-indigo-600 font-medium hover:underline"
                    >
                      View details
                    </button>
                  </div>

                  <div className="space-y-2">
                    <MiniVital
                      label="HR"
                      value={vitals.hr ?? "--"}
                      icon={<Heart className="w-3.5 h-3.5" />}
                      iconWrap="bg-rose-50 text-rose-500"
                      alert={derived.hrHigh || !sensorStatus.hr.connected}
                      status={sensorStatus.hr}
                    />
                    <MiniVital
                      label="SpO₂"
                      value={vitals.spo2 != null ? `${vitals.spo2}%` : "--"}
                      icon={<Wind className="w-3.5 h-3.5" />}
                      iconWrap="bg-sky-50 text-sky-500"
                      alert={derived.spo2Low || !sensorStatus.spo2.connected}
                      status={sensorStatus.spo2}
                    />
                  </div>
                </div>
              </div>

              <div className="p-2 border-t border-gray-200 bg-white">
                <div className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold mb-2">
                  Event action
                </div>

                <button
                  onClick={markEvent}
                  className={clsx(
                    "w-full bg-white hover:bg-rose-50 text-rose-600 shadow-sm rounded-xl py-2 px-4 flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.98] mb-3",
                    markFeedback && "bg-rose-100 text-rose-700"
                  )}
                >
                  <div
                    className={clsx(
                      "p-1 rounded-full transition-colors",
                      markFeedback ? "bg-rose-200" : "bg-rose-100"
                    )}
                  >
                    <AlertCircle className="w-6 h-6 text-rose-600" />
                  </div>

                  <div className="text-center">
                    <div className="font-bold text-sm">
                      {markFeedback ? "LOGGED!" : "MARK EVENT"}
                    </div>
                    <div className="text-[10px] text-rose-400 mt-1">
                      Logs timestamp immediately
                    </div>
                  </div>
                </button>

                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold mb-2 block">
                  Quick note
                </label>
                <textarea
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submitQuickNote();
                    }
                  }}
                  className="textarea"
                  placeholder="Type observation and press Enter..."
                />
              </div>
            </aside>
          </section>
        )}

        {/* VITALS TAB (no scroll; large tiles restored) */}
        {activeTab === "vitals" && (
          <section className="absolute inset-0 bg-gray-50 px-5 py-5 overflow-hidden">
            {/* header */}
            <div className="flex justify-between items-end mb-4">
              <div className="min-w-0">
                <h2 className="text-xl font-semibold text-gray-900 tracking-tight">
                  Patient Vitals
                </h2>
                <p className="text-xs text-gray-500 mt-1 truncate">
                  Live monitoring • {patient.name} (Room {patient.room})
                </p>
              </div>

              {/* Vitals section with the VitalsLive component */}

              <div className="flex items-end gap-3">
                {/* Status (non-clickable) */}
                <div className="flex flex-col items-end">
                  <span className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold mb-1">
                    Status
                  </span>
                  <span className="px-2 py-1 bg-emerald-100 text-emerald-700 rounded text-xs font-medium border border-emerald-200 inline-flex items-center gap-1 select-none">
                    <Wifi className="w-3 h-3" /> Connected
                  </span>
                </div>

                {/* Action (clickable) */}
                <div className="flex flex-col items-end">
                  <span className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold mb-1">
                    Action
                  </span>
                  <button
                    onClick={() => setMarkerOpen(true)}
                    className="text-xs bg-indigo-600 border border-indigo-700 px-3 py-1 rounded-md text-white hover:bg-indigo-700 font-semibold inline-flex items-center gap-2"
                    title="Log a timestamped marker for later review"
                  >
                    <span className="text-sm leading-none">+</span>
                    Log marker
                  </button>
                </div>
              </div>
            </div>

            {/* No scroll layout */}
            <div className="h-[calc(100%-64px)] grid grid-rows-[auto_1fr] gap-4">
              {/* Row 1: LARGE vital tiles */}
              <div className="grid grid-cols-3 gap-4">
                <VitalTileLarge
                  title="Heart Rate"
                  icon={<Heart className="w-5 h-5" />}
                  iconWrap="bg-rose-50 text-rose-600"
                  value={vitals.hr}
                  unit="bpm"
                  alert={derived.hrHigh || !sensorStatus.hr.connected}
                  status={sensorStatus.hr}
                  hint={`Critical: >${thresholds.hr.high} bpm`}
                />
                <VitalTileLarge
                  title="SpO₂"
                  icon={<Wind className="w-5 h-5" />}
                  iconWrap="bg-sky-50 text-sky-600"
                  value={vitals.spo2}
                  unit="%"
                  alert={derived.spo2Low || !sensorStatus.spo2.connected}
                  status={sensorStatus.spo2}
                  hint={`Critical: <${thresholds.spo2.low}%`}
                />
                <VitalTileLarge
                  title="Temperature"
                  icon={<Thermometer className="w-5 h-5" />}
                  iconWrap="bg-orange-50 text-orange-600"
                  value={vitals.temp}
                  unit="°C"
                  alert={derived.tempHigh || !sensorStatus.temp.connected}
                  status={sensorStatus.temp}
                  hint={`Warning: >${thresholds.temp.high}°C`}
                />
              </div>

              {/* Row 2: trends + sensor trust + recent (short) */}
              <div className="grid grid-cols-3 gap-4 min-h-0">
                {/* Trends */}
                <div className="col-span-2 bg-white border border-gray-200 rounded-xl shadow-sm p-4 min-h-0 flex flex-col">
                  <div className="flex items-center justify-between mb-3 shrink-0">
                    <div className="text-xs uppercase tracking-wider text-gray-500 font-semibold">
                      Trends
                    </div>
                    <div className="text-[11px] text-gray-400">
                      Slow updates • last {hrSeries.length}
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 flex flex-col gap-3">
                    <div className="flex-1 min-h-0">
                      <TrendRowExpanded
                        label="HR"
                        value={vitals.hr != null ? String(vitals.hr) : "--"}
                        data={hrSeries}
                        variant="hr"
                      />
                    </div>
                    <div className="flex-1 min-h-0">
                      <TrendRowExpanded
                        label="SpO₂"
                        value={vitals.spo2 != null ? String(vitals.spo2) : "--"}
                        data={spo2Series}
                        variant="spo2"
                      />
                    </div>
                    <div className="flex-1 min-h-0">
                      <TrendRowExpanded
                        label="Temp"
                        value={vitals.temp != null ? String(vitals.temp) : "--"}
                        data={tempSeries}
                        variant="temp"
                      />
                    </div>
                  </div>
                </div>

                {/* Right column */}
                <div className="col-span-1 grid grid-rows-2 gap-4 min-h-0">
                  {/* Sensor trust */}
                  <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-4 min-h-0">
                    <div className="text-xs uppercase tracking-wider text-gray-500 font-semibold mb-3">
                      Sensor trust
                    </div>
                    <div className="space-y-2">
                      <SensorTrustMini label="HR" status={sensorStatus.hr} />
                      <SensorTrustMini
                        label="SpO₂"
                        status={sensorStatus.spo2}
                      />
                      <SensorTrustMini
                        label="Temp"
                        status={sensorStatus.temp}
                      />
                    </div>
                    <div className="text-[11px] text-gray-500 mt-3">
                      Shows confidence due to possible detachment/artifacts.
                    </div>
                  </div>

                  {/* Recent */}
                  <div className="bg-white border border-gray-200 rounded-xl shadow-sm min-h-0 overflow-hidden">
                    <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
                      <div className="text-xs uppercase tracking-wider text-gray-500 font-semibold">
                        Recent
                      </div>
                      <button
                        onClick={() => setActiveTab("history")}
                        className="text-xs text-indigo-600 font-medium hover:underline"
                      >
                        View all
                      </button>
                    </div>

                    <div className="px-4 py-3 space-y-3 overflow-y-auto">
                      {logs.slice(0, 5).map((row) => (
                        <div key={row.id} className="flex items-start gap-2">
                          <div className="mt-0.5">
                            <Badge type={row.type} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs text-gray-700 leading-snug">
                              {row.description}
                            </div>
                            <div className="text-[11px] text-gray-400 mt-1">
                              {row.time}
                            </div>
                          </div>
                        </div>
                      ))}
                      {logs.length === 0 && (
                        <div className="text-sm text-gray-500">No entries.</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            {markerOpen && (
              <div className="absolute inset-0 z-50 flex items-center justify-center">
                {/* backdrop */}
                <div
                  className="absolute inset-0 bg-black/30"
                  onClick={() => setMarkerOpen(false)}
                />

                {/* modal */}
                <div className="relative w-[520px] max-w-[92vw] bg-white border border-gray-200 rounded-2xl shadow-xl p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-gray-900">
                        Log marker
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        Creates a timestamped entry with current vitals + sensor
                        trust.
                      </div>
                    </div>

                    <button
                      onClick={() => setMarkerOpen(false)}
                      className="text-xs px-2 py-1 rounded-md border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700"
                    >
                      Close
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-12 gap-3">
                    <div className="col-span-5">
                      <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold block mb-1">
                        Type
                      </label>
                      <select
                        value={markerType}
                        onChange={(e) => setMarkerType(e.target.value)}
                        className="w-full text-xs border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:border-indigo-500"
                      >
                        <option>Vitals anomaly</option>
                        <option>Sensor detached / unreliable</option>
                        <option>Movement artifact suspected</option>
                        <option>Clinical concern (non-seizure)</option>
                        <option>Other</option>
                      </select>
                    </div>

                    <div className="col-span-7">
                      <label className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold block mb-1">
                        Note (optional)
                      </label>
                      <input
                        value={markerNote}
                        onChange={(e) => setMarkerNote(e.target.value)}
                        className="w-full text-xs border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:border-indigo-500"
                        placeholder="Short description (e.g., ‘SpO₂ dropped briefly while turning’)"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") logVitalsMarker();
                        }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 bg-gray-50 border border-gray-200 rounded-xl p-3">
                    <div className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold mb-2">
                      Preview
                    </div>
                    <div className="text-xs text-gray-700 leading-relaxed">
                      <span className="font-semibold">{markerType}</span>
                      {markerNote.trim() ? ` — ${markerNote.trim()}` : ""}
                      <div className="text-[11px] text-gray-500 mt-1">
                        HR={vitals.hr ?? "--"} • SpO₂={vitals.spo2 ?? "--"} •
                        Temp={vitals.temp ?? "--"}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      onClick={() => setMarkerOpen(false)}
                      className="text-xs bg-white border border-gray-300 px-3 py-2 rounded-md text-gray-700 hover:bg-gray-50 font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={logVitalsMarker}
                      className="text-xs bg-indigo-600 border border-indigo-700 px-3 py-2 rounded-md text-white hover:bg-indigo-700 font-semibold"
                    >
                      Save marker
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* HISTORY TAB */}
        {activeTab === "history" && (
          <section className="absolute inset-0 bg-gray-50 grid grid-cols-12">
            <div className="col-span-4 bg-white border-r border-gray-200 p-6 overflow-y-auto">
              <h3 className="text-xs uppercase tracking-wider text-gray-500 font-semibold mb-3">
                Patient history
              </h3>
              <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-3 mb-6">
                <KV
                  label="Patient"
                  value={`${patient.name} (Room ${patient.room})`}
                />
                <KV
                  label="Monitoring goal"
                  value={patientHistory.monitoringGoal}
                />
                <KV
                  label="Monitoring setup"
                  value={patientHistory.monitoringSetup}
                />
                <KV
                  label="Electrodes / setup"
                  value={patientHistory.electrodeType}
                />
              </div>

              <h3 className="text-xs uppercase tracking-wider text-gray-500 font-semibold mb-3">
                Shift notes
              </h3>
              <textarea
                value={shiftNotes}
                onChange={(e) => setShiftNotes(e.target.value)}
                className="w-full bg-white border border-gray-300 rounded-lg p-3 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 resize-none h-64"
                placeholder="Write handover summary..."
              />
            </div>

            <div className="col-span-8 p-6 flex flex-col overflow-hidden">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-semibold text-gray-900">
                  Event Log
                </h2>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search logs..."
                    className="text-xs border border-gray-300 rounded-md px-3 py-1.5 w-56 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    onClick={downloadPdfReport}
                    className="text-xs bg-white border border-gray-300 px-3 py-1.5 rounded-md text-gray-700 hover:bg-gray-50 font-medium inline-flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Download PDF
                  </button>
                </div>
              </div>

              <div className="card tableWrap" style={{ flex: 1 }}>
                <div className="overflow-y-auto h-full">
                  <table className="table">
                    <thead className="bg-gray-50 border-b border-gray-200 text-xs text-gray-500 font-semibold sticky top-0 z-10">
                      <tr>
                        <th className="th" style={{ width: 90 }}>
                          Time
                        </th>
                        <th className="px-4 py-3 w-32">Type</th>
                        <th className="px-4 py-3">Description</th>
                        <th className="px-4 py-3 w-40">Logged By</th>
                        <th className="px-4 py-3 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-sm">
                      {filteredLogs.map((row) => (
                        <tr key={row.id} className="tr">
                          <td className="td">{row.time}</td>
                          <td className="td">
                            <Badge type={row.type} />
                          </td>
                          <td className="td">{row.description}</td>
                          <td className="td">{row.loggedBy}</td>
                          <td className="td">
                            <button
                              className="text-gray-400 hover:text-indigo-600"
                              title="View (placeholder)"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {filteredLogs.length === 0 && (
                        <tr>
                          <td
                            className="px-4 py-10 text-sm text-gray-500"
                            colSpan={5}
                          >
                            No results.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="text-[11px] text-gray-500 mt-2">
                Tip: Monitor tab for live work; History tab for review and
                export.
              </div>
            </div>
          </section>
        )}
      </main>

      <style>{`
        @keyframes pulse-ring {
          0% { transform: scale(0.8); box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.7); }
          70% { transform: scale(1); box-shadow: 0 0 0 6px rgba(220, 38, 38, 0); }
          100% { transform: scale(0.8); box-shadow: 0 0 0 0 rgba(220, 38, 38, 0); }
        }
        .live-dot { animation: pulse-ring 2s infinite; }
        video { object-fit: cover; }
      `}</style>
    </div>
  );
}

/* ---------------------------
   UI COMPONENTS
--------------------------- */

function TabButton({ active, onClick, children }) {
  return (
    <button onClick={onClick} className={active ? "tab tabActive" : "tab"}>
      {children}
    </button>
  );
}

function IconToggle({ active, onClick, icon }) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        "p-1.5 rounded transition-colors",
        active
          ? "bg-gray-100 text-gray-900"
          : "text-gray-400 hover:text-gray-700"
      )}
    >
      {icon}
    </button>
  );
}

function CameraVideoTile({ label, src, onClick, isMain }) {
  return (
    <div
      onClick={onClick}
      className={clsx("videoTile", !isMain && onClick ? "cursor-pointer" : "")}
      title={isMain ? "Focused view" : "Click to focus"}
      style={{
        height: "100%",
        minHeight: 0,
        boxShadow: isMain ? "var(--shadow-md)" : "var(--shadow-sm)",
        transform: isMain ? "translateY(-1px)" : "none",
      }}
    >
      <video
        src={src}
        autoPlay
        muted
        loop
        playsInline
        className="absolute inset-0 w-full h-full"
      />

      {/* subtle overlay only (no heavy gradients) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.18), rgba(0,0,0,0.08))",
        }}
      />

      <div className="videoLabel">
        {isMain && <span className="liveDot" />}
        {label.toUpperCase()}
      </div>
    </div>
  );
}

function MiniVital({ label, value, icon, iconWrap, alert, status }) {
  const age = Date.now() - status.lastUpdated;
  return (
    <div
      className={clsx(
        "rounded border shadow-sm p-2",
        alert ? "bg-rose-50 border-rose-200" : "bg-white border-gray-200"
      )}
    >
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div className={clsx("p-1.5 rounded", iconWrap)}>{icon}</div>
          <span className="text-xs font-medium text-gray-600">{label}</span>
        </div>
        <span className="text-sm font-bold text-gray-900 tabular-nums">
          {value}
        </span>
      </div>

      <div className="mt-1 flex items-center justify-between text-[10px] text-gray-500">
        <div className="flex items-center gap-1">
          <Wifi className="w-3 h-3" />
          <span>{status.connected ? "Connected" : "Disconnected"}</span>
          {status.unstable && status.connected && (
            <span className="ml-2 text-orange-700">Unstable</span>
          )}
        </div>
        <span>{fmtAgo(age)}</span>
      </div>
    </div>
  );
}

function IssueRow({ issue, onAcknowledge, onLogMarker }) {
  const isCritical = issue.severity === "critical";
  return (
    <div
      className={clsx(
        "rounded-lg border p-3 bg-white",
        issue.acknowledged
          ? "border-gray-200 opacity-70"
          : isCritical
          ? "border-rose-200"
          : "border-orange-200"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-gray-900 truncate">
            {issue.label}
          </div>
          <div className="text-[11px] text-gray-600 mt-1 leading-snug">
            {issue.detail}
          </div>
        </div>
        <div className="flex flex-col gap-2 shrink-0">
          {!issue.acknowledged ? (
            <>
              <button
                onClick={onAcknowledge}
                className="px-2 py-1 rounded-md text-[10px] border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700"
              >
                Ack
              </button>
              <button
                onClick={onLogMarker}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700"
              >
                <AlertCircle className="w-3 h-3" /> Log
              </button>
            </>
          ) : (
            <span className="text-[10px] text-gray-400">Acknowledged</span>
          )}
        </div>
      </div>
    </div>
  );
}

function Badge({ type }) {
  let cls = "bg-gray-100 text-gray-800";
  if (type === "Seizure") cls = "bg-rose-100 text-rose-800";
  if (type === "Note") cls = "bg-indigo-100 text-indigo-800";
  if (type === "Alert") cls = "bg-orange-100 text-orange-800";
  if (type === "Marker") cls = "bg-violet-100 text-violet-800";

  return (
    <span
      className={clsx(
        "inline-flex items-center px-2 py-0.5 rounded text-xs font-medium",
        cls
      )}
    >
      {type}
    </span>
  );
}

function KV({ label, value }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="text-[10px] uppercase tracking-wider text-gray-500">
        {label}
      </div>
      <div className="text-xs text-gray-800 leading-relaxed">{value}</div>
    </div>
  );
}

/* ---------------------------
   VITALS TAB (LARGE tiles)
--------------------------- */

function VitalTileLarge({
  title,
  icon,
  iconWrap,
  value,
  unit,
  alert,
  status,
  hint,
}) {
  const age = Date.now() - status.lastUpdated;
  const down = !status.connected;

  return (
    <div
      className={clsx(
        "bg-white rounded-2xl border shadow-sm p-5 h-44 flex flex-col justify-between transition-colors",
        alert
          ? "border-rose-200 ring-1 ring-rose-300 bg-rose-50/40"
          : "border-gray-200"
      )}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <div className={clsx("p-2 rounded-lg", iconWrap)}>{icon}</div>
          <div>
            <div className="text-sm font-semibold text-gray-800">{title}</div>
            <div className="text-[11px] text-gray-500 mt-0.5">{hint}</div>
          </div>
        </div>

        <div className="text-right">
          <div
            className={clsx(
              "text-[11px] font-semibold",
              down ? "text-rose-700" : "text-gray-600"
            )}
          >
            {down ? "Down" : status.unstable ? "Unstable" : "OK"}
          </div>
          <div className="text-[10px] text-gray-400">{fmtAgo(age)}</div>
        </div>
      </div>

      <div className="flex items-end justify-between">
        <div className="flex items-baseline gap-2">
          <div className="text-5xl font-bold text-gray-900 tabular-nums leading-none">
            {value ?? "--"}
          </div>
          <div className="text-sm text-gray-500 font-medium mb-1">{unit}</div>
        </div>

        {alert && (
          <div className="text-[11px] font-semibold px-2 py-1 rounded-md border bg-rose-50 border-rose-200 text-rose-700">
            Attention
          </div>
        )}
      </div>
    </div>
  );
}

function TrendRowCompact({ label, value, data }) {
  return (
    <div className="grid grid-cols-12 gap-3 items-center">
      <div className="col-span-2 text-xs text-gray-600 font-medium">
        {label}
      </div>
      <div className="col-span-8 text-gray-700">
        <Sparkline data={data} />
      </div>
      <div className="col-span-2 text-right text-xs text-gray-700 tabular-nums">
        {value}
      </div>
    </div>
  );
}

function Sparkline({ data = [] }) {
  if (!data || data.length < 2) {
    return (
      <div className="h-11 rounded-md bg-gray-50 border border-gray-200 flex items-center justify-center text-[11px] text-gray-400">
        Not enough data yet
      </div>
    );
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * 100;
      const y = 100 - ((v - min) / range) * 100;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

  return (
    <div className="h-11 rounded-md bg-white border border-gray-200 px-2 py-1 text-gray-700">
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="w-full h-full"
      >
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          points={points}
        />
      </svg>
    </div>
  );
}

function SensorTrustMini({ label, status }) {
  const confidence = !status.connected
    ? "Low"
    : status.unstable
    ? "Med"
    : "High";

  return (
    <div className="flex items-center justify-between">
      <div className="text-xs text-gray-700 font-medium">{label}</div>
      <div
        className={clsx(
          "text-[10px] font-semibold px-2 py-1 rounded-md border",
          confidence === "High" &&
            "bg-emerald-50 border-emerald-200 text-emerald-700",
          confidence === "Med" &&
            "bg-orange-50 border-orange-200 text-orange-700",
          confidence === "Low" && "bg-rose-50 border-rose-200 text-rose-700"
        )}
      >
        {confidence}
      </div>
    </div>
  );
}
