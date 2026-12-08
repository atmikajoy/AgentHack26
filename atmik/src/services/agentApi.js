const APP_NAME = 'agent';

const USER_ID =
  'hero-' + crypto.randomUUID();

let sessionId = null;

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const detail = await response.text();

    throw new Error(
      `Agent request failed (${response.status}): ${detail.slice(0, 300)}`
    );
  }

  return response.json();
}

async function ensureSession() {
  if (sessionId) {
    return sessionId;
  }

  const session = await request(
    `/apps/${APP_NAME}/users/${USER_ID}/sessions`,
    {
      method: 'POST',
      body: JSON.stringify({ state: {} }),
    }
  );

  if (!session.id) {
    throw new Error('ADK did not return a session ID.');
  }

  sessionId = session.id;

  return sessionId;
}

export async function askAgent(message) {
  if (!message?.trim()) {
    throw new Error('Please enter a question.');
  }

  const currentSession = await ensureSession();

  const events = await request('/run', {
    method: 'POST',
    body: JSON.stringify({
      appName: APP_NAME,
      userId: USER_ID,
      sessionId: currentSession,
      newMessage: {
        role: 'user',
        parts: [{ text: message }],
      },
    }),
  });

  const responses = [];

  for (const event of events) {
    if (!event.content?.parts) {
      continue;
    }

    if (event.author === 'user') {
      continue;
    }

    for (const part of event.content.parts) {
      if (typeof part.text === 'string') {
        responses.push(part.text);
      }
    }
  }

  if (!responses.length) {
    throw new Error('The agent returned no text response.');
  }

  return responses[responses.length - 1];
}

export function resetAgentSession() {
  sessionId = null;
}
