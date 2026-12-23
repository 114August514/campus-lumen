<script setup>
import team from "../data/team.json";
</script>
<template>
  <figure
    class="team-flow"
    aria-label="共同分析需求和定义产品，分工设计与研发，再共同验收并根据反馈迭代。"
  >
    <h2 class="team-goal">需求分析与产品定义</h2>
    <svg viewBox="0 0 1160 56" class="split-lines" aria-hidden="true">
      <path
        d="M580 2V11Q580 23 568 23H302Q290 23 290 35V51M580 11Q580 23 592 23H858Q870 23 870 35V51"
      />
      <path d="M282 43L290 51L298 43M862 43L870 51L878 43" />
    </svg>
    <div class="team-lanes">
      <section v-for="member in team" :key="member.role">
        <h3>{{ member.role }}</h3>
        <ul>
          <li v-for="part in member.responsibilities" :key="part">{{ part }}</li>
        </ul>
      </section>
    </div>
    <svg viewBox="0 0 1160 56" class="merge-lines" aria-hidden="true">
      <path
        d="M290 3V13Q290 25 302 25H568Q580 25 580 37V51M870 3V13Q870 25 858 25H592Q580 25 580 37"
      />
      <path d="M572 43L580 51L588 43" />
    </svg>
    <h2 class="team-check">产品集成与联合验收</h2>
    <svg viewBox="0 0 1160 34" class="team-next" aria-hidden="true">
      <path d="M580 2V30M573 23L580 30L587 23" />
    </svg>
    <h2 class="team-feedback">用户反馈与迭代</h2>
  </figure>
</template>
