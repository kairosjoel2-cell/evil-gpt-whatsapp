function headers(serviceRoleKey, extra = {}) {
  return {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

function endpoint(baseUrl, table, query = "") {
  return `${baseUrl}/rest/v1/${table}${query}`;
}

export function createMemoryStore({ enabled, supabaseUrl, serviceRoleKey }) {
  const ready = Boolean(enabled && supabaseUrl && serviceRoleKey);

  async function request(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: headers(serviceRoleKey, options.headers),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`Memory storage failed (${response.status}): ${detail.slice(0, 180)}`);
    }
    if (response.status === 204) return null;
    return response.json().catch(() => null);
  }

  async function isEnabled(phone) {
    if (!ready) return false;
    const rows = await request(endpoint(
      supabaseUrl,
      "kairos_users",
      `?phone=eq.${encodeURIComponent(phone)}&select=memory_enabled&limit=1`,
    ));
    return Boolean(rows?.[0]?.memory_enabled);
  }

  async function setEnabled(phone, enabledValue) {
    if (!ready) throw new Error("Memory storage is not configured.");
    if (enabledValue) {
      await request(endpoint(supabaseUrl, "kairos_users", "?on_conflict=phone"), {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ phone, memory_enabled: true, updated_at: new Date().toISOString() }),
      });
      return;
    }

    await clear(phone);
    await request(endpoint(
      supabaseUrl,
      "kairos_users",
      `?phone=eq.${encodeURIComponent(phone)}`,
    ), { method: "DELETE", headers: { Prefer: "return=minimal" } });
  }

  async function getHistory(phone, limit = 12) {
    if (!await isEnabled(phone)) return [];
    const rows = await request(endpoint(
      supabaseUrl,
      "kairos_messages",
      `?phone=eq.${encodeURIComponent(phone)}&select=role,content&order=created_at.desc&limit=${limit}`,
    ));
    return (rows || []).reverse();
  }

  async function saveMessage(phone, role, content) {
    if (!await isEnabled(phone)) return;
    await request(endpoint(supabaseUrl, "kairos_messages"), {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ phone, role, content }),
    });
  }

  async function clear(phone) {
    if (!ready) throw new Error("Memory storage is not configured.");
    await request(endpoint(
      supabaseUrl,
      "kairos_messages",
      `?phone=eq.${encodeURIComponent(phone)}`,
    ), { method: "DELETE", headers: { Prefer: "return=minimal" } });
  }

  return { ready, isEnabled, setEnabled, getHistory, saveMessage, clear };
}
