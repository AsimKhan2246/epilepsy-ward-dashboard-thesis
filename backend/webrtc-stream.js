export const STREAMS = {
  cam1: {
    id: "cam1",
    patientId: "p001",
    label: "Main Bed",
    streamUrl: "",
  },
  cam2: {
    id: "cam2",
    patientId: "p001",
    label: "Face Angle",
    streamUrl: "",
  },
  cam3: {
    id: "cam3",
    patientId: "p001",
    label: "Room Wide",
    streamUrl: "",
  },
};

export function getStream(patientId) {
  return Object.values(STREAMS).filter(
    (stream) => stream.patientId === patientId
  );
}
