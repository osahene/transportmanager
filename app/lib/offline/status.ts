"use client";

import { useSyncExternalStore } from "react";

export type OutboxSummary = {
  id: string;
  label: string;
  method: string;
  url: string;
  createdAt: number;
  attempts: number;
  error?: string;
  failed?: boolean;
};

export type NetworkState = {
  /** Browser reports a network connection. */
  online: boolean;
  /** The API server answered the last request we sent. */
  reachable: boolean;
  /** Oldest cached response currently on screen (ms epoch), if any. */
  showingCachedSince: number | null;
  syncing: boolean;
  lastSyncAt: number | null;
  outbox: OutboxSummary[];
};

let state: NetworkState = {
  online: true,
  reachable: true,
  showingCachedSince: null,
  syncing: false,
  lastSyncAt: null,
  outbox: [],
};

const listeners = new Set<() => void>();

export function getNetworkState() {
  return state;
}

export function setNetworkState(patch: Partial<NetworkState>) {
  const next = { ...state, ...patch };
  const changed = (Object.keys(patch) as (keyof NetworkState)[]).some((k) => next[k] !== state[k]);
  if (!changed) return;
  state = next;
  listeners.forEach((l) => l());
}

export function markReachable() {
  setNetworkState({ reachable: true, online: true, showingCachedSince: null });
}

export function markUnreachable() {
  setNetworkState({ reachable: false });
}

export function noteServedFromCache(savedAt: number) {
  const current = state.showingCachedSince;
  setNetworkState({ showingCachedSince: current ? Math.min(current, savedAt) : savedAt });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const serverState: NetworkState = { ...state };

export function useNetworkState() {
  return useSyncExternalStore(subscribe, getNetworkState, () => serverState);
}

/** True when we can't reach the API, for whatever reason. */
export const isOffline = (s: NetworkState) => !s.online || !s.reachable;
