# Code Documentation Guide

Use JSDoc-style comments for JavaScript and React code. These are compatible with common JavaScript documentation tooling and serve the same purpose as structured Doxygen-style comments.

## Function comment template

```js
/**
 * Briefly describe the purpose of the function.
 *
 * @param {string} patientId - Patient identifier used for filtering data.
 * @returns {Promise<object>} Latest vital-sign object for the patient.
 *
 * @remarks
 * Assumptions:
 * - The InfluxDB bucket is reachable.
 * - The measurement and field names match the configured query.
 *
 * Limitations:
 * - Returns null fields if no recent values are found.
 */
async function queryLatest(patientId) {
  // ...
}
```

## React component comment template

```jsx
/**
 * Renders the Vitals tab of the monitoring dashboard.
 *
 * @param {object} props - Component props.
 * @param {object} props.patient - Current patient metadata.
 * @param {object} props.vitals - Latest vital values.
 * @param {object} props.sensorStatus - Sensor connection/trust state.
 * @returns {JSX.Element} Vitals dashboard tab.
 *
 * @remarks
 * This component is presentational. It receives state from App.js and should not
 * directly query the backend or InfluxDB.
 */
export default function VitalsTab(props) {
  // ...
}
```

## Files that should receive documentation comments first

1. `backend/server.js`
   - `queryLatest`
   - `broadcast`
   - REST route handlers
   - WebSocket setup
2. `backend/webrtc-stream.js`
   - stream configuration purpose
   - `getStream`
3. `frontend/src/App.js`
   - root component purpose
   - state ownership
   - event/log helper functions
   - PDF export function
4. `frontend/src/tabs/*.jsx`
   - each tab component
5. `frontend/src/components/*.jsx`
   - reusable components

## Documentation focus

Every important function/component should explain:

- Purpose and functionality.
- Input parameters.
- Return value.
- Assumptions.
- Limitations.
