export const STREAMS = {
  cam1: {
    id: "cam1",
    patientId: "p001",
    label: "Main Bed",
    streamUrl: "http://10.47.13.47:8889/cam1/",
  },
  cam2: {
    id: "cam2",
    patientId: "p001",
    label: "Face Angle",
    streamUrl: "http://10.47.13.47:8889/cam1/",
  },
  cam3: {
    id: "cam3",
    patientId: "p001",
    label: "Room Wide",
    streamUrl: "http://10.47.13.47:8889/cam1/",
  },
};

export function getStream(patientId) {
  return Object.values(STREAMS).filter(
    (stream) => stream.patientId === patientId
  );
}