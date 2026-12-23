<template>
  <figure class="architecture branching">
    <svg
      viewBox="0 0 1160 486"
      role="img"
      aria-label="学生可以指定已有资料或按需检索。共享的分析与核查能力按问题生成答复、要点、清单、对照表或研究简报。经用户授权后，可以为深入研究补查证据。"
    >
      <defs>
        <marker
          id="fn-end"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="6.4"
          markerHeight="6.4"
          orient="auto"
        >
          <path d="M0 0L10 5L0 10Z" fill="#075ecb" />
        </marker>
      </defs>
      <g class="lane">
        <text x="0" y="29">资料获取</text>
        <text x="361" y="29">分析与核查</text>
        <text x="822" y="29">按需生成成果</text>
      </g>
      <path d="M0 54H1160" stroke="#b0c5d6" stroke-width="1.5" />
      <g transform="translate(0 18)">
        <g class="route-lines">
          <path d="M252 146H275Q290 146 290 161V212Q290 227 305 227H338" />
          <path d="M252 313H275Q290 313 290 298V242Q290 227 305 227" />
          <path d="M630 227H800" />
          <path d="M706 227Q721 227 721 212V100Q721 85 736 85H800" />
          <path d="M721 171Q721 156 736 156H800" />
          <path d="M706 227Q721 227 721 242V354Q721 369 736 369H800" />
          <path d="M721 283Q721 298 736 298H800" />
        </g>
        <g class="step-head">
          <text x="0" y="132">选用已有资料</text>
          <text x="0" y="299">查找新来源</text>
          <text x="361" y="157">模型理解语义</text>
          <text x="361" y="289">程序核查证据</text>
        </g>
        <g class="step-body">
          <text x="0" y="173">个人文件、已存网页</text>
          <text x="0" y="340">校内索引、互联网</text>
          <text x="361" y="196">提取信息、比较选项</text>
          <text x="361" y="328">核对权限、版本与引文</text>
        </g>
        <path d="M361 228H597" stroke="#b0c5d6" stroke-width="1.5" />
        <path class="supplement-path" d="M479 354V388Q479 404 462 404H138Q121 404 121 388V363" />
        <text class="extra-query" x="300" y="446" text-anchor="middle">
          深入研究时，在授权范围内补查
        </text>
        <g
          v-for="([item, purpose], i) of results"
          :key="item"
          :transform="'translate(822 ' + (94 + i * 71) + ')'"
        >
          <text class="out-kind">{{ item }}</text>
          <text class="out-use" x="142">{{ purpose }}</text>
        </g>
      </g>
    </svg>
  </figure>
</template>
<script setup>
const results = [
  ["直接答复", "查清一个事实"],
  ["资料要点", "提炼关键信息"],
  ["操作清单", "列出行动步骤"],
  ["对照表", "比较多种选择"],
  ["研究简报", "综合多方证据"],
];
</script>
