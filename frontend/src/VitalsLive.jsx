import React, { useEffect, useMemo, useState } from "react";

export default function VitalsLive({ patientId = "p001" }) {
  const [latestByPatient, setLatestByPatient] = useState({});

  const latest = useMemo(() => latestByPatient[patientId], [latestByPatient, patientId]);

  useEffect(() => {
    const ws = new WebSocket("ws://localhost:4001/ws");

    ws.onopen = () => console.log("WS connected");
    ws.onclose = () => console.log("WS disconnected");
    ws.onerror = (e) => console.error("WS error", e);

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);

        // Expect: { type: "vitals", patientId, temp, spo2, hr, time }
        if (msg.type === "vitals" && msg.patientId) {
          setLatestByPatient((prev) => ({
            ...prev,
            [msg.patientId]: msg,
          }));
        }
      } catch (e) {
        // ignore non-json
      }
    };

    return () => ws.close();
  }, []);

  return (
    <div style={{ padding: 16, border: "1px solid #ddd", borderRadius: 8, maxWidth: 360 }}>
      <h3>Live Vitals</h3>

      <div style={{ marginBottom: 8 }}>
        <b>Patient:</b> {patientId}
      </div>

      {!latest ? (
        <div>Waiting for data…</div>
      ) : (
        <>
          <div><b>Temp:</b> {Number(latest.temp).toFixed(1)} °C</div>
          <div><b>SpO₂:</b> {latest.spo2}%</div>
          <div><b>HR:</b> {latest.hr} bpm</div>
          <div style={{ marginTop: 8, fontSize: 12, opacity: 0.7 }}>
            Updated: {latest.time}
          </div>
        </>
      )}
    </div>
  );
}