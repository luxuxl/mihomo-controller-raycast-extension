import { readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseDocument } from "yaml";
import { api, LONG_REQUEST_TIMEOUT_MS } from "./api";

export const MIHOMO_CONFIG_PATH =
  process.env.MIHOMO_CONFIG_PATH || path.join(os.homedir(), ".config", "mihomo", "config.yaml");

export interface SubscriptionProvider {
  name: string;
  url: string;
  type?: string;
  interval?: number;
  path?: string;
}

interface MihomoConfig {
  "proxy-providers"?: Record<string, Partial<SubscriptionProvider>>;
  mode?: string;
}

function parseConfig(text: string) {
  const doc = parseDocument(text);
  if (doc.errors.length > 0) {
    throw new Error(`Failed to parse ${MIHOMO_CONFIG_PATH}: ${doc.errors[0].message}`);
  }
  return doc;
}

export async function getSubscriptionProviders(): Promise<SubscriptionProvider[]> {
  const text = await readFile(MIHOMO_CONFIG_PATH, "utf8");
  const data = parseConfig(text).toJS() as MihomoConfig;
  const providers = data["proxy-providers"] ?? {};
  return Object.entries(providers)
    .filter(([, p]) => p && typeof p.url === "string")
    .map(([name, p]) => ({
      name,
      url: p.url as string,
      type: p.type,
      interval: p.interval,
      path: p.path,
    }));
}

export async function saveSubscriptionUrl(name: string, rawUrl: string): Promise<void> {
  const url = rawUrl.trim();
  if (!url) throw new Error("Subscription URL is required");
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid subscription URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Subscription URL must start with http:// or https://");
  }

  const before = await readFile(MIHOMO_CONFIG_PATH, "utf8");
  const doc = parseConfig(before);
  const data = doc.toJS() as MihomoConfig;
  if (typeof data["proxy-providers"]?.[name]?.url !== "string") {
    throw new Error(`Subscription provider "${name}" not found in config`);
  }
  doc.setIn(["proxy-providers", name, "url"], url);
  await writeFile(MIHOMO_CONFIG_PATH, doc.toString({ lineWidth: 0 }), "utf8");

  let previousMode: string | undefined;
  try {
    previousMode = (await api<MihomoConfig>("/configs")).mode;
  } catch {
    // mode restoration is best-effort
  }

  try {
    await api(
      "/configs?force=true",
      { method: "PUT", body: JSON.stringify({ path: MIHOMO_CONFIG_PATH }) },
      LONG_REQUEST_TIMEOUT_MS,
    );
    await api(`/providers/proxies/${encodeURIComponent(name)}`, { method: "PUT" }, LONG_REQUEST_TIMEOUT_MS);
    if (previousMode) {
      await api("/configs", { method: "PATCH", body: JSON.stringify({ mode: previousMode }) });
    }
  } catch (e) {
    await writeFile(MIHOMO_CONFIG_PATH, before, "utf8").catch(() => {});
    await api(
      "/configs?force=true",
      { method: "PUT", body: JSON.stringify({ path: MIHOMO_CONFIG_PATH }) },
      LONG_REQUEST_TIMEOUT_MS,
    ).catch(() => {});
    if (previousMode) {
      await api("/configs", { method: "PATCH", body: JSON.stringify({ mode: previousMode }) }).catch(() => {});
    }
    throw e;
  }
}
