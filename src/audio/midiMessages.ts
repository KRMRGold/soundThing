export type MidiNote = {
  channel: number;
  note: number;
  velocity: number;
  type: "on" | "off";
};

export function parseMidiNote(data: Uint8Array): MidiNote | null {
  if (data.length !== 3) return null;
  const [status, note, velocity] = data;
  const command = status >> 4;
  if ((command !== 8 && command !== 9) || note > 127 || velocity > 127) return null;
  return { channel: (status & 15) + 1, note, velocity: velocity / 127, type: command === 9 && velocity > 0 ? "on" : "off" };
}
