# NeuroSense Clinic Dashboard

## Project description

NeuroSense (just a name I came up with) is a Dockerized prototype dashboard for clinical patient monitoring in an epilepsy ward setting. The system combines live camera streams, live vital-sign values, event marking, shift notes, and PDF export into a browser-based dashboard.

The prototype is intended as a third-screen support interface. It does not replace the existing clinical EEG/video systems. Instead, it provides an additional interface for viewing relevant camera streams, checking selected sensor values, and recording manual observations for later review.

## Main features

- Live monitoring dashboard with three camera feeds.
- Direct WebRTC stream URLs served through the backend.
- Live vital-sign display for heart rate, SpO₂, and temperature.
- Backend integration with an external InfluxDB instance.
- WebSocket endpoint for pushing latest vitals to the frontend.
- Manual event marking and quick note logging.
- Logs/history tab with shift notes and search.
- PDF export of patient summary, shift notes, and event log.
- Docker Compose setup for running frontend and backend together.

## Repository structure

```
CLINIC/
  backend/
    server.js
    webrtc-stream.js
    package.json
    package-lock.json
    Dockerfile
    .env
    README.md
    legacy-unused/
      dummy-influx-writer.js
      mediamtx.yml

  frontend/
    src/
      App.js
      index.js
      styles.css
      components/
        PatientVideoStream.jsx
        DashboardComponents.jsx
      tabs/
        MonitorTab.jsx
        VitalsTab.jsx
        LogsTab.jsx
      utils/
        legacyUnusedHelpers
      VitalsLive.jsx
    package.json
    package-lock.json
    Dockerfile
    README.md
    public/
      index.html
    node_modules/

  docs/
    ARCHITECTURE.md
    REPRODUCIBILITY.md
    CODE_DOCUMENTATION_GUIDE.md

  docker-compose.yml
  README.md
```

## Runtime architecture

```
External InfluxDB
        ↓
backend/server.js
        ↓
REST API + WebSocket
        ↓
React frontend dashboard
```

The frontend does not connect to InfluxDB directly. It receives stream metadata, latest vitals, and live updates from the backend.

## External resources

The active setup requires access to an external InfluxDB instance provided by the project collaborator.

Required connection values:

```env
PORT=4000
INFLUX_URL=<external InfluxDB URL>
INFLUX_TOKEN=<read token>
INFLUX_ORG=UKB
INFLUX_BUCKET=measurements
PATIENT_ID=patient_001
```

The active setup also expects valid WebRTC stream URLs in:

```
backend/webrtc-stream.js
```

## Installation

### Prerequisites

- Docker
- Docker Compose
- Git
- Access to the required clinical/network environment for the external InfluxDB
- Access to the direct WebRTC camera stream URLs

### Clone repository

```bash
git clone <repository-url>
cd Clinic
```

### Create backend environment file

```bash
cp backend/.env.example backend/.env
```

Then fill in the values provided by the collaborator.

## Deployment with Docker

Run from the repository root:

```bash
docker compose build --no-cache
docker compose up
```

The services should be available at:

```text
Frontend: http://localhost:3000
Backend:  http://localhost:4001
```

The backend container listens internally on `PORT=4000`; Docker maps it to host port `4001`.

## Minimal working example

1. Start the system with Docker Compose.
2. Open the frontend in a browser.
3. Confirm that the Monitor tab loads camera tiles.
4. Confirm that `/health` returns a valid backend response.
5. Confirm that `/api/latest/patient_001` returns latest vitals when connected to the required network.
6. Confirm that the Vitals tab updates with latest values.
7. Create a manual event in the Monitor tab.
8. Open the Logs tab and confirm that the event appears.
9. Export the PDF report from the Logs tab.

Backend health check:

```bash
curl http://localhost:4001/health
```

Latest vitals check:

```bash
curl http://localhost:4001/api/latest/patient_001
```

## Usage instructions

### Monitor tab

The Monitor tab shows camera streams and a compact patient status sidebar. It is used for live monitoring and quick manual event marking.

### Vitals tab

The Vitals tab shows heart rate, SpO₂, temperature, trend charts, sensor trust indicators, recent events, and a marker modal for timestamped clinical observations.

### Logs tab

The Logs tab contains patient history, shift notes, searchable event logs, and PDF export.

## Reproducibility

The repository is Dockerized. The main reproducibility path is:

```bash
docker compose build --no-cache
docker compose up
```

Dependencies are pinned through:

```text
backend/package-lock.json
frontend/package-lock.json
```

The active system does not require committing InfluxDB runtime folders. Runtime folders such as `influx/`, `clinic-realtime/influx/`, and `legacy-unused/` are excluded from Git because they may contain database state, generated data, or credentials.

## Known limitations

- The backend query assumes the external InfluxDB schema matches the expected measurement, tag, and field names.
- Direct WebRTC stream URLs must be configured correctly in `backend/webrtc-stream.js`.
- The system requires access to the network where the external InfluxDB is reachable.