import { useQuery } from "@tanstack/react-query";

import { api } from "../api/client";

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
  let apiStatus = "Checking…";
  if (!health.isPending) {
    apiStatus = health.data ? `connected, database ${health.data.database}` : "unreachable";
  }

  return (
    <>
      <h1>Settings</h1>
      <p className="muted">API: {apiStatus}</p>
    </>
  );
}
