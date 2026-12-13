"use client";

import { useEffect, useState } from "react";

const KEY = "dg_low_data";

function readLowData(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function writeLowData(on: boolean) {
  try {
    window.localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* ignore storage restrictions in private/embedded browsing */
  }
}

/** Low-data mode: skip heavy media, autoplay, and large backgrounds */
export function useLowData() {
  const [lowData, setLowData] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setLowData(readLowData());
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function toggle(on?: boolean) {
    const next = on ?? !lowData;
    setLowData(next);
    writeLowData(next);
    document.documentElement.classList.toggle("low-data", next);
  }

  useEffect(() => {
    document.documentElement.classList.toggle("low-data", lowData);
  }, [lowData]);

  return { lowData, toggle, setLowData: toggle };
}
