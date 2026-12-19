import { Action, ActionPanel, Form, Icon, Toast, showToast } from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_HOST,
  errorMessage,
  fetchMihomoVersion,
  getSettings,
  normalizeApiHost,
  saveSettings,
} from "./api";

export default function Settings() {
  const [apiHost, setApiHost] = useState(DEFAULT_HOST);
  const [apiSecret, setApiSecret] = useState("");
  const [syncSystemProxy, setSyncSystemProxy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    let active = true;
    getSettings()
      .then((s) => {
        if (!active) return;
        setApiHost(s.apiHost);
        setApiSecret(s.apiSecret);
        setSyncSystemProxy(s.syncSystemProxy);
      })
      .catch(async (e) => {
        if (active) {
          await showToast({
            style: Toast.Style.Failure,
            title: "Failed to load settings",
            message: errorMessage(e),
          });
        }
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const save = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const host = normalizeApiHost(apiHost);
      await saveSettings({ apiHost: host, apiSecret: apiSecret.trim(), syncSystemProxy });
      setApiHost(host);
      await showToast({ style: Toast.Style.Success, title: "Settings saved", message: host });
    } catch (e) {
      await showToast({ style: Toast.Style.Failure, title: "Failed to save settings", message: errorMessage(e) });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const testConnection = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const version = await fetchMihomoVersion(apiHost, apiSecret.trim());
      await showToast({
        style: Toast.Style.Success,
        title: "Connected",
        message: `Mihomo ${version}`.trim(),
      });
    } catch (e) {
      await showToast({ style: Toast.Style.Failure, title: "Connection failed", message: errorMessage(e) });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  if (!loaded) {
    return <Form isLoading />;
  }

  return (
    <Form
      isLoading={busy}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Save Settings" icon={Icon.Checkmark} onSubmit={save} />
          <Action title="Test Connection" icon={Icon.Wifi} onAction={testConnection} />
        </ActionPanel>
      }
    >
      <Form.TextField
        id="apiHost"
        title="API Host"
        placeholder={DEFAULT_HOST}
        value={apiHost}
        onChange={setApiHost}
        info="Mihomo external controller URL (http:// or https://)"
      />
      <Form.PasswordField
        id="apiSecret"
        title="API Secret"
        placeholder="optional"
        value={apiSecret}
        onChange={setApiSecret}
      />
      <Form.Checkbox
        id="syncSystemProxy"
        title="Auto Sync System Proxy"
        label="Turn system proxy on when switching to Rule or Global"
        value={syncSystemProxy}
        onChange={setSyncSystemProxy}
        info="Direct mode leaves the system proxy unchanged"
      />
    </Form>
  );
}
