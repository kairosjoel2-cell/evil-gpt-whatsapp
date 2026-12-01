function headers(serviceRoleKey, extra = {}) {
  return {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

export function createModelSettingsStore({
  supabaseUrl,
  serviceRoleKey,
  fetchImpl = fetch,
}) {
  const ready = Boolean(supabaseUrl && serviceRoleKey);
  const cleanUrl = supabaseUrl?.endsWith("/") ? supabaseUrl.slice(0, -1) : supabaseUrl;
  const tableUrl = ready ? `${cleanUrl}/rest/v1/kairos_settings` : "";

  async function request(options = {}) {
    if (!ready) throw new Error("Persistent model settings are not configured.");
    const { query = "", ...fetchOptions } = options;
    const response = await fetchImpl(tableUrl + query, {
      ...fetchOptions,
      headers: headers(serviceRoleKey, options.headers),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`Model settings storage failed (${response.status}): ${detail.slice(0, 160)}`);
    }
    if (response.status === 204) return null;
    return response.json().catch(() => null);
  }

  async function getModels() {
    const rows = await request({
      query: "?setting_key=eq.active_models&select=setting_value&limit=1",
    });
    const value = rows?.[0]?.setting_value;
    return Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.trim()) : null;
  }

  async function setModels(models) {
    if (!Array.isArray(models) || models.length === 0 || models.some((item) => typeof item !== "string" || !item.trim())) {
      throw new Error("A non-empty list of valid model IDs is required.");
    }
    await request({
      query: "?on_conflict=setting_key",
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        setting_key: "active_models",
        setting_value: models,
        updated_at: new Date().toISOString(),
      }),
    });
  }

  return { ready, getModels, setModels };
}
