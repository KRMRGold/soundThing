import type { DrumRackSettings } from "../audio/drumRack";
import type { AudioRegion } from "../audio/sampleEditing";

type SourceReference = { sourceId: string; rack?: DrumRackSettings; parts?: AudioRegion[] };

export function referencedSourceIds(soundThings: readonly SourceReference[]) {
  const ids = new Set<string>();
  for (const thing of soundThings) {
    if (thing.sourceId) ids.add(thing.sourceId);
    for (const part of thing.parts ?? []) if (part?.sourceId) ids.add(part.sourceId);
    for (const sample of Object.values(thing.rack?.samples ?? {})) {
      if (sample?.sourceId) ids.add(sample.sourceId);
    }
  }
  return ids;
}

export function remapSources<T extends SourceReference>(thing: T, ids: ReadonlyMap<string, string>): T {
  return {
    ...thing,
    sourceId: ids.get(thing.sourceId) ?? thing.sourceId,
    ...(thing.parts && { parts: thing.parts.map((part) => ({ ...part, sourceId: ids.get(part.sourceId) ?? part.sourceId })) }),
    ...(thing.rack?.samples && { rack: { ...thing.rack, samples: Object.fromEntries(
      Object.entries(thing.rack.samples).map(([index, sample]) => [index, { ...sample, sourceId: ids.get(sample.sourceId) ?? sample.sourceId }]),
    ) } }),
  };
}

export function unreferencedSourceIds(
  sourceIds: string[],
  workspaces: ReadonlyArray<ReadonlyArray<SourceReference>>,
): string[] {
  const referenced = new Set<string>();
  for (const soundThings of workspaces) {
    for (const sourceId of referencedSourceIds(soundThings)) referenced.add(sourceId);
  }
  return sourceIds.filter((id) => !referenced.has(id));
}
