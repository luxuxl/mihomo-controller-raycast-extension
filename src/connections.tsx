import { Action, ActionPanel, Icon, List, Toast, showToast } from "@raycast/api";
import { memo, useCallback } from "react";
import { api, errorMessage, fmtBytes, fmtSpeed } from "./api";
import { errorItem } from "./error-item";
import { useMihomoQuery } from "./use-mihomo-query";
import { useTraffic } from "./use-traffic";

interface Connection {
  id: string;
  metadata?: {
    type?: string;
    host?: string;
    port?: number;
    network?: string;
    destinationIP?: string;
    sourceIP?: string;
    processPath?: string;
  } | null;
  download: number;
  upload: number;
  chains?: string[] | null;
  start?: string;
}

interface ConnectionsResponse {
  connections: Connection[] | null;
  downloadTotal: number;
  uploadTotal: number;
}

function titleOf(c: Connection): string {
  const { host, port, destinationIP } = c.metadata ?? {};
  if (host) return port ? `${host}:${port}` : host;
  return destinationIP || c.id;
}

const LiveTraffic = memo(function LiveTraffic({
  downloadTotal,
  uploadTotal,
  onCloseAll,
}: {
  downloadTotal?: number;
  uploadTotal?: number;
  onCloseAll: () => void;
}) {
  const { latest, status } = useTraffic();
  const isLive = status === "live";
  const totalDown = (isLive ? latest?.downTotal : undefined) ?? downloadTotal ?? latest?.downTotal ?? 0;
  const totalUp = (isLive ? latest?.upTotal : undefined) ?? uploadTotal ?? latest?.upTotal ?? 0;
  const title = isLive
    ? `↓ ${fmtSpeed(latest?.down ?? 0)}   ↑ ${fmtSpeed(latest?.up ?? 0)}`
    : status === "connecting..."
      ? "Connecting to traffic stream..."
      : `Traffic unavailable (${status})`;

  return (
    <List.Section title="Live Traffic">
      <List.Item
        key="traffic"
        title={title}
        subtitle={`Total ↓ ${fmtBytes(totalDown)}   ↑ ${fmtBytes(totalUp)}`}
        actions={
          <ActionPanel>
            <Action.CopyToClipboard
              title="Copy Traffic"
              content={`${title} (Total ↓ ${fmtBytes(totalDown)} ↑ ${fmtBytes(totalUp)})`}
            />
            <Action
              title="Close All Connections"
              icon={Icon.XmarkCircle}
              shortcut={{ modifiers: ["cmd", "shift"], key: "x" }}
              onAction={onCloseAll}
            />
          </ActionPanel>
        }
      />
    </List.Section>
  );
});

export default function Connections() {
  const { data, error, isLoading, revalidate } = useMihomoQuery(
    "connections",
    (signal) => api<ConnectionsResponse>("/connections", { signal }),
    2000,
  );

  const close = async (id: string) => {
    try {
      await api(`/connections/${encodeURIComponent(id)}`, { method: "DELETE" });
      revalidate();
    } catch (e) {
      await showToast({ style: Toast.Style.Failure, title: "Close failed", message: errorMessage(e) });
    }
  };

  const closeAll = useCallback(async () => {
    try {
      await api("/connections", { method: "DELETE" });
      await showToast({ style: Toast.Style.Success, title: "Closed all connections" });
      revalidate();
    } catch (e) {
      await showToast({ style: Toast.Style.Failure, title: "Close all failed", message: errorMessage(e) });
    }
  }, [revalidate]);

  if (error && !data) {
    return (
      <List searchBarPlaceholder="Search connections...">
        <List.EmptyView icon={Icon.Warning} title="Failed to reach Mihomo" description={error.message} />
      </List>
    );
  }

  // Mihomo serializes an empty connection list as `null` — defend against it.
  const conns = data?.connections ?? [];

  return (
    <List isLoading={isLoading && !data} searchBarPlaceholder="Search connections...">
      {!data ? (
        <List.EmptyView icon={Icon.Globe} title="Loading connections..." />
      ) : (
        <>
          {error ? <List.Section title="Status">{errorItem(error.message, revalidate)}</List.Section> : null}
          <LiveTraffic
            downloadTotal={data.downloadTotal}
            uploadTotal={data.uploadTotal}
            onCloseAll={closeAll}
          />
          <List.Section title={`Connections (${conns.length})`}>
            {conns.length === 0 ? (
              <List.Item
                key="empty"
                title="No active connections"
                subtitle="Nothing is going through Mihomo right now"
                icon={Icon.Globe}
              />
            ) : (
              conns.map((c) => (
                <List.Item
                  key={c.id}
                  title={titleOf(c)}
                  subtitle={c.chains?.length ? c.chains.join(" → ") : (c.metadata?.type ?? "unknown")}
                  accessories={[{ text: `↓ ${fmtBytes(c.download)}` }, { text: `↑ ${fmtBytes(c.upload)}` }]}
                  actions={
                    <ActionPanel>
                      <Action title="Close Connection" icon={Icon.Xmark} onAction={() => close(c.id)} />
                      <Action
                        title="Close All Connections"
                        icon={Icon.XmarkCircle}
                        shortcut={{ modifiers: ["cmd", "shift"], key: "x" }}
                        onAction={closeAll}
                      />
                      <Action.CopyToClipboard title="Copy Host" content={titleOf(c)} />
                    </ActionPanel>
                  }
                />
              ))
            )}
          </List.Section>
        </>
      )}
    </List>
  );
}
