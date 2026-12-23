<script setup>
import { ref, onMounted, onUnmounted, unref } from "vue";
import { useNav } from "@slidev/client";
import { useLocalClip } from "./mediaState";
const input = ref();
const nav = useNav();
function handle(e) {
  if (
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.repeat ||
    e.target.closest?.("input,textarea,[contenteditable]")
  )
    return;
  if (e.key.toLowerCase() === "v") {
    e.preventDefault();
    e.stopImmediatePropagation();
    input.value.click();
  }
  if (Number(unref(nav.currentPage)) >= 13 && /^[1-6]$/.test(e.key)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    nav.go(13 + Number(e.key));
  }
  if (Number(unref(nav.currentPage)) > 13 && e.key === "0") {
    e.preventDefault();
    e.stopImmediatePropagation();
    nav.go(13);
  }
}
onMounted(() => window.addEventListener("keydown", handle, true));
onUnmounted(() => window.removeEventListener("keydown", handle, true));
</script>
<template>
  <input
    id="cl-local-film"
    ref="input"
    type="file"
    hidden
    accept="video/mp4,video/webm"
    @change="useLocalClip($event.target.files?.[0])"
  />
</template>
