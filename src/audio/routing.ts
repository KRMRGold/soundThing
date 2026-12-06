export const filterTypes = ["lowpass", "highpass", "bandpass"] as const;
export const minCutoff = 20;
export const maxCutoff = 20_000;
export const maxResonance = 20;

export type FilterSettings = {
  type: typeof filterTypes[number];
  cutoff: number;
  resonance: number;
  bypass: boolean;
};

export const defaultFilter: FilterSettings = { type: "lowpass", cutoff: 1_200, resonance: 0.7, bypass: false };

export type StoredFilter = {
  id: string;
  name: string;
  position: { x: number; y: number };
  settings: FilterSettings;
};

export type AudioRoute = { soundId: string; filterId: string };
export type RoutingGraph = { filters: StoredFilter[]; routes: AudioRoute[] };

function isFilterSettings(value: unknown): value is FilterSettings {
  if (!value || typeof value !== "object") return false;
  const { type, cutoff, resonance, bypass } = value as Partial<FilterSettings>;
  return type !== undefined && filterTypes.includes(type)
    && typeof cutoff === "number" && cutoff >= minCutoff && cutoff <= maxCutoff
    && typeof resonance === "number" && resonance >= 0.1 && resonance <= maxResonance
    && typeof bypass === "boolean";
}

function isStoredFilter(value: unknown): value is StoredFilter {
  if (!value || typeof value !== "object") return false;
  const { id, name, position, settings } = value as Partial<StoredFilter>;
  return typeof id === "string" && id.length > 0 && typeof name === "string" && name.trim().length > 0
    && !!position && Number.isFinite(position.x) && Number.isFinite(position.y) && isFilterSettings(settings);
}

// A sound has one output. Filters sum their inputs and always feed the master.
export function validateRouting(value: unknown, soundIds: Set<string>, cardIds = soundIds): RoutingGraph {
  if (!value || typeof value !== "object") throw new Error("This project has no valid audio routing.");
  const { filters, routes } = value as Partial<RoutingGraph>;
  if (!Array.isArray(filters) || !filters.every(isStoredFilter) || !Array.isArray(routes)) {
    throw new Error("This project has invalid filter settings or audio routing.");
  }

  const filterIds = new Set<string>();
  for (const filter of filters) {
    if (filterIds.has(filter.id) || cardIds.has(filter.id)) throw new Error("This project contains duplicate card IDs.");
    filterIds.add(filter.id);
  }

  const routed = new Set<string>();
  for (const entry of routes) {
    if (!entry || typeof entry !== "object") throw new Error("This project has an invalid audio connection.");
    const { soundId, filterId } = entry;
    if (!soundIds.has(soundId) || !filterIds.has(filterId) || routed.has(soundId)) {
      throw new Error("This project has an invalid audio connection.");
    }
    routed.add(soundId);
  }
  return { filters, routes };
}
