"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const CHECK_EVERY_MS = 10_000;
const CHECK_TIMEOUT_MS = 5_000;

// A static file the middleware skips, so it answers whenever the site can be
// reached at all.
async function reachesSite(): Promise<boolean> {
  try {
    const response = await fetch("/robots.txt", {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}

// Whether the site can be reached (026-offline-editing/plan.md §4). The
// browser only knows about its own network, so a request that fails should
// call `check`, which finds out and returns the answer.
export function useConnection() {
  const [offline, setOffline] = useState(false);
  // Counts checks and "offline" events, so an answer that something newer has
  // overtaken is ignored.
  const latestRef = useRef(0);

  const check = useCallback(async () => {
    const mine = ++latestRef.current;
    const reached = await reachesSite();
    if (mine === latestRef.current) setOffline(!reached);
    return reached;
  }, []);

  useEffect(() => {
    function goOffline() {
      latestRef.current += 1;
      setOffline(true);
    }
    if (!navigator.onLine) goOffline();
    window.addEventListener("offline", goOffline);
    return () => window.removeEventListener("offline", goOffline);
  }, []);

  useEffect(() => {
    if (!offline) return;
    function onVisible() {
      if (document.visibilityState === "visible") void check();
    }
    const interval = setInterval(check, CHECK_EVERY_MS);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [offline, check]);

  return { offline, check };
}
