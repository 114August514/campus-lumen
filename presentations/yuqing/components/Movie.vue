<script setup>
import { ref, onMounted, onUnmounted, watch, unref, nextTick } from "vue";
import { useNav } from "@slidev/client";
import { movieURL, prepareMovie } from "../mediaState";
const props = defineProps({ live: Boolean });
const nav = useNav();
const screen = ref(null);
const started = ref(false);
const playing = ref(false);
const ended = ref(false);
const failure = ref(false);
const current = () => Number(unref(nav.currentPage));
const active = () => props.live && current() === 6;
function choose() {
  // Return arrow key handling to Slidev even when the file chooser is cancelled.
  if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
  document.querySelector("#cl-local-film")?.click();
}
function reset() {
  const el = screen.value;
  if (el) {
    el.pause();
    if (el.readyState > 0) el.currentTime = 0;
  }
  started.value = playing.value = ended.value = false;
}
async function play() {
  const el = screen.value;
  if (!active() || !el || !movieURL.value || failure.value) return;
  if (el.ended) el.currentTime = 0;
  ended.value = false;
  try {
    await el.play();
  } catch (e) {
    if (e.name === "NotSupportedError") failure.value = true;
  }
}
function toggle() {
  if (!active()) return;
  if (!movieURL.value || failure.value) {
    choose();
    return;
  }
  if (screen.value?.paused) play();
  else screen.value?.pause();
}
function handlePlaying() {
  if (!active()) {
    reset();
    return;
  }
  started.value = playing.value = true;
}
function onKey(e) {
  if (!active() || e.ctrlKey || e.metaKey || e.repeat || e.altKey) return;
  if (e.code === "Space") {
    e.preventDefault();
    e.stopImmediatePropagation();
    toggle();
  }
}
watch(movieURL, () => {
  failure.value = false;
  reset();
});
watch(current, async (page, old) => {
  if (!props.live) return;
  if (page !== 6) {
    reset();
    return;
  }
  if (old === 5) {
    await nextTick();
    play();
  }
});
onMounted(async () => {
  if (!props.live) return;
  prepareMovie();
  window.addEventListener("keydown", onKey, true);
  await nextTick();
  if (active() && navigator.userActivation?.isActive) play();
});
onUnmounted(() => {
  window.removeEventListener("keydown", onKey, true);
  screen.value?.pause();
});
</script>
<template>
  <section class="movie" data-sheet="6">
    <div class="film-intro" v-show="!started || failure">
      <div class="film-copy">
        <div class="mini-brand"><img src="/campus-lumen-mark.svg" alt="" />Campus Lumen</div>
        <h1>产品演示</h1>
        <p>课程项目的<br />研究与选型</p>
        <button
          type="button"
          @click.stop="toggle"
          :aria-label="
            failure ? '选择备用影片' : live && !movieURL ? '选择本地影片' : '播放产品演示'
          "
        >
          <span>▶</span>
          {{ failure ? "选择备用影片" : live && !movieURL ? "选择本地影片" : "01:10" }}
        </button>
      </div>
      <img class="still" src="/home.png" alt="Campus Lumen 研究工作台与校内关注主题" />
    </div>
    <div v-if="live" v-show="started && !failure" class="film-view" @click.stop="toggle">
      <video
        ref="screen"
        :src="movieURL || undefined"
        preload="auto"
        playsinline
        @error="failure = true"
        @pause="playing = false"
        @playing="handlePlaying"
        @ended="
          playing = false;
          ended = true;
        "
        aria-label="Campus Lumen 课程项目研究与决策，七十秒演示"
      />
      <button v-if="!playing && !ended" aria-label="继续播放" @click.stop="toggle">▶</button>
    </div>
  </section>
</template>
