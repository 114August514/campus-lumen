// The server chooses the shelf. It is a namespace, never an authentication token.
export const shelf =
  typeof document === "undefined" ? "" : (document.documentElement.dataset.shelf ?? "");
export const inTrial = !!shelf;
export const metered = inTrial && document.documentElement.dataset.unlimited !== "yes";
export function accountKey(key: string) {
  return shelf ? key + "." + shelf : key;
}

export async function apiFetch(input: string, init: RequestInit = {}) {
  if (!inTrial) return fetch(input, init);
  if (!input.startsWith("/api/")) throw new Error("Unexpected API address");
  const headers = new Headers(init.headers);
  headers.set("X-Lumen-Shelf", shelf);
  const response = await fetch(input, {
    ...init,
    headers,
    redirect: "error",
    credentials: "same-origin",
  });
  if (
    response.status === 401 ||
    response.headers.get("X-Lumen-Account") === "changed" ||
    response.status === 410
  )
    location.replace("/");
  if (init.method === "POST" && !input.startsWith("/api/logout"))
    window.dispatchEvent(new Event("lumen-usage"));
  return response;
}
