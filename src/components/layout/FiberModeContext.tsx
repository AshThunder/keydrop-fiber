"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { FiberMode } from "@/lib/types";

interface FiberModeContextValue {
  mode: FiberMode;
  fnnVersion: string;
  loading: boolean;
  refreshMode: () => Promise<void>;
  setModeFromSnapshot: (mode: FiberMode, version?: string) => void;
}

const FiberModeContext = createContext<FiberModeContextValue>({
  mode: "live-fnn",
  fnnVersion: "v0.10.1",
  loading: true,
  refreshMode: async () => {},
  setModeFromSnapshot: () => {},
});

export function useFiberMode(): FiberModeContextValue {
  return useContext(FiberModeContext);
}

export function FiberModeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<FiberMode>("live-fnn");
  const [fnnVersion, setFnnVersion] = useState("v0.10.1");
  const [loading, setLoading] = useState(true);

  const refreshMode = useCallback(async () => {
    try {
      const res = await fetch("/api/fiber/status", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        mode?: FiberMode;
        nodes?: Array<{ reachable?: boolean; version?: string }>;
      };
      if (data.mode) {
        setMode(data.mode);
      }
      const reachableNode = data.nodes?.find((n) => n.reachable && n.version);
      if (reachableNode?.version) {
        const cleanVer = reachableNode.version.startsWith("v")
          ? reachableNode.version
          : `v${reachableNode.version}`;
        setFnnVersion(cleanVer.split("-")[0]);
      }
    } catch {
      // Preserve last known state if transient network hiccup occurs
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMode();
  }, [refreshMode]);

  const setModeFromSnapshot = useCallback((nextMode: FiberMode, version?: string) => {
    setMode(nextMode);
    if (version) {
      const cleanVer = version.startsWith("v") ? version : `v${version}`;
      setFnnVersion(cleanVer.split("-")[0]);
    }
    setLoading(false);
  }, []);

  const value = useMemo(
    () => ({ mode, fnnVersion, loading, refreshMode, setModeFromSnapshot }),
    [mode, fnnVersion, loading, refreshMode, setModeFromSnapshot]
  );

  return (
    <FiberModeContext.Provider value={value}>
      {children}
    </FiberModeContext.Provider>
  );
}
