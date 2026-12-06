export const cardAudioType = "application/x-soundthing-card";

export function carriesAudio(data: DataTransfer) {
  return data.types.includes(cardAudioType) || data.types.includes("Files");
}
