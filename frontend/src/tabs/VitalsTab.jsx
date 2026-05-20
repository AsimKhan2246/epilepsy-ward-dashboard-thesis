import React from "react";
import {
  Heart,
  Thermometer,
  Wifi,
  Wind,
} from "lucide-react";
import {
  Badge,
  SensorTrustMini,
  TrendRowExpanded,
  VitalTileLarge,
} from "../components/DashboardComponents";

/**
 * Vitals tab for detailed physiological signal monitoring.
 *
 * Shows large vital tiles, live trend sparklines, sensor trust state,
 * recent events, and the marker logging modal.
 *
 * @param {object} props Component properties supplied by App.
 * @returns {JSX.Element} Vitals detail tab.
 */
export default function VitalsTab({
  patient,
  vitals,
  sensorStatus,
  derived,
  thresholds,
  hrSeries,
  spo2Series,
  tempSeries,
  logs,
  setActiveTab,
  markerOpen,
  setMarkerOpen,
  markerType,
  setMarkerType,
  markerNote,
  setMarkerNote,
  logVitalsMarker,
}) {
  return (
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
  );
}
