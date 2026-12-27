import { useQuery } from "@tanstack/react-query";

import { api } from "../api/client";
import { type Settings, useSettings, useUpdateSettings } from "../api/queries";
import { QueryStatus } from "../components/QueryStatus";
import { trimZeros } from "../format/money";

/** The global minimum margin a lot's gain must reach to turn green. */
function MarginForm({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  return (
    <form
      className="settings-form"
      onSubmit={(event) => {
        event.preventDefault();
        const margin_pct = new FormData(event.currentTarget).get("margin_pct") as string;
        update.mutate({ margin_pct });
      }}
    >
      <label>
        Minimum margin (%)
        <input
          name="margin_pct"
          required
          inputMode="decimal"
          autoComplete="off"
          // "5.00" from the API reads better as "5" while typing.
          defaultValue={trimZeros(settings.margin_pct)}
        />
      </label>
      <button className="primary" disabled={update.isPending}>
        Save
      </button>
      {update.isSuccess && <span className="muted">Saved</span>}
      {update.error && (
        <p role="alert" className="error">
          {update.error.message}
        </p>
      )}
    </form>
  );
}

/** Database status from `GET /health`. A 503 still carries a health body; any other
 * failure (API down, so the dev proxy answers instead) means there is no status. */
function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const { data, error, response } = await api.GET("/health");
      return data ?? (response.status === 503 ? error : null);
    },
  });
}

export function SettingsPage() {
  const health = useHealth();
  const settings = useSettings();
  let apiStatus = "Checking…";
  if (!health.isPending) {
    apiStatus = health.data ? `connected, database ${health.data.database}` : "unreachable";
  }

  return (
    <>
      <h1>Settings</h1>
      {settings.data ? (
        <MarginForm settings={settings.data} />
      ) : (
        <QueryStatus error={settings.error} />
      )}
      <p className="muted">API: {apiStatus}</p>
    </>
  );
}
