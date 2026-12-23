<script setup>
import data from "../data/evidence.json";
import { computed } from "vue";
import { scaleLinear, sum } from "d3";
const props = defineProps({ type: String });
const models = {
  survey: {
    label: "学生查找信息时遇到的困难（占比）",
    max: 50,
    rows: data.survey.items,
    unit: "%",
    precision: 0,
    color: 0,
    ticks: [0, 10, 20, 30, 40, 50],
  },
  timing: {
    label: "课程选型各项请求用时（秒）",
    max: 80,
    rows: data.task.ms.map(([k, v]) => [k, v / 1000]),
    unit: "",
    precision: 1,
    color: 2,
    ticks: [0, 20, 40, 60, 80],
  },
  format: {
    label: "校内公开资料的格式分布（份）",
    max: 4500,
    rows: [
      ["网页", data.campus.formats[0][1]],
      ["Word 文档", sum(data.campus.formats.slice(1, 3), (r) => r[1])],
      ["PDF 文档", data.campus.formats[3][1]],
      ["电子表格", sum(data.campus.formats.slice(4, 6), (r) => r[1])],
      ["演示文稿", data.campus.formats[6][1]],
    ],
    unit: "",
    precision: 0,
    color: 0,
    ticks: [0, 1500, 3000, 4500],
  },
  elapsed: {
    label: "同一轮调研的连续请求分布",
    max: 100,
    rows: data.task.ms,
    unit: "%",
    precision: 1,
    color: 2,
    ticks: [0, 50, 100],
  },
};
const chart = computed(() => models[props.type]);
const scale = computed(() => scaleLinear([0, chart.value.max], [0, 100]));
const val = (n) =>
  n.toLocaleString("zh-CN", {
    minimumFractionDigits: chart.value.precision,
    maximumFractionDigits: chart.value.precision,
  }) + chart.value.unit;
</script>
<template>
  <figure :class="['bars', type]">
    <figcaption>{{ chart.label }}</figcaption>
    <div class="bar-table" role="table" :aria-label="chart.label">
      <div class="axis-labels" aria-hidden="true">
        <div>
          <span v-for="tick in chart.ticks" :key="tick" :style="{ left: scale(tick) + '%' }"
            >{{ tick.toLocaleString("zh-CN") }}{{ chart.unit }}</span
          >
        </div>
      </div>
      <div
        class="measure"
        :class="{ keybar: idx === chart.color }"
        v-for="([key, n], idx) in chart.rows"
        :key="key"
        role="row"
      >
        <div role="rowheader">{{ key }}</div>
        <div class="track" aria-hidden="true">
          <span v-for="tick in chart.ticks" :key="tick" :style="{ left: scale(tick) + '%' }"></span>
          <i :style="{ width: scale(n) + '%', '--delay': 100 + idx * 95 + 'ms' }"></i>
        </div>
        <b role="cell">{{ val(n) }}</b>
      </div>
    </div>
  </figure>
</template>
