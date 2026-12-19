import { Action, ActionPanel, Icon, List, Toast, showToast } from "@raycast/api";
import { api, errorMessage } from "./api";
import { useMihomoQuery } from "./use-mihomo-query";

interface Proxy {
  name: string;
  type: string;
  now?: string;
  all?: string[];
  hidden?: boolean;
  fixed?: string;
  extra?: { delay?: number };
}

interface ProxiesResponse {
  proxies: Record<string, Proxy>;
}

const GROUP_TYPES = new Set(["selector", "urltest", "fallback", "loadbalance", "relay", "smart"]);
const SELECTABLE_TYPES = new Set(["selector", "urltest", "fallback"]);

function isGroupType(type: string): boolean {
  return GROUP_TYPES.has(type.toLowerCase());
}

function NodeList({ group }: { group: Proxy }) {
  // Mihomo returns the proxy object itself for /proxies/{name}, not a { proxies } map.
  const { data, error, isLoading, revalidate } = useMihomoQuery(
    `proxy:${group.name}`,
    (signal) => api<Proxy>(`/proxies/${encodeURIComponent(group.name)}`, { signal }),
    2000,
  );
  const nodes = (data ? data.all : group.all) ?? [];
  const current = data ? data.now : group.now;
  const type = ((data ? data.type : group.type) ?? "").toLowerCase();
  const selectable = SELECTABLE_TYPES.has(type);
  const fixed = data ? data.fixed : group.fixed;
  const canReset = selectable && type !== "selector" && typeof fixed === "string" && fixed.length > 0;

  const select = async (node: string) => {
    if (!selectable) return;
    if (node === current) {
      await showToast({ style: Toast.Style.Success, title: "Already selected", message: node });
      return;
    }
    try {
      await api(`/proxies/${encodeURIComponent(group.name)}`, {
        method: "PUT",
        body: JSON.stringify({ name: node }),
      });
      await showToast({ style: Toast.Style.Success, title: `Switched to ${node}` });
      revalidate();
    } catch (e) {
      await showToast({ style: Toast.Style.Failure, title: "Switch failed", message: errorMessage(e) });
    }
  };

  const clearFixed = async () => {
    try {
      await api(`/proxies/${encodeURIComponent(group.name)}`, { method: "DELETE" });
      await showToast({ style: Toast.Style.Success, title: "Automatic selection enabled" });
      revalidate();
    } catch (e) {
      await showToast({ style: Toast.Style.Failure, title: "Reset failed", message: errorMessage(e) });
    }
  };

  return (
    <List searchBarPlaceholder={`Search nodes in ${group.name}...`} isLoading={isLoading && !data}>
      {error ? (
        <List.EmptyView icon={Icon.Warning} title="Failed to load group" description={error.message} />
      ) : nodes.length === 0 ? (
        <List.EmptyView icon={Icon.Globe} title="No nodes in this group" />
      ) : (
        <>
          {canReset ? (
            <List.Item
              key="__auto__"
              title="Auto (clear fixed node)"
              subtitle={`Currently fixed to ${fixed}`}
              icon={Icon.ArrowRight}
              actions={
                <ActionPanel>
                  <Action title="Use Automatic Selection" icon={Icon.Star} onAction={clearFixed} />
                </ActionPanel>
              }
            />
          ) : null}
          {nodes.map((node) => (
            <List.Item
              key={node}
              title={node}
              icon={node === current ? Icon.Checkmark : Icon.Circle}
              accessories={node === current ? [{ text: "current", icon: Icon.Star }] : []}
              actions={
                <ActionPanel>
                  {selectable ? (
                    <Action title="Select Node" icon={Icon.Checkmark} onAction={() => select(node)} />
                  ) : null}
                  <Action.CopyToClipboard title="Copy Node Name" content={node} />
                </ActionPanel>
              }
            />
          ))}
        </>
      )}
    </List>
  );
}

export default function ProxyGroups() {
  const { data, error, isLoading } = useMihomoQuery(
    "proxies",
    (signal) => api<ProxiesResponse>("/proxies", { signal }),
    2000,
  );

  const groups = Object.values(data?.proxies ?? {}).filter((p) => isGroupType(p.type) && !p.hidden);

  return (
    <List searchBarPlaceholder="Search proxy groups..." isLoading={isLoading && !data}>
      {error ? (
        <List.EmptyView icon={Icon.Warning} title="Failed to reach Mihomo" description={error.message} />
      ) : !data ? (
        <List.EmptyView icon={Icon.Globe} title="Loading proxy groups..." />
      ) : groups.length === 0 ? (
        <List.EmptyView icon={Icon.Globe} title="No proxy groups found — is Mihomo running?" />
      ) : (
        groups.map((g) => (
          <List.Item
            key={g.name}
            title={g.name}
            subtitle={g.now ?? "no node selected"}
            icon={g.type.toLowerCase() === "selector" ? Icon.Circle : Icon.Dot}
            accessories={[{ text: g.type }]}
            actions={
              <ActionPanel>
                <Action.Push title="Select Node" icon={Icon.ArrowRight} target={<NodeList group={g} />} />
                <Action.CopyToClipboard title="Copy Group Name" content={g.name} />
              </ActionPanel>
            }
          />
        ))
      )}
    </List>
  );
}
