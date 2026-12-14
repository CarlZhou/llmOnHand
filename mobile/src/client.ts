// SPDX-License-Identifier: AGPL-3.0-only

export const services = {
  studio: { label: "llmOnHand", url: "" },
  openai: { label: "OpenAI", url: "https://api.openai.com/v1" },
  claude: { label: "Claude", url: "https://api.anthropic.com/v1" },
  gemini: { label: "Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai" },
  custom: { label: "Compatible API", url: "" },
} as const;

export type Service = keyof typeof services;
export type Connection = { id: string; service: Service; url: string; username?: string };
export type Credentials = { token: string; refresh?: string };
export type Model = { id: string; display_name: string; provider: string; provider_id: string | null };
export type Message = { role: "user" | "assistant"; content: string };
export type Transport = (url: string, init: RequestInit) => Promise<Response>;

export function endpoint(service: Service, input: string): string {
  if (services[service].url) return services[service].url;
  const raw = input.trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Enter the complete HTTPS address.");
  }
  if (
    url.protocol !== "https:" || !/^https:\/\//i.test(raw) || !url.hostname ||
    url.username || url.password || /[?#\\\s]/.test(raw)
  ) {
    throw new Error("Use HTTPS with no credentials, query or fragment in the address.");
  }
  const base = url.href.replace(/\/+$/, "");
  if (service === "studio" && /\/(v1|api)$/i.test(base)) {
    throw new Error("Enter your server root without /v1 or /api.");
  }
  return base;
}

function checked(response: Response): Response {
  if (response.ok) return response;
  // Provider responses can echo credentials, URLs and prompts. Keep them out of alerts.
  switch (response.status) {
    case 401: throw new Error("Sign-in failed or expired. Check your credentials and reconnect.");
    case 403: throw new Error("This account does not have permission. Check access on the server.");
    case 404: throw new Error("Endpoint or model not found. Check the address and model ID.");
    case 413: throw new Error("This conversation is too long. Start a new one.");
    case 429: throw new Error("Rate or usage limit reached. Check your quota and try again later.");
    default: throw new Error(`Request failed (HTTP ${response.status}). Check the connection and model.`);
  }
}

async function request(fetcher: Transport, url: string, init: RequestInit) {
  try {
    return await fetcher(url, { ...init, credentials: "omit", redirect: "error" });
  } catch {
    throw new Error("Could not reach the HTTPS endpoint. Check the address and certificate.");
  }
}

async function json(response: Response) {
  checked(response);
  try {
    return await response.json();
  } catch {
    throw new Error("Expected a JSON response. Check the server address.");
  }
}

export async function authenticate(
  fetcher: Transport,
  connection: Connection,
  secret: string,
  signal: AbortSignal,
  refresh = false,
): Promise<Credentials> {
  if (connection.service !== "studio" || !connection.username || !secret) {
    throw new Error("Enter the server username and password.");
  }
  const body = refresh ? { refresh_token: secret } : { username: connection.username, password: secret };
  const result = await json(await request(fetcher, connection.url + (refresh ? "/api/auth/refresh" : "/api/auth/login"), {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal,
  }));
  if (result?.must_change_password) {
    throw new Error("Finish setting your password in the web app, then sign in again.");
  }
  if (typeof result?.access_token !== "string" || !result.access_token ||
      typeof result.refresh_token !== "string" || !result.refresh_token) {
    throw new Error("The server returned an invalid session.");
  }
  return { token: result.access_token, refresh: result.refresh_token };
}

