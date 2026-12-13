"use client";

import { createContext } from "react";

export type RealtimeMessage = {
  type: string;
  payload?: Record<string, unknown>;
  at: string;
};

export type RealtimeContextValue = {
  connected: boolean;
  lastEvent: RealtimeMessage | null;
  seq: number;
  channel: string | null;
  subscribe: (listener: (msg: RealtimeMessage) => void) => () => void;
};

export const RealtimeCtx = createContext<RealtimeContextValue | null>(null);
