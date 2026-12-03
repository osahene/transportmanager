"use client";

import { useSyncExternalStore } from "react";

export type ThemePreference = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "yos-tm-theme";
const THEME_EVENT = "yos:theme-change";

/**
 * Inline script for <head>: applies the saved theme before first paint so
 * there is never a flash of the wrong theme. Default is "system".
 */
export const themeInitScript = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}")||"system";var d=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

function systemPrefersDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function apply(pref: ThemePreference) {
  const dark = pref === "dark" || (pref === "system" && systemPrefersDark());
  document.documentElement.classList.toggle("dark", dark);
}

export function setThemePreference(pref: ThemePreference) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    /* private mode - still apply for this session */
  }
  apply(pref);
  window.dispatchEvent(new Event(THEME_EVENT));
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => {
    if (readPreference() === "system") apply("system");
    onChange();
  };
  media.addEventListener("change", onSystem);
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    media.removeEventListener("change", onSystem);
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const getSnapshot = () =>
  `${readPreference()}|${document.documentElement.classList.contains("dark") ? "dark" : "light"}`;
const getServerSnapshot = () => "system|light";

/** Current theme preference and the resolved (actually applied) theme. */
export function useTheme() {
  const [preference, resolved] = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot).split("|") as [
    ThemePreference,
    "light" | "dark",
  ];
  return { preference, resolved, isDark: resolved === "dark", setPreference: setThemePreference };
}
