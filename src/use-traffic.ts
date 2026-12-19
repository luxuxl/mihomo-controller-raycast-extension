import { Cache } from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import WebSocket from "ws";
import { errorMessage, getSettings } from "./api";

export interface TrafficFrame {
  up: number;
  down: number;
  upTotal?: number;
  downTotal?: number;
}

const trafficCache = new Cache({ namespace: "traffic" });
const CACHE_KEY = "latest";
const FRAME_STALE_MS = 10000;
const HANDSHAKE_TIMEOUT_MS = 5000;
const RECONNECT_BASE_MS = 500;
const RECONNECT_MAX_MS = 5000;

function readCachedFrame(): TrafficFrame | undefined {
  try {
    const raw = trafficCache.get(CACHE_KEY);
    if (!raw) return undefined;
    const frame = JSON.parse(raw) as TrafficFrame;
    return typeof frame.down === "number" && typeof frame.up === "number" ? frame : undefined;
  } catch {
    return undefined;
  }
}

function trafficUrl(apiHost: string, apiSecret: string): string {
  const url = new URL(apiHost);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/traffic`;
  if (apiSecret) url.searchParams.set("secret", apiSecret);
  return url.toString();
}

export function useTraffic() {
  const [latest, setLatest] = useState<TrafficFrame | undefined>(readCachedFrame);
  const [status, setStatus] = useState("connecting...");
  const latestRef = useRef<TrafficFrame | undefined>(latest);
  const frameCount = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let ws: WebSocket | undefined;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let staleTimer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;

    const clearStaleTimer = () => {
      if (staleTimer) {
        clearTimeout(staleTimer);
        staleTimer = undefined;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled || reconnectTimer) return;
      const delay = Math.min(RECONNECT_BASE_MS * 2 ** attempt, RECONNECT_MAX_MS);
      attempt += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = undefined;
        void connect();
      }, delay);
    };

    const armStaleTimer = (socket: WebSocket) => {
      clearStaleTimer();
      staleTimer = setTimeout(() => {
        if (cancelled || ws !== socket) return;
        setStatus("reconnecting...");
        socket.terminate();
      }, FRAME_STALE_MS);
    };

    const connect = async () => {
      if (cancelled) return;
      let apiHost: string;
      let apiSecret: string;
      try {
        ({ apiHost, apiSecret } = await getSettings());
      } catch (error) {
        if (cancelled) return;
        setStatus(`error: ${errorMessage(error)}`);
        scheduleReconnect();
        return;
      }
      if (cancelled) return;

      let url: string;
      try {
        url = trafficUrl(apiHost, apiSecret);
      } catch (error) {
        setStatus(`error: invalid API host (${errorMessage(error)})`);
        scheduleReconnect();
        return;
      }

      let socket: WebSocket;
      try {
        socket = new WebSocket(url, { headers: { Origin: apiHost }, handshakeTimeout: HANDSHAKE_TIMEOUT_MS });
      } catch (error) {
        setStatus(`error: ${errorMessage(error)}`);
        scheduleReconnect();
        return;
      }
      ws = socket;
      let opened = false;
      let lastError: string | undefined;

      socket.on("open", () => {
        if (cancelled || ws !== socket) return;
        opened = true;
        attempt = 0;
        setStatus("live");
        armStaleTimer(socket);
      });
      socket.on("error", (error) => {
        if (cancelled || ws !== socket) return;
        lastError = error.message;
        setStatus(opened ? "reconnecting..." : `error: ${lastError}`);
      });
      socket.on("close", () => {
        clearStaleTimer();
        if (cancelled || ws !== socket) return;
        ws = undefined;
        if (!lastError) setStatus("reconnecting...");
        scheduleReconnect();
      });
      socket.on("message", (buf) => {
        if (cancelled || ws !== socket) return;
        armStaleTimer(socket);
        try {
          const frame = JSON.parse(buf.toString()) as TrafficFrame;
          if (typeof frame.down === "number" && typeof frame.up === "number") {
            const prev = latestRef.current;
            const unchanged =
              prev !== undefined &&
              prev.up === frame.up &&
              prev.down === frame.down &&
              prev.upTotal === frame.upTotal &&
              prev.downTotal === frame.downTotal;
            if (unchanged) return;
            latestRef.current = frame;
            frameCount.current += 1;
            if (frameCount.current === 1 || frameCount.current % 5 === 0) {
              trafficCache.set(CACHE_KEY, JSON.stringify(frame));
            }
            setLatest(frame);
          }
        } catch {
          // ignore malformed frames
        }
      });
    };

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearStaleTimer();
      if (latestRef.current) {
        trafficCache.set(CACHE_KEY, JSON.stringify(latestRef.current));
      }
      if (ws) {
        const socket = ws;
        ws = undefined;
        socket.removeAllListeners();
        socket.on("error", () => {});
        socket.close();
      }
    };
  }, []);

  return { latest, status };
}
