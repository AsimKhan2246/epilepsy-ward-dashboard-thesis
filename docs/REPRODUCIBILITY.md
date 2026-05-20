# Reproducibility Guide

## Goal

This file describes how a third party can set up the environment and reproduce the main dashboard behavior.

## Prerequisites

- Docker and Docker Compose installed.
- Access to the repository.
- Access to the required network for the external InfluxDB.
- Valid `backend/.env` values.

## Setup from clean checkout

```bash
git clone <repository-url>
cd Clinic
cp backend/.env.example backend/.env
```

Fill in `backend/.env` using the values provided by the data owner.

## Build and start

```bash
docker compose build --no-cache
docker compose up
```

## Validate backend

```bash
curl http://localhost:4001/health
```

Expected result:

```json
{"ok":true}
```

## Validate external InfluxDB access

When connected to the required network:

```bash
curl http://localhost:4001/api/latest/patient_001
```

Expected shape:

```json
{
  "type": "vitals",
  "patientId": "patient_001",
  "time": "...",
  "temp": 36.8,
  "spo2": 98,
  "hr": 72
}
```

Exact values depend on the current sensor data in InfluxDB.

## Validate frontend

Open:

```text
http://localhost:3000
```

Check:

1. Monitor tab loads.
2. Camera stream tiles are visible.
3. Vitals tab shows latest values when backend can access InfluxDB.
4. Logs tab accepts event notes.
5. PDF export works.

## Reproducing main thesis demonstration

1. Start Docker Compose.
2. Open the dashboard.
3. Show the Monitor tab with camera feeds.
4. Open the Vitals tab and show live vitals/trends.
5. Log a manual marker or event.
6. Open the Logs tab and verify the event appears.
7. Export the PDF report.

## Dependency reproducibility

Node dependencies are locked by:

```
backend/package-lock.json
frontend/package-lock.json
```

Docker is used as the environment equivalent instead of a Python `environment.yml`.

## Data reproducibility note

The system depends on an external live InfluxDB instance. Live values cannot be reproduced exactly unless the same external database state is available. The reproducibility target is therefore the software setup and dashboard behavior, not identical clinical signal values at a later time.
