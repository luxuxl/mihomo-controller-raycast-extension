import { Cache, LocalStorage, getPreferenceValues } from "@raycast/api";

export interface Preferences {
  apiHost: string;
  apiSecret?: string;
  syncSystemProxy?: boolean;
}

export interface Settings {
  apiHost: string;
  apiSecret: string;
  syncSystemProxy: boolean;
}

const SETTINGS_KEY = "settings";
export const DEFAULT_HOST = "http://127.0.0.1:9090";
export const REQUEST_TIMEOUT_MS = 5000;
export const LONG_REQUEST_TIMEOUT_MS = 25000;

let settingsPromise: Promise<Settings> | undefined;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

async function loadSettings(): Promise<Settings> {
  const p = getPreferenceValues<Preferences>();
  let stored: Record<string, unknown> = {};
  try {
    const raw = await LocalStorage.getItem<string>(SETTINGS_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed)) stored = parsed;
    }
  } catch {
    // fall back to extension preferences
  }
  const host = (nonEmptyString(stored.apiHost) ?? nonEmptyString(p.apiHost) ?? DEFAULT_HOST).replace(/\/+$/, "");
  return {
    apiHost: host || DEFAULT_HOST,
    apiSecret: typeof stored.apiSecret === "string" ? stored.apiSecret : (p.apiSecret ?? ""),
    syncSystemProxy:
      typeof stored.syncSystemProxy === "boolean" ? stored.syncSystemProxy : p.syncSystemProxy !== false,
  };
}

export function getSettings(): Promise<Settings> {
  settingsPromise ??= loadSettings();
  return settingsPromise;
}

export async function saveSettings(settings: Settings): Promise<void> {
  const previous = await getSettings();
  await LocalStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  settingsPromise = Promise.resolve(settings);
  if (previous.apiHost !== settings.apiHost || previous.apiSecret !== settings.apiSecret) {
    for (const namespace of ["mihomo-query", "traffic"]) {
      try {
        new Cache({ namespace }).clear();
      } catch {
        // best-effort cache invalidation
      }
    }
  }
}

export function normalizeApiHost(raw: string): string {
  const host = raw.trim().replace(/\/+$/, "");
  if (!host) return DEFAULT_HOST;
  let parsed: URL;
  try {
    parsed = new URL(host);
  } catch {
    throw new Error("API host must be a valid URL, e.g. http://127.0.0.1:9090");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("API host must start with http:// or https://");
  }
  return host;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

class TimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Request timed out after ${timeoutMs} ms`);
    this.name = "TimeoutError";
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;
  let onExternalAbort: (() => void) | undefined;
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      onExternalAbort = () => controller.abort();
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (externalSignal?.aborted) throw error;
    if (controller.signal.aborted) throw new TimeoutError(timeoutMs);
    throw error;
  } finally {
    clearTimeout(timer);
    if (externalSignal && onExternalAbort) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

function networkErrorDetail(error: unknown): string {
  const message = errorMessage(error);
  const cause = isRecord(error) ? error.cause : undefined;
  const code = isRecord(cause) && typeof cause.code === "string" ? cause.code : undefined;
  if (code && !message.includes(code)) return `${message} (${code})`;
  return message;
}

async function request(
  apiHost: string,
  apiSecret: string,
  path: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string>),
  };
  if (apiSecret) headers.Authorization = `Bearer ${apiSecret}`;
  try {
    return await fetchWithTimeout(`${apiHost}${path}`, { ...init, headers }, timeoutMs);
  } catch (error) {
    if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) throw error;
    throw new Error(`Cannot reach Mihomo at ${apiHost}: ${networkErrorDetail(error)}`);
  }
}

async function httpError(res: Response): Promise<Error> {
  const body = (await res.text().catch(() => "")).trim();
  const detail = body.length > 200 ? `${body.slice(0, 200)}…` : body;
  return new Error(`HTTP ${res.status}${detail ? `: ${detail}` : ""}`);
}

export async function api<T = unknown>(
  path: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const { apiHost, apiSecret } = await getSettings();
  const res = await request(apiHost, apiSecret, path, init, timeoutMs);
  if (!res.ok) throw await httpError(res);
  if (res.status === 204 || res.headers.get("content-length") === "0") return undefined as T;
  return (await res.json()) as T;
}

export async function fetchMihomoVersion(
  apiHost: string,
  apiSecret: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<string> {
  const host = normalizeApiHost(apiHost);
  const res = await request(host, apiSecret, "/version", {}, timeoutMs);
  if (!res.ok) throw await httpError(res);
  const data: unknown = await res.json();
  return isRecord(data) && typeof data.version === "string" ? data.version : "";
}

export function fmtBytes(n: number): string {
  if (!Number.isFinite(n)) return "-";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function fmtSpeed(bps: number): string {
  return `${fmtBytes(bps)}/s`;
}
