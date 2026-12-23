<script setup>
import { useNav } from "@slidev/client";
const nav = useNav();
const alpha = "ABCDEF";
</script>
<template>
  <section class="sheet" :class="['sheet-' + $page, { appendix: $page > 13 }]" :data-sheet="$page">
    <header class="mast">
      <div><img src="/campus-lumen-mark.svg" alt="" /><b>Campus Lumen</b></div>
      <div v-if="$page < 14" class="folio">
        <strong>{{ String($page).padStart(2, "0") }}</strong
        ><span> / 13</span>
      </div>
      <button v-else class="back" aria-label="返回总结" @click.stop="nav.go(13)">
        备答 {{ alpha[$page - 14] }}
      </button>
    </header>
    <h1 class="headline">{{ $frontmatter.title }}</h1>
    <main class="content"><slot /></main>
    <footer class="deck-note" v-if="$frontmatter.foot || $frontmatter.source">
      <span>{{ $frontmatter.foot }}</span
      ><b v-if="$frontmatter.source">{{ $frontmatter.source }}</b>
    </footer>
  </section>
</template>
