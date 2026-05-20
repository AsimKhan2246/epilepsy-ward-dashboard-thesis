# Frontend README

## Purpose

The frontend is a React dashboard for the NeuroSense clinical monitoring prototype. It displays live video streams, selected patient vitals, event logs, shift notes, and PDF export functionality.

## Main files

- `src/index.js`: React entry point.
- `src/App.js`: Main controller component.
- `src/tabs/MonitorTab.jsx`: Monitor tab UI.
- `src/tabs/VitalsTab.jsx`: Vitals tab UI.
- `src/tabs/LogsTab.jsx`: Logs/history tab UI.
- `src/components/PatientVideoStream.jsx`: Reusable video stream tile.
- `src/components/DashboardComponents.jsx`: Shared UI components.
- `src/styles.css`: Global dashboard styling.

## Install dependencies

```bash
npm install
```

## Start frontend locally

```bash
npm start
```

## Build frontend

```bash
npm run build
```

## Docker

```bash
docker compose build --no-cache frontend
docker compose up frontend
```

## Backend dependency

The frontend expects the backend at:

```
http://localhost:4001
```

Expected backend endpoints:

```
GET /health
GET /api/streams
GET /api/streams/:patientId
GET /api/latest/:patientId
WS  /ws
```

The frontend does not connect to InfluxDB directly. All InfluxDB access must go through the backend.