export function client(
  fetcher: Transport,
  connection: Connection,
  credentials: Credentials,
  saveSession: (next: Credentials) => Promise<void>,
) {
  const { service, url } = connection;
  const studio = service === "studio";
  const claude = service === "claude";
  let session = credentials;

  async function call(path: string, signal: AbortSignal, payload?: object) {
    const send = () => {
      const headers: Record<string, string> = {};
      if (claude) {
        headers["x-api-key"] = session.token;
        headers["anthropic-version"] = "2023-06-01";
      } else if (session.token) {
        headers.Authorization = "Bearer " + session.token;
      }
      if (payload) {
        headers["Content-Type"] = "application/json";
        headers.Accept = "text/event-stream";
      }
      return request(fetcher, url + path, {
        method: payload ? "POST" : "GET", headers, signal,
        body: payload ? JSON.stringify(payload) : undefined,
      });
    };
    let response = await send();
    if (response.status === 401 && studio && session.refresh) {
      session = await authenticate(fetcher, connection, session.refresh, signal, true);
      // Refresh tokens are single use. Persist before retrying, even if the retry fails.
      await saveSession(session);
      response = await send();
    }
    return checked(response);
  }

  return {
    async models(signal: AbortSignal): Promise<Model[]> {
      const result = await json(await call(studio ? "/api/mobile/models" : "/models", signal));
      if (!Array.isArray(result?.data)) throw new Error("The server did not return a model list.");
      const models: Model[] = [];
      for (const item of result.data) {
        if (typeof item?.id !== "string" || !item.id.trim()) continue;
        if (studio && item.provider_id !== null &&
            (typeof item.provider_id !== "string" || !item.provider_id)) continue;
        const id = service === "gemini" ? item.id.replace(/^models\//, "") : item.id;
        models.push({
          id,
          display_name: typeof item.display_name === "string" && item.display_name || id,
          provider_id: studio ? item.provider_id : null,
          provider: studio && typeof item.provider === "string" ? item.provider : services[service].label,
        });
      }
      if (!models.length) {
        throw new Error(studio
          ? "No models available. Load a local model or configure a provider in llmOnHand."
          : "No models listed. Enter a chat model ID manually.");
      }
      return models;
    },

    async chat(model: Model, messages: Message[], signal: AbortSignal, onText: (text: string) => void) {
      const response = await call(claude ? "/messages" : studio ? "/v1/chat/completions" : "/chat/completions", signal, {
        model: model.id, messages, stream: true,
        ...(studio && model.provider_id ? { provider_id: model.provider_id, external_model: model.id } : {}),
        ...(claude ? { max_tokens: 4096 } : {}),
      });
      if (response.headers.get("content-type")?.includes("application/json")) {
        const result = await json(response);
        const text = claude
          ? result?.content?.filter((block: {type: string}) => block.type === "text").map((block: {text: string}) => block.text).join("")
          : result?.choices?.[0]?.message?.content;
        if (typeof text !== "string" || !text) throw new Error("The model returned no text.");
        onText(text);
        return;
      }
      await streamText(response, signal, onText);
    },
  };
}

// One chunk may end mid-character, mid-line, or between the CR and LF in a frame.
async function streamText(response: Response, signal: AbortSignal, onText: (text: string) => void) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("No reply stream was received.");
  const decoder = new TextDecoder();
  let pending = "";
  let hasText = false;
  let complete = false;
  try {
    while (!complete) {
      if (signal.aborted) throw new Error("Stopped.");
      const { value, done } = await reader.read();
      if (signal.aborted) throw new Error("Stopped.");
      pending += decoder.decode(value, { stream: !done });
      if (done) pending += "\n\n";
      const frames = pending.split(/\r?\n\r?\n/);
      pending = frames.pop()!;
      if (pending.length > 2_000_000) throw new Error("Invalid reply stream.");
      for (const frame of frames) {
        const data = frame.split(/\r?\n/).filter(line => line.startsWith("data:"))
          .map(line => line.slice(5).trimStart()).join("\n").trim();
        if (!data) continue;
        if (data === "[DONE]") {
          complete = true;
          break;
        }
        let event;
        try {
          event = JSON.parse(data);
        } catch {
          throw new Error("The server returned an invalid stream event.");
        }
        if (event?.error || event?.type === "error") throw new Error("The model reported an error while replying.");
        const choice = event?.choices?.[0];
        const text = event?.delta?.type === "text_delta" ? event.delta.text : choice?.delta?.content;
        if (typeof text === "string" && text) {
          hasText = true;
          onText(text);
        }
        if (event?.type === "message_stop" || choice?.finish_reason) {
          complete = true;
          break;
        }
      }
      if (done) break;
    }
    if (!complete) throw new Error("The connection ended before the reply finished.");
    if (!hasText) throw new Error("The model returned no text.");
  } finally {
    await reader.cancel().catch(() => {});
  }
}
