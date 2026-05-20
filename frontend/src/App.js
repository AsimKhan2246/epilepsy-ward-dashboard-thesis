import React, { useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import { TabButton } from "./components/DashboardComponents";
import MonitorTab from "./tabs/MonitorTab";
import VitalsTab from "./tabs/VitalsTab";
import LogsTab from "./tabs/LogsTab";

/* ---------------------------
   CONFIG
--------------------------- */

const currentUser = "Dr. S. Miller";

const thresholds = {
  hr: { high: 110, warning: 100 },
  spo2: { low: 92, warning: 94 },
  temp: { high: 37.8 },
};

const MAX_POINTS = 60; // trend buffer size


function makeId() {
  return `id_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}


function severityRank(sev) {
  if (sev === "critical") return 3;
  if (sev === "warning") return 2;
  return 1;
}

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

  function submitShiftNote() {
  const text = shiftNotes.trim();
  if (!text) return;

  addLogEntry("Note", `Shift note: ${text}`, true);
  setShiftNotes("");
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
        {activeTab === "monitor" && (
          <MonitorTab
            cameras={cameras}
            mainCam={mainCam}
            sideCams={sideCams}
            focusedCamId={focusedCamId}
            setFocusedCamId={setFocusedCamId}
            layout={layout}
            setLayout={setLayout}
            patient={patient}
            issues={issues}
            sortedIssues={sortedIssues}
            acknowledgeIssue={acknowledgeIssue}
            logIssueAsMarker={logIssueAsMarker}
            vitals={vitals}
            sensorStatus={sensorStatus}
            derived={derived}
            markEvent={markEvent}
            markFeedback={markFeedback}
            quickNote={quickNote}
            setQuickNote={setQuickNote}
            submitQuickNote={submitQuickNote}
            setActiveTab={setActiveTab}
          />
        )}

        {activeTab === "vitals" && (
          <VitalsTab
            patient={patient}
            vitals={vitals}
            sensorStatus={sensorStatus}
            derived={derived}
            thresholds={thresholds}
            hrSeries={hrSeries}
            spo2Series={spo2Series}
            tempSeries={tempSeries}
            logs={logs}
            setActiveTab={setActiveTab}
            markerOpen={markerOpen}
            setMarkerOpen={setMarkerOpen}
            markerType={markerType}
            setMarkerType={setMarkerType}
            markerNote={markerNote}
            setMarkerNote={setMarkerNote}
            logVitalsMarker={logVitalsMarker}
          />
        )}

        {activeTab === "history" && (
          <LogsTab
            patient={patient}
            patientHistory={patientHistory}
            shiftNotes={shiftNotes}
            setShiftNotes={setShiftNotes}
            submitShiftNote={submitShiftNote}
            historySearch={historySearch}
            setHistorySearch={setHistorySearch}
            filteredLogs={filteredLogs}
            downloadPdfReport={downloadPdfReport}
          />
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
