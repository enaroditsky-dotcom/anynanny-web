import {
  defaultParentSearchFilters,
  normalizeParentSearchFilters,
  type ParentSearchFilters
} from "@/lib/sitter/parent-search-filters";
import {
  PARENT_SEARCH_PAST_DATETIME_MESSAGE,
  validateParentSearchCriteria
} from "@/lib/sitter/parent-search-validation";

const STORAGE_PREFIX = "anynanny_parent_search_v1:";

export type ParentSearchMemoryStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export function parentSearchMemoryKey(userId: string): string | null {
  const id = userId.trim();
  if (!id) return null;
  return `${STORAGE_PREFIX}${id}`;
}

export function parentSearchFiltersEqual(left: ParentSearchFilters, right: ParentSearchFilters): boolean {
  return JSON.stringify(normalizeParentSearchFilters(left)) === JSON.stringify(normalizeParentSearchFilters(right));
}

/** Drop a stored window that is no longer in the future. Other filters stay. */
export function parentSearchMemoryWithoutPastPeriod(
  filters: ParentSearchFilters,
  now: Date = new Date()
): ParentSearchFilters {
  const safe = normalizeParentSearchFilters(filters);
  const criteria = validateParentSearchCriteria(safe, now);
  if (criteria.ok || criteria.error !== PARENT_SEARCH_PAST_DATETIME_MESSAGE) return safe;
  return normalizeParentSearchFilters({
    ...safe,
    searchDate: "",
    searchEndDate: "",
    searchStartHour: "",
    searchStartMinute: "",
    searchEndHour: "",
    searchEndMinute: ""
  });
}

function storageOr(storage?: ParentSearchMemoryStorage | null): ParentSearchMemoryStorage | null {
  if (storage) return storage;
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readParentSearchMemory(
  userId: string,
  now: Date = new Date(),
  storage?: ParentSearchMemoryStorage | null
): ParentSearchFilters | null {
  const key = parentSearchMemoryKey(userId);
  const store = storageOr(storage);
  if (!key || !store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ParentSearchFilters>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parentSearchMemoryWithoutPastPeriod(normalizeParentSearchFilters(parsed), now);
  } catch {
    return null;
  }
}

export function writeParentSearchMemory(
  userId: string,
  filters: ParentSearchFilters,
  storage?: ParentSearchMemoryStorage | null
): void {
  const key = parentSearchMemoryKey(userId);
  const store = storageOr(storage);
  if (!key || !store) return;
  try {
    store.setItem(key, JSON.stringify(normalizeParentSearchFilters(filters)));
  } catch {
    return;
  }
}

export function clearParentSearchMemory(userId: string, storage?: ParentSearchMemoryStorage | null): void {
  const key = parentSearchMemoryKey(userId);
  const store = storageOr(storage);
  if (!key || !store) return;
  try {
    store.removeItem(key);
  } catch {
    return;
  }
}

export function emptyParentSearchMemory(): ParentSearchFilters {
  return defaultParentSearchFilters();
}
