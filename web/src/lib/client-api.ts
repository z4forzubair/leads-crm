const KEY = "leads_crm_api_key";

export function getStoredKey() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(KEY);
}

export function setStoredKey(key: string | null) {
  if (typeof window === "undefined") return;
  if (key) localStorage.setItem(KEY, key);
  else localStorage.removeItem(KEY);
}

export async function api<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has("Content-Type") && init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const key = getStoredKey();
  if (key) headers.set("Authorization", `Bearer ${key}`);
  const res = await fetch(path, { ...init, headers, credentials: "include" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `http_${res.status}`);
  }
  return data as T;
}
