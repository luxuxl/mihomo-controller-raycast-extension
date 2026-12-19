import { Action, ActionPanel, Form, Icon, Toast, showToast } from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { errorMessage } from "./api";
import {
  getSubscriptionProviders,
  MIHOMO_CONFIG_PATH,
  saveSubscriptionUrl,
  type SubscriptionProvider,
} from "./subscription-config";

export default function Subscription() {
  const [provider, setProvider] = useState<SubscriptionProvider>();
  const [url, setUrl] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    let active = true;
    getSubscriptionProviders()
      .then((providers) => {
        if (!active) return;
        const first = providers[0];
        if (first) {
          setProvider(first);
          setUrl(first.url);
        }
      })
      .catch((e) => {
        if (active) setLoadError(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const save = async () => {
    if (!provider || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const savedUrl = url.trim();
      await saveSubscriptionUrl(provider.name, savedUrl);
      setUrl(savedUrl);
      setProvider({ ...provider, url: savedUrl });
      await showToast({
        style: Toast.Style.Success,
        title: "Subscription URL saved",
        message: `${provider.name} refreshed`,
      });
    } catch (e) {
      await showToast({
        style: Toast.Style.Failure,
        title: "Failed to update subscription",
        message: errorMessage(e),
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (!loaded) {
    return <Form isLoading />;
  }

  if (loadError) {
    return (
      <Form>
        <Form.Description title="Subscription" text={`Failed to load config: ${loadError}`} />
      </Form>
    );
  }

  if (!provider) {
    return (
      <Form>
        <Form.Description
          title="Subscription"
          text={`No proxy-providers with a URL found in ${MIHOMO_CONFIG_PATH}`}
        />
      </Form>
    );
  }

  return (
    <Form
      isLoading={saving}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Save Subscription URL" icon={Icon.Checkmark} onSubmit={save} />
        </ActionPanel>
      }
    >
      <Form.Description title="Provider" text={provider.name} />
      <Form.TextField
        id="url"
        title="Subscription URL"
        placeholder="https://example.com/subscription"
        value={url}
        onChange={setUrl}
        info="Saved to Mihomo config.yaml, then the config is reloaded and the provider refreshed (may take up to 20s)"
      />
    </Form>
  );
}
