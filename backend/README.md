# Backend README

## Purpose

The backend is a Node.js/Express service for the NeuroSense clinic dashboard. It acts as the integration layer between the React frontend, direct WebRTC stream configuration, and the external InfluxDB instance.

## Main files

```
server.js
```

Main backend entry point. It starts the Express server, exposes REST endpoints, connects to InfluxDB, creates the WebSocket server, queries latest vitals, and broadcasts updates to connected frontend clients.

```
webrtc-stream.js
```

Stream configuration file. It defines the camera stream URLs and patient-to-stream mapping used by `/api/streams` and `/api/streams/:patientId`.

```
.env.example
```

Template for required backend environment variables. Copy to `.env` and fill in real values.

## Required environment variables

```env
PORT=4000
INFLUX_URL=http://<influx-host>:8086
INFLUX_TOKEN=<read-token>
INFLUX_ORG=UKB
INFLUX_BUCKET=measurements
PATIENT_ID=patient_001
```

## Install dependencies

```bash
npm install
```

## Run backend locally

```bash
npm run dev
```

## Docker

```bash
docker compose build --no-cache backend
docker compose up backend
```

## API endpoints

- `GET /health`: basic health status.
- `GET /api/streams`: all configured camera stream objects.
- `GET /api/streams/:patientId`: streams associated with a patient.
- `GET /api/latest/:patientId`: latest vitals from InfluxDB for a patient.
- `WS /ws`: WebSocket endpoint used by the frontend for live vitals updates.

## Active data flow

```
External InfluxDB
        ↓
backend queryLatest()
        ↓
REST response and WebSocket broadcast
        ↓
React frontend
```

## Legacy data flow

Earlier prototype versions generated dummy vitals locally, wrote them to a local InfluxDB container, queried them back, and forwarded them to the frontend. This is no longer part of the active runtime and should be kept only in `legacy-unused/` if needed for reference.
