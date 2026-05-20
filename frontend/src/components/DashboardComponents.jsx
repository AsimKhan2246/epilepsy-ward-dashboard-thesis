import React from "react";
import { AlertCircle, Wifi } from "lucide-react";

/**
 * Joins conditional class names into one className string.
 *
 * @param {...string | false | null | undefined} p Class name values.
 * @returns {string} Space-separated className string.
 */

export function clsx(...p) {
  return p.filter(Boolean).join(" ");
}


function fmtAgo(msAgo) {
  if (msAgo < 1500) return "just now";
  const s = Math.round(msAgo / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return `${m}m ago`;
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

export {
  TabButton,
  IconToggle,
  MiniVital,
  IssueRow,
  Badge,
  KV,
  VitalTileLarge,
  TrendRowExpanded,
  SparklineBehance,
  SensorTrustMini,
};
