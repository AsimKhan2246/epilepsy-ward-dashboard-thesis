// backend/server.js
import express from "express";
import cors from "cors";
import http from "http";
import dotenv from "dotenv";
import { WebSocketServer } from "ws";
import { InfluxDB, Point } from "@influxdata/influxdb-client";
import { STREAMS, getStream } from "./webrtc-stream.js";

dotenv.config();

const PORT = Number(process.env.PORT || 4000);
const INFLUX_URL = process.env.INFLUX_URL;
const INFLUX_TOKEN = process.env.INFLUX_TOKEN;
const INFLUX_ORG = process.env.INFLUX_ORG;
const INFLUX_BUCKET = process.env.INFLUX_BUCKET;

if (!INFLUX_URL || !INFLUX_TOKEN || !INFLUX_ORG || !INFLUX_BUCKET) {
  console.error("Missing env vars. Check your .env file.");
  process.exit(1);
}

const influx = new InfluxDB({ url: INFLUX_URL, token: INFLUX_TOKEN });
const writeApi = influx.getWriteApi(INFLUX_ORG, INFLUX_BUCKET, "ms");
writeApi.useDefaultTags({ app: "clinic-dashboard" });
const queryApi = influx.getQueryApi(INFLUX_ORG);

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => res.json({ ok: true }));

app.get("/api/streams", (req, res) => {
  res.json(Object.values(STREAMS));
});

app.get("/api/streams/:patientId", (req, res) => {
  const streams = getStream(req.params.patientId);

  if (!streams || streams.length === 0) {
    return res.status(404).json({ error: "No streams found" });
  }

  res.json(streams);
});

const PATIENT_ID = process.env.PATIENT_ID || "patient_001";

// setInterval(async () => {
//   try {
//     const v = generateVitals(PATIENT_ID);
//     await writeVitalsToInflux(v);

//     const latest = await queryLatest(PATIENT_ID);
//     broadcast(latest);
//   } catch (e) {
//     console.error("Loop error:", e);
//   }
// }, 2000);

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

function broadcast(obj) {
  const msg = JSON.stringify(obj);
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(msg);
  }
}

wss.on("connection", (ws) => {
  ws.send(JSON.stringify({ type: "connected", ts: Date.now() }));
});

function randBetween(min, max) {
  return Math.random() * (max - min) + min;
}

function generateVitals(patientId) {
  const temp = Number(randBetween(36.4, 37.8).toFixed(1));
  const spo2 = Math.round(randBetween(93, 100));
  const hr = Math.round(randBetween(55, 115));
  return { patientId, temp, spo2, hr, ts: new Date().toISOString() };
}

async function writeVitalsToInflux(v) {
  const p = new Point("vitals")
    .tag("patientId", v.patientId)
    .floatField("temp", v.temp)
    .intField("spo2", v.spo2)
    .intField("hr", v.hr)
    .timestamp(new Date(v.ts));

  writeApi.writePoint(p);
  await writeApi.flush();
}

async function queryLatest(patientId) {
  const flux = `
    from(bucket: "${INFLUX_BUCKET}")
      |> range(start: -15m)
      |> filter(fn: (r) => r._measurement == "vitals")
      |> filter(fn: (r) => r.patientId == "${patientId}")
      |> filter(fn: (r) => r._field == "temp" or r._field == "spo2" or r._field == "hr")
      |> last()
  `;

  const rows = [];
  await new Promise((resolve, reject) => {
    queryApi.queryRows(flux, {
      next(row, tableMeta) {
        rows.push(tableMeta.toObject(row));
      },
      error(err) {
        reject(err);
      },
      complete() {
        resolve();
      },
    });
  });

  const out = { type: "vitals", patientId, time: null, temp: null, spo2: null, hr: null };
  for (const r of rows) {
    out[r._field] = r._value;
    out.time = r._time;
  }
  return out;
}

const PATIENTS = Object.keys(STREAMS);

// setInterval(async () => {
//   try {
//     const v = generateVitals(PATIENT_ID);
//     await writeVitalsToInflux(v);

//     const latest = await queryLatest(PATIENT_ID);
//     broadcast(latest);
//   } catch (e) {
//     console.error("Loop error:", e);
//   }
// }, 2000);

server.listen(PORT, () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
  console.log(`WebSocket ws://localhost:${PORT}/ws`);
});