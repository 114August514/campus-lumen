<script setup>
import data from "../data/evidence.json";
const categories = Object.entries(data.release.categories).sort((a, b) => b[1] - a[1]);
</script>
<template>
  <div class="cat-bands">
    <div v-for="[cat, n] in categories" :key="cat">
      <span>{{ cat }}</span>
      <div aria-hidden="true"><i :style="{ width: (100 * n) / categories[0][1] + '%' }" /></div>
      <b>{{ n }}</b>
    </div>
  </div>
</template>
