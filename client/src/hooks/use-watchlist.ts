import { useState, useCallback } from "react";

const STORAGE_KEY = "dynasty_watchlist";

export interface WatchlistItem {
  playerName: string;
  position: string;
  addedAt: string;
  initialValue: number;
}

function loadWatchlist(): WatchlistItem[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return JSON.parse(stored);
  } catch {}
  return [];
}

function saveWatchlist(items: WatchlistItem[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export function useWatchlist() {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(loadWatchlist);

  const addToWatchlist = useCallback((player: { name: string; position: string; value: number }) => {
    setWatchlist(prev => {
      if (prev.some(item => item.playerName === player.name)) return prev;
      const next = [...prev, {
        playerName: player.name,
        position: player.position,
        addedAt: new Date().toISOString(),
        initialValue: player.value,
      }];
      saveWatchlist(next);
      return next;
    });
  }, []);

  const removeFromWatchlist = useCallback((playerName: string) => {
    setWatchlist(prev => {
      const next = prev.filter(item => item.playerName !== playerName);
      saveWatchlist(next);
      return next;
    });
  }, []);

  const isWatched = useCallback((playerName: string) => {
    return watchlist.some(item => item.playerName === playerName);
  }, [watchlist]);

  return { watchlist, addToWatchlist, removeFromWatchlist, isWatched };
}
