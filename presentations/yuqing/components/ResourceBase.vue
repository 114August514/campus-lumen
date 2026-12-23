<script setup>
import numbers from "../data/evidence.json";
const { campus, release } = numbers;
const fileCount = campus.count - campus.formats[0][1];
const stats = [
  [campus.sources, "校内信源"],
  [campus.count, "校内公开资料"],
  [fileCount, "文档、表格与演示稿"],
  [release.netSources, "校外网址（去重）"],
];
</script>
<template>
  <div class="resource">
    <div class="resource-stats">
      <div v-for="[n, caption] in stats" :key="caption">
        <b>{{ n.toLocaleString("zh-CN") }}</b
        ><span>{{ caption }}</span>
      </div>
    </div>
    <div class="resource-body">
      <EvidencePlot type="format" />
      <div class="resource-copy channels">
        <h2>校内公开资料 <span>USTC-Know</span></h2>
        <p>
          接入团队成员独立开发的项目。文档、表格等文件占校内资料的
          {{ ((100 * fileCount) / campus.count).toFixed(1) }}%。
        </p>
        <h2>互联网来源</h2>
        <p>
          按 {{ Object.keys(release.categories).length }} 类目录找线索，用 Exa 搜索或直接粘贴网址。
        </p>
        <h2>个人资料</h2>
        <p>在本机导入常用文档，按需读取个人授权的来源。</p>
      </div>
    </div>
  </div>
</template>
