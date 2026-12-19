import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { api } from "./api";
import { useMihomoQuery } from "./use-mihomo-query";

interface Rule {
  index: number;
  type: string;
  payload: string;
  proxy: string;
  size?: number;
  extra?: {
    disabled?: boolean;
    hitCount?: number;
    hitAt?: string;
    missCount?: number;
    missAt?: string;
  };
}

interface RulesResponse {
  rules: Rule[];
}

export default function Rules() {
  const { data, error, isLoading } = useMihomoQuery(
    "rules",
    (signal) => api<RulesResponse>("/rules", { signal }),
    5000,
  );
  const rules = data?.rules ?? [];

  return (
    <List
      searchBarPlaceholder="Search rules (type, payload, target)..."
      isLoading={isLoading && !data}
    >
      {error ? (
        <List.EmptyView icon={Icon.Warning} title="Failed to reach Mihomo" description={error.message} />
      ) : !data ? (
        <List.EmptyView icon={Icon.Globe} title="Loading rules..." />
      ) : rules.length === 0 ? (
        <List.EmptyView icon={Icon.Globe} title="No rules found" />
      ) : (
        <List.Section title={`Rules (${rules.length})`}>
          {rules.map((r) => (
            <List.Item
              key={r.index}
              title={r.payload || "(empty)"}
              subtitle={`${r.type} → ${r.proxy}`}
              keywords={[r.type, r.payload, r.proxy, String(r.index)]}
              accessories={[
                { text: `#${r.index}` },
                r.extra?.disabled
                  ? { text: "disabled", icon: Icon.XmarkCircle }
                  : { text: `${r.extra?.hitCount ?? 0} hits` },
              ]}
              actions={
                <ActionPanel>
                  <Action.CopyToClipboard title="Copy Payload" content={r.payload} />
                  <Action.CopyToClipboard title="Copy Target" content={r.proxy} />
                  <Action.CopyToClipboard title="Copy Rule" content={`${r.type},${r.payload},${r.proxy}`} />
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      )}
    </List>
  );
}
