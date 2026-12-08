const BASE_URL = (import.meta.env.VITE_ADK_API_URL || '').replace(/\/+$/, '');

export function getBackendBaseUrl() {
  return BASE_URL;
}

export async function fetchLiveTracts(state = 'NY', limit = 90) {
  if (!BASE_URL) return null;
  let res = await fetch(`${BASE_URL}/api/tracts?state=${encodeURIComponent(state)}&limit=${limit}`);
  if (!res.ok && res.status === 422 && limit > 50) {
    // If backend enforces a lower limit constraint (e.g. 50), fall back gracefully
    res = await fetch(`${BASE_URL}/api/tracts?state=${encodeURIComponent(state)}&limit=50`);
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch tracts: ${res.status}`);
  }
  const data = await res.json();
  return data.tracts || [];
}

export async function fetchLiveFacilities(state = 'NY') {
  if (!BASE_URL) return null;
  const res = await fetch(`${BASE_URL}/api/facilities?state=${encodeURIComponent(state)}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch facilities: ${res.status}`);
  }
  const data = await res.json();
  return {
    hospitals: data.hospitals || [],
    hrsaSites: data.hrsa_sites || [],
    counts: data.counts || {},
    source: data.source || 'bigquery',
  };
}

export async function lookupHospitalTract(query, state = 'NY') {
  if (!BASE_URL) return null;
  const res = await fetch(`${BASE_URL}/api/hospitals/lookup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, state }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.tract || null;
}

/**
 * Streamable HTTP (SSE) client for POST /api/agent/chat.
 */
export async function streamAgentChat({
  message,
  sessionId,
  context,
  onStatus,
  onDelta,
  onDone,
  onError,
}) {
  if (!BASE_URL) {
    onError?.(new Error('VITE_ADK_API_URL is not configured'));
    return;
  }

  const res = await fetch(`${BASE_URL}/api/agent/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({
      message,
      session_id: sessionId || undefined,
      context: context || undefined,
    }),
  });

  if (!res.ok || !res.body) {
    onError?.(new Error(`Agent HTTP error: ${res.status}`));
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      try {
        const evt = JSON.parse(jsonStr);
        if (evt.type === 'status') {
          onStatus?.(evt.text);
        } else if (evt.type === 'delta') {
          onDelta?.(evt.text);
        } else if (evt.type === 'done') {
          onDone?.(evt);
        } else if (evt.type === 'error') {
          onError?.(new Error(evt.error || 'Unknown agent error'));
        }
      } catch {
        // Ignore partial/malformed SSE frames
      }
    }
  }
}
