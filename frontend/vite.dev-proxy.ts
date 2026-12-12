import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Plugin } from "vite";

interface ClaspTokens {
  client_id: string;
  client_secret: string;
  refresh_token: string;
}

interface CachedToken {
  value: string;
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;

function readClaspTokens(): ClaspTokens {
  const path = process.env.CLASP_RC_PATH || join(homedir(), ".clasprc.json");
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    throw new Error(`Cannot read clasp credentials at ${path}. Run "npx clasp login" in backend/.`);
  }
  const tokens = (JSON.parse(raw) as { tokens?: { default?: ClaspTokens } }).tokens?.default;
  if (!tokens?.refresh_token || !tokens.client_id || !tokens.client_secret) {
    throw new Error('Clasp credentials are incomplete. Run "npx clasp login" in backend/.');
  }
  return tokens;
}

// Токен живёт только в памяти dev-сервера и в браузер не передаётся.
async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.value;
  }
  const tokens = readClaspTokens();
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: tokens.client_id,
      client_secret: tokens.client_secret,
      refresh_token: tokens.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) {
    throw new Error(`Google token refresh failed (HTTP ${response.status}). Run "npx clasp login" again.`);
  }
  const data = (await response.json()) as { access_token: string; expires_in: number };
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return cachedToken.value;
}

function sendJsonError(res: import("node:http").ServerResponse, message: string): void {
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(
    JSON.stringify({
      success: false,
      data: null,
      error: { code: "DEV_PROXY_ERROR", message },
    }),
  );
}

/**
 * Dev-only прокси к HEAD-деплою Apps Script (/dev), который доступен только
 * редакторам скрипта. Запрос из браузера идёт на тот же origin (без CORS),
 * а сервер Vite добавляет OAuth-токен clasp.
 */
export function gasDevProxy(targetUrl: string): Plugin {
  return {
    name: "gas-dev-proxy",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const incoming = new URL(req.url ?? "/", "http://localhost");
        if (!incoming.pathname.endsWith("/gas-api")) {
          next();
          return;
        }

        try {
          const target = new URL(targetUrl);
          incoming.searchParams.forEach((value, key) => target.searchParams.set(key, value));

          const method = req.method ?? "GET";
          const hasBody = method !== "GET" && method !== "HEAD";
          const chunks: Buffer[] = [];
          if (hasBody) {
            for await (const chunk of req) chunks.push(chunk as Buffer);
          }

          const headers: Record<string, string> = {
            Authorization: `Bearer ${await getAccessToken()}`,
          };
          if (req.headers["content-type"]) {
            headers["Content-Type"] = req.headers["content-type"];
          }

          const upstream = await fetch(target, {
            method,
            headers,
            body: hasBody ? Buffer.concat(chunks) : undefined,
          });
          const body = Buffer.from(await upstream.arrayBuffer());

          res.statusCode = upstream.status;
          res.setHeader(
            "Content-Type",
            upstream.headers.get("content-type") ?? "application/json; charset=utf-8",
          );
          res.end(body);
        } catch (error) {
          sendJsonError(res, error instanceof Error ? error.message : "Proxy error");
        }
      });
    },
  };
}
