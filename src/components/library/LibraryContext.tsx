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

const STORAGE_KEY = "keydrop_library_v1";

export interface SavedLibraryItem {
  id: string; // `${dropId}` or `${dropId}:${chapterId}`
  dropId: string;
  chapterId?: string;
  title: string;
  chapterTitle?: string;
  creatorName: string;
  coverImage: string;
  mimeType: string;
  originalFileName: string;
  priceUsd: number;
  priceCkb: number;
  paymentHash: string;
  paymentPreimage: string;
  ciphertextUrl: string;
  mode: FiberMode;
  latencyMs: number;
  unlockedAt: string;
}

interface LibraryContextValue {
  items: SavedLibraryItem[];
  isOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  saveItem: (item: SavedLibraryItem) => void;
  getItem: (dropId: string, chapterId?: string) => SavedLibraryItem | undefined;
  removeItem: (id: string) => void;
  clearLibrary: () => void;
}

const LibraryContext = createContext<LibraryContextValue>({
  items: [],
  isOpen: false,
  openDrawer: () => {},
  closeDrawer: () => {},
  saveItem: () => {},
  getItem: () => undefined,
  removeItem: () => {},
  clearLibrary: () => {},
});

export function useLibrary(): LibraryContextValue {
  return useContext(LibraryContext);
}

export function buildLibraryItemId(dropId: string, chapterId?: string): string {
  return chapterId ? `${dropId}:${chapterId}` : dropId;
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<SavedLibraryItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  // Hydrate saved library items strictly on client after mount (zero SSR mismatch)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setItems(parsed as SavedLibraryItem[]);
      }
    } catch {
      // Ignore corrupt or unavailable localStorage
    }
  }, []);

  const persist = useCallback((next: SavedLibraryItem[]) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota / privacy mode storage errors
    }
  }, []);

  const saveItem = useCallback(
    (item: SavedLibraryItem) => {
      setItems((prev) => {
        const filtered = prev.filter((existing) => existing.id !== item.id);
        const next = [item, ...filtered].slice(0, 50);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const removeItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== id);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const clearLibrary = useCallback(() => {
    setItems([]);
    persist([]);
  }, [persist]);

  const getItem = useCallback(
    (dropId: string, chapterId?: string) => {
      const targetId = buildLibraryItemId(dropId, chapterId);
      return items.find((item) => item.id === targetId);
    },
    [items]
  );

  const openDrawer = useCallback(() => setIsOpen(true), []);
  const closeDrawer = useCallback(() => setIsOpen(false), []);

  const value = useMemo<LibraryContextValue>(
    () => ({
      items,
      isOpen,
      openDrawer,
      closeDrawer,
      saveItem,
      getItem,
      removeItem,
      clearLibrary,
    }),
    [items, isOpen, openDrawer, closeDrawer, saveItem, getItem, removeItem, clearLibrary]
  );

  return (
    <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
  );
}
