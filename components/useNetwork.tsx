"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { NetworkView } from "@/lib/network";
import { bridge } from "@/lib/stage/bridge";

export async function api<T>(path: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/${path}`, data === undefined ? { signal } : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), signal,
  });
  const json = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || !json) throw new Error(json?.error ?? "The server did not answer. Check your connection and try again.");
  return json;
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Try again.");

interface NetworkContext { network: NetworkView | null; error: string; show: (network: NetworkView) => void; reload: () => void }
const Context = createContext<NetworkContext | null>(null);

export function NetworkProvider({ children }: { children: ReactNode }) {
  const [network, setNetwork] = useState<NetworkView | null>(null);
  const [error, setError] = useState("");
  const newest = useRef(0);

  const show = useCallback((next: NetworkView) => {
    setError("");
    if (next.version < newest.current) return; // a slower, older answer
    newest.current = next.version;
    setNetwork(next);
    bridge.levels = next.atms.map((a) => a.level);
  }, []);
  const reload = useCallback(() => {
    api<NetworkView>("network").then(show, (e: unknown) => setError(messageOf(e)));
  }, [show]);
  useEffect(reload, [reload]);

  const value = useMemo(() => ({ network, error, show, reload }), [network, error, show, reload]);
  return <Context value={value}>{children}</Context>;
}

export function useNetwork() {
  const context = useContext(Context);
  if (!context) throw new Error("useNetwork needs NetworkProvider");
  return context;
}
