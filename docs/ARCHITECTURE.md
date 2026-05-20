# Architecture

## System overview

The active system consists of two Docker services:

```
frontend
backend
```

The local InfluxDB service used during early testing has been removed from the active Docker Compose setup. The backend now expects to connect to an external InfluxDB instance using the values from `backend/.env`.

## Active runtime flow

```
Direct WebRTC stream source
        ↓
backend stream configuration
        ↓
frontend Monitor tab

External InfluxDB
        ↓
backend queryLatest()
        ↓
REST API + WebSocket
        ↓
frontend Vitals tab
```

## Frontend responsibility

- Display the dashboard.
- Render the Monitor, Vitals, and Logs tabs.
- Display camera streams.
- Show latest vitals and trend values.
- Support manual event logging.
- Support shift notes.
- Export a PDF report.

## Backend responsibility

- Read environment variables.
- Connect to InfluxDB.
- Query latest vitals.
- Broadcast live vitals over WebSocket.
- Serve stream URL configuration.
- Provide REST endpoints for frontend initialization.

## External dependencies

- External InfluxDB instance.
- Direct WebRTC stream URLs.
- Required network/VPN access for the external data source.
