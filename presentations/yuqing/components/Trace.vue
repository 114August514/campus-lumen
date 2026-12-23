<script setup>
import data from "../data/evidence.json";
defineProps({ step: Number });
</script>
<template>
  <div class="contributions" :class="{ reveal: step >= 1 }">
    <div class="feature-list">
      <section>
        <h2>延续个人上下文</h2>
        <p>问题或条件改变后，仍能沿用已选资料，回看先前判断。</p>
      </section>
      <section>
        <h2>核对每项判断的依据</h2>
        <p>每条引文指向保存时的资料版本和原文位置。</p>
      </section>
      <section>
        <h2>复用研究方法</h2>
        <p>保留有效的检索步骤和比较维度，换一个问题也能用。</p>
      </section>
    </div>
    <div class="case-proof">
      <div class="k">隐私条件核查 · 课程案例</div>
      <h2>课件是否留在本机</h2>
      <p>检索可以在本机完成，调用问答服务却可能将课件发到外部。<sup>4.6</sup></p>
      <div class="proof-quote">
        <blockquote>“真实调用会把问题和命中的资料发送给所配置服务商”</blockquote>
        <small>引文 4.6　LLM-Learning-Notes 项目说明</small>
      </div>
      <div class="case-meta">
        <span
          ><b>{{ data.task.documents }}</b> 份资料</span
        ><span
          ><b>{{ data.task.anchors }}</b> 段原文</span
        ><span
          ><b>{{ data.task.references }}</b> 处引用</span
        >
      </div>
    </div>
  </div>
</template>
