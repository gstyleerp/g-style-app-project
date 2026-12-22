import type { ApiError, ApiResponse } from "./types";

export class ApiRequestError extends Error {
  readonly code: string;

  constructor({ code, message }: ApiError) {
    super(message);
    this.name = "ApiRequestError";
    this.code = code;
  }
}

function getApiUrl(): string {
  const url = import.meta.env.VITE_API_URL;
  if (!url) {
    throw new ApiRequestError({
      code: "CONFIG_ERROR",
      message: "VITE_API_URL is not configured",
    });
  }
  return url;
}

function isApiResponse(value: unknown): value is ApiResponse<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { success?: unknown }).success === "boolean"
  );
}

async function parseResponse<T>(response: Response, signal?: AbortSignal): Promise<T> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    if (signal?.aborted) {
      throw new ApiRequestError({ code: "NETWORK_ERROR", message: "Request timed out" });
    }
    throw new ApiRequestError({
      code: "INVALID_RESPONSE",
      message: "Server returned an invalid response",
    });
  }

  if (!isApiResponse(payload)) {
    throw new ApiRequestError({
      code: "INVALID_RESPONSE",
      message: "Server returned an unexpected response format",
    });
  }
  if (!payload.success) {
    throw new ApiRequestError(payload.error);
  }
  return payload.data as T;
}

async function send(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new ApiRequestError({
      code: "NETWORK_ERROR",
      message: "Unable to reach the server",
    });
  }
}

// GET без кастомных заголовков — "simple request", без CORS preflight.
export async function apiGet<T>(
  action: string,
  params: Record<string, string> = {},
): Promise<T> {
  const url = new URL(getApiUrl(), window.location.origin);
  url.searchParams.set("action", action);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return parseResponse<T>(await send(url.toString()));
}

// Content-Type: text/plain тоже "simple request"; Apps Script читает тело из e.postData.contents.
export async function apiPost<T>(action: string, payload: unknown = {}): Promise<T> {
  const signal = AbortSignal.timeout(20_000);
  const response = await send(getApiUrl(), {
    method: "POST",
    signal,
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, payload }),
  });
  return parseResponse<T>(response, signal);
}
