import React from "react";
import { Download, Eye } from "lucide-react";
import { Badge, KV } from "../components/DashboardComponents";

/**
 * Logs tab for retrospective review and export.
 *
 * Shows patient history, shift notes, searchable event log,
 * and PDF report export action.
 *
 * @param {object} props Component properties supplied by App.
 * @returns {JSX.Element} Logs/history tab.
 */
export default function LogsTab({
  patient,
  patientHistory,
  shiftNotes,
  setShiftNotes,
  submitShiftNote,
  historySearch,
  setHistorySearch,
  filteredLogs,
  downloadPdfReport,
}) {
  return (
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
          onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submitShiftNote();
                }
            }}
          className="w-full bg-white border border-gray-300 rounded-lg p-3 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 resize-none h-64"
          placeholder="Write handover summary and press Enter to record..."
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
  );
}
