import { Action, ActionPanel, Icon, List, Toast, showToast } from "@raycast/api";
import { useRef } from "react";
import { api, errorMessage, getSettings } from "./api";
import { setSystemProxy } from "./system-proxy";
import { useMihomoQuery } from "./use-mihomo-query";

interface ConfigsResponse {
  mode: string;
  "mixed-port"?: number;
}

const MODES = [
  { value: "rule", title: "Rule", description: "Route traffic by configured rules" },
  { value: "global", title: "Global", description: "Send all traffic through the selected group" },
  { value: "direct", title: "Direct", description: "Bypass all proxies" },
];

export default function Mode() {
  const busyRef = useRef(false);
  const { data, error, isLoading, revalidate } = useMihomoQuery(
    "configs",
    (signal) => api<ConfigsResponse>("/configs", { signal }),
    2000,
  );
  const current = data?.mode?.toLowerCase();

  const setMode = async (mode: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      // Mihomo silently ignores PUT on /configs; PATCH is the documented method.
      await api("/configs", { method: "PATCH", body: JSON.stringify({ mode }) });
      revalidate();

      if (!(await getSettings()).syncSystemProxy) {
        await showToast({ style: Toast.Style.Success, title: `Mode set to ${mode}` });
        return;
      }

      if (mode === "direct") {
        await showToast({
          style: Toast.Style.Success,
          title: `Mode set to ${mode}`,
          message: "System proxy left unchanged",
        });
        return;
      }

      try {
        const cfg = await api<ConfigsResponse>("/configs");
        const port = cfg["mixed-port"] || 7890;
        const service = await setSystemProxy({ enabled: true, host: "127.0.0.1", port });
        await showToast({
          style: Toast.Style.Success,
          title: `Mode set to ${mode}`,
          message: `System proxy on (${service}, 127.0.0.1:${port})`,
        });
      } catch (e) {
        await showToast({
          style: Toast.Style.Failure,
          title: `Mode set to ${mode}, but system proxy update failed`,
          message: errorMessage(e),
        });
      }
    } catch (e) {
      await showToast({ style: Toast.Style.Failure, title: "Failed to set mode", message: errorMessage(e) });
    } finally {
      busyRef.current = false;
    }
  };

  return (
    <List isLoading={isLoading && !data}>
      {error ? (
        <List.EmptyView icon={Icon.Warning} title="Failed to reach Mihomo" description={error.message} />
      ) : (
        MODES.map((m) => (
          <List.Item
            key={m.value}
            title={m.title}
            subtitle={m.description}
            icon={current === m.value ? Icon.Checkmark : Icon.Circle}
            actions={
              <ActionPanel>
                <Action title={`Use ${m.title} Mode`} icon={Icon.Power} onAction={() => setMode(m.value)} />
              </ActionPanel>
            }
          />
        ))
      )}
    </List>
  );
}
