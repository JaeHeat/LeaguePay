import { useState, useEffect, useCallback } from "react";

const STORAGE_KEY = "recentSleeperUsernames";
const MAX_ENTRIES = 5;

export function useRecentUsernames() {
  const [recentUsernames, setRecentUsernames] = useState<string[]>([]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        setRecentUsernames(JSON.parse(stored));
      }
    } catch (e) {}
  }, []);

  const saveUsername = useCallback((username: string) => {
    if (!username.trim()) return;
    const trimmed = username.trim();
    setRecentUsernames((prev) => {
      const filtered = prev.filter((u) => u.toLowerCase() !== trimmed.toLowerCase());
      const updated = [trimmed, ...filtered].slice(0, MAX_ENTRIES);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  }, []);

  const removeUsername = useCallback((username: string) => {
    setRecentUsernames((prev) => {
      const updated = prev.filter((u) => u.toLowerCase() !== username.toLowerCase());
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  }, []);

  return { recentUsernames, saveUsername, removeUsername };
}
