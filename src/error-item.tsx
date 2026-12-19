import { Action, ActionPanel, Icon, List } from "@raycast/api";

export function errorItem(message: string, onRetry: () => void) {
  return (
    <List.Item
      key="__error__"
      icon={Icon.Warning}
      title="Failed to refresh from Mihomo"
      subtitle={message}
      actions={
        <ActionPanel>
          <Action title="Retry" onAction={onRetry} />
        </ActionPanel>
      }
    />
  );
}
