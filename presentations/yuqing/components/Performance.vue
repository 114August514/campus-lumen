<script setup>
import data from "../data/evidence.json";
const bench = data.campus.bench;
const pct = ({ before, after }) => ((100 * (before - after)) / before).toFixed(1);
</script>
<template>
  <div class="metrics measurements">
    <EvidencePlot type="timing" />
    <section>
      <h2>校内资料定位耗时（毫秒）</h2>
      <p>固定两份通知，比较六组测量的中位数</p>
      <table class="matrix paired">
        <thead>
          <tr>
            <th>操作</th>
            <th>按网址</th>
            <th>按索引</th>
            <th>用时减少</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in bench" :key="row.name">
            <th>{{ row.name }}</th>
            <td>{{ row.before }}</td>
            <td>{{ row.after }}</td>
            <td>{{ pct(row) }}%</td>
          </tr>
        </tbody>
      </table>
      <p class="mem">
        按索引读取与恢复的内存峰值为 {{ bench[0].mem1 }} 和 {{ bench[1].mem1 }} MiB。
      </p>
    </section>
  </div>
  <div class="checks-summary">
    <section>
      <h3>自动化回归</h3>
      <p>
        <b>{{ data.release.unit }}</b> 项单元测试　<b>{{ data.release.browser }}</b> 项浏览器测试
      </p>
    </section>
    <section>
      <h3>中断恢复实测</h3>
      <p>复用 4 份已读资料，<b>85.2</b> 秒完成汇总重试</p>
    </section>
  </div>
</template>
