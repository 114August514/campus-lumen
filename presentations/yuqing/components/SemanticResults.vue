<script setup>
import data from "../data/evidence.json";
const { regression: known, independent: blind } = data.semantics;
const results = [
  ["前两版提示词各通过", known.initial[0]],
  ["要求引文佐证后", known.updated],
];
</script>
<template>
  <div class="assess">
    <section class="experiment">
      <h2>已知样本 · {{ known.cases }} 个案例</h2>
      <p>模型要判定某项要求不满足，须同时指出用户要求和与之矛盾的原文。</p>
      <div class="score-line" v-for="([label, n], i) in results" :key="label">
        <div>
          <span>{{ label }}</span
          ><b
            >{{ n }} <em>/ {{ known.tests }}</em></b
          >
        </div>
        <div class="blocks" aria-hidden="true">
          <i
            v-for="tick in known.tests"
            :key="tick"
            :class="{ on: tick <= n, second: i === 1 }"
          ></i>
        </div>
      </div>
      <small>每格代表一项判断，浅灰色表示未通过。</small>
    </section>
    <section class="transfer">
      <h2>独立样本 · {{ blind.cases }} 个领域</h2>
      <div class="total-checked">
        <b>{{ blind.passed }}</b
        ><em>/ {{ blind.checks }}</em> 项判断通过
      </div>
      <p>{{ blind.domains.join("、") }}</p>
      <div class="example-rule rental">
        <h3>租房条件核对 <span>合成案例</span></h3>
        <dl>
          <div>
            <dt>能带猫入住</dt>
            <dd>一处允许，一处禁止</dd>
            <dd>有冲突</dd>
          </div>
          <div>
            <dt>租金含电费</dt>
            <dd>电费按表另付</dd>
            <dd>不符合</dd>
          </div>
          <div>
            <dt>楼内可停自行车</dt>
            <dd>房源未提及</dd>
            <dd>未知</dd>
          </div>
        </dl>
      </div>
    </section>
  </div>
</template>
