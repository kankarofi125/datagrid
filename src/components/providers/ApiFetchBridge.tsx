"use client";

import { resolveClientApiUrl } from "@/lib/api-client";

const PATCHED_FLAG = "__ipApiFetchBridgeInstalled";

function installApiFetchBridge() {
  if (typeof window === "undefined") return;
  const w = window as unknown as Record<string, unknown>;
  if (w[PATCHED_FLAG]) return;

  const nativeFetch = window.fetch.bind(window);

  window.fetch = function ipFetch(
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> {
    if (typeof input === "string" && input.startsWith("/api/")) {
      const resolved = resolveClientApiUrl(input);
      if (resolved.crossOrigin) {
        const nextInit: RequestInit = {
          ...init,
          credentials:
            !init?.credentials || init.credentials === "same-origin"
              ? "include"
              : init.credentials,
        };
        return nativeFetch(resolved.url, nextInit);
      }
    }
    return nativeFetch(input, init);
  };

  w[PATCHED_FLAG] = true;
}

// Install eagerly at module load so even initial effects route to the API host (api.datagrid-ng.com in production).
installApiFetchBridge();

export function ApiFetchBridge() {
  installApiFetchBridge();
  return null;
}
