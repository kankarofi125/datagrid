"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRealtimeRefresh } from "@/hooks/useRealtime";

export type NotificationNote = {
  id: string;
  title: string;
  body: string;
  status: string;
  createdAt: string;
};

type NotificationsCtxValue = {
  unread: number;
  items: NotificationNote[];
  loading: boolean;
  error: boolean;
  reload: (showLoading?: boolean) => Promise<void>;
  markAll: () => Promise<void>;
  dismissNote: (note: NotificationNote) => Promise<void>;
};

const NotificationsCtx = createContext<NotificationsCtxValue | null>(null);
const REFRESH_EVENTS = ["tx:delivered", "tx:refunded", "notifications:read", "invalidate"];

const DISMISSED = "dismissed-notes";

/** Alerts swiped away on this device. The server only knows that they were read. */
function dismissed(): string[] {
  try {
    const ids: unknown = JSON.parse(window.localStorage.getItem(DISMISSED) || "[]");
    return Array.isArray(ids) ? ids.map(String) : [];
  } catch {
    return [];
  }
}

function keepDismissed(ids: string[]) {
  try {
    window.localStorage.setItem(DISMISSED, JSON.stringify(ids.slice(-200)));
  } catch {
    /* Private mode: they come back with the next refresh. */
  }
}

/**
 * Single tab-wide notifications store so mounting both mobile & desktop
 * NotificationBell instances never duplicates /api/notifications polls or
 * realtime subscriptions.
 */
export function NotificationsProvider({
  children,
  endpoint = "/api/notifications",
  channel = "me",
}: {
  children: React.ReactNode;
  endpoint?: string;
  channel?: string;
}) {
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<NotificationNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const reload = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok) throw new Error("Unable to load notifications");
      const data = await response.json();
      setUnread(data.unread || 0);
      const gone = new Set(dismissed());
      setItems(((data.notifications || []) as NotificationNote[]).filter((note) => !gone.has(note.id)));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => void reload());
    const id = window.setInterval(() => void reload(), 45000);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(id);
    };
  }, [reload]);

  useRealtimeRefresh(channel, reload, REFRESH_EVENTS);

  const markAll = useCallback(async () => {
    let previousItems: NotificationNote[] = [];
    let previousUnread = 0;
    setItems((current) => {
      previousItems = current;
      return current.map((note) => ({ ...note, status: "READ" }));
    });
    setUnread((current) => {
      previousUnread = current;
      return 0;
    });
    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      if (!response.ok) throw new Error("Unable to mark notifications as read");
    } catch {
      setItems(previousItems);
      setUnread(previousUnread);
      setError(true);
    }
  }, [endpoint]);

  const dismissNote = useCallback(async (note: NotificationNote) => {
    keepDismissed([...dismissed(), note.id]);
    setItems((current) => current.filter((item) => item.id !== note.id));
    if (note.status === "UNREAD") setUnread((count) => Math.max(0, count - 1));

    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: note.id }),
      });
      if (!response.ok) throw new Error("Unable to dismiss notification");
    } catch {
      keepDismissed(dismissed().filter((id) => id !== note.id));
      setItems((current) =>
        [...current, note].sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
        )
      );
      if (note.status === "UNREAD") setUnread((count) => count + 1);
      setError(true);
    }
  }, [endpoint]);

  const value = useMemo(
    () => ({
      unread,
      items,
      loading,
      error,
      reload,
      markAll,
      dismissNote,
    }),
    [unread, items, loading, error, reload, markAll, dismissNote]
  );

  return (
    <NotificationsCtx.Provider value={value}>
      {children}
    </NotificationsCtx.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationsCtx);
  if (!ctx) {
    throw new Error(
      "useNotifications must be used within NotificationsProvider"
    );
  }
  return ctx;
}
