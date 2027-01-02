import { useSyncExternalStore } from "react";

// The two scenery switches, saved under the same names as the old preview.
export const MOTION = "howlers-motion";
export const WATCHER = "howlers-watcher";

// Choices that could not be saved, or that the device's motion setting just made.
const unsaved = new Map();
const listeners = new Set();
const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");

function read(name) {
  const fallback = name === MOTION ? !reducedMotion?.matches : true;
  if (unsaved.has(name)) return unsaved.get(name);
  try {
    const saved = localStorage.getItem(name);
    return saved === null ? fallback : saved === "true";
  } catch {
    return fallback;
  }
}

function announce() {
  listeners.forEach((listener) => listener());
}

export function setPreference(name, value) {
  try {
    localStorage.setItem(name, String(value));
    unsaved.delete(name);
  } catch {
    // The switches still work with storage blocked.
    unsaved.set(name, value);
  }
  announce();
}

reducedMotion?.addEventListener("change", () => {
  unsaved.set(MOTION, !reducedMotion.matches);
  announce();
});

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePreference(name) {
  return useSyncExternalStore(subscribe, () => read(name));
}
