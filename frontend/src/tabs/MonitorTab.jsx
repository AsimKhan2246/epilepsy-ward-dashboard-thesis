import React from "react";
import {
  AlertCircle,
  Grid2x2,
  Heart,
  LayoutDashboard,
  Wind,
} from "lucide-react";
import PatientVideoStream from "../components/PatientVideoStream";
import {
  clsx,
  IconToggle,
  IssueRow,
  MiniVital,
} from "../components/DashboardComponents";

/**
 * Monitor tab for live patient observation.
 *
 * Shows the three camera streams, selected camera layout, active issues,
 * compact vitals, manual event marking, and quick note input.
 *
 * @param {object} props Component properties supplied by App.
 * @returns {JSX.Element} Live monitoring tab.
 */
export default function MonitorTab({
  cameras,
  mainCam,
  sideCams,
  focusedCamId,
  setFocusedCamId,
  layout,
  setLayout,
  patient,
  issues,
  sortedIssues,
  acknowledgeIssue,
  logIssueAsMarker,
  vitals,
  sensorStatus,
  derived,
  markEvent,
  markFeedback,
  quickNote,
  setQuickNote,
  submitQuickNote,
  setActiveTab,
}) {
  return (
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
  );
}
