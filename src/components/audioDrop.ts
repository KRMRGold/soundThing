export const cardAudioType = "application/x-soundthing-card";
const padAudioType = "application/x-soundthing-pad";

export function dragCardAudio(data: DataTransfer, id: string, pad?: number) {
  data.setData(cardAudioType, id);
  if (pad !== undefined) data.setData(padAudioType, String(pad));
  data.effectAllowed = "copy";
}

export function readDraggedPad(data: DataTransfer) {
  const value = data.getData(padAudioType);
  if (!value) return undefined;
  const pad = Number(value);
  return Number.isInteger(pad) && pad >= 0 ? pad : undefined;
}

export function carriesAudio(data: DataTransfer) {
  return data.types.includes(cardAudioType) || data.types.includes("Files");
}
