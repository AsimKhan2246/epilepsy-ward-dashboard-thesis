import React from "react";

export default function PatientVideoStream({
  label,
  streamUrl,
  isMain = false,
  onClick,
}) {
  return (
    <button
      type="button"
      className={`videoTile ${isMain ? "videoTileMain" : ""}`}
      onClick={onClick}
      style={{ padding: 0, cursor: onClick ? "pointer" : "default" }}
    >
      <div className="videoLabel">{label}</div>

      <iframe
        title={label}
        src={streamUrl}
        scrolling="no"
        allow="autoplay; fullscreen"
        style={{
          width: "100%",
          height: "100%",
          border: "none",
          display: "block",
        }}
      />
    </button>
  );
}