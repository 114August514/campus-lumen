import { ref } from "vue";

// The offline deck keeps optional media in a non-executable block until needed.
export const movieURL = ref("");
export function prepareMovie() {
  if (movieURL.value) return;
  const embedded = document.getElementById("cl-demo-embedded");
  if (!embedded) {
    if (import.meta.env.CL_LOCAL_DEMO) movieURL.value = "/Campus-Lumen-1080p.mp4";
    return;
  }
  const data = embedded.textContent || "";
  if (!data) return;
  const parts: Uint8Array[] = [];
  for (let i = 0; i < data.length; i += 262144) {
    const raw = atob(data.slice(i, i + 262144));
    const chunk = new Uint8Array(raw.length);
    for (let j = 0; j < raw.length; j++) chunk[j] = raw.charCodeAt(j);
    parts.push(chunk);
  }
  movieURL.value = URL.createObjectURL(new Blob(parts, { type: "video/mp4" }));
}
export function useLocalClip(file?: File) {
  if (!file) return;
  const previous = movieURL.value;
  movieURL.value = URL.createObjectURL(file);
  if (previous.startsWith("blob:")) URL.revokeObjectURL(previous);
}
