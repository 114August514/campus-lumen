import { expect, test, type Page } from "@playwright/test";
import { createSourceVersionFromText } from "../src/acquisition";
import { candidateSource } from "../src/server/comparison";
import { resolveOpportunities } from "../src/server/opportunities";

const makeTable = (name:string, count:number) => createSourceVersionFromText(
  {url:"https://example.org/"+name,title:name,kind:"notice"},
  ["| 岗位 | 导师 | 申请条件 |","| --- | --- | --- |",
    ...Array.from({length:count},(_,i)=>"| "+name+"-"+(i+1)+" | Mentor "+(i+1)+" | "+(i===1?"":"Physics")+" |")].join("\n"),
);
const tables = [makeTable("Alpha",13), makeTable("Beta",1)];

async function openTables(page:Page) {
  const calls: number[] = [];
  await page.route("**/api/comparison/sources",route=>route.fulfill({json:{sources:tables.map(candidateSource)}}));
  await page.route("**/api/opportunities/resolve",async route=>{
    const {versionIds,cursor}=route.request().postDataJSON();
    calls.push(cursor??0);
    const chosen=tables.filter(c=>versionIds.includes(c.version.id));
    await route.fulfill({json:await resolveOpportunities(chosen,undefined,undefined,cursor)});
  });
  await page.route("**/api/sources/local/*",route=>{
    const c=tables.find(t=>route.request().url().endsWith(t.version.id))!;
    return route.fulfill({json:{versionId:c.version.id,content:c.version.content}});
  });
  await page.goto("/");
  const panel=page.locator(".source-panel");
  await panel.getByRole("tab",{name:"比较"}).click();
  await panel.getByRole("button",{name:"加载候选资料"}).click();
  for (const name of ["Alpha","Beta"]) await panel.getByRole("checkbox",{name:new RegExp(name)}).check();
  await panel.getByRole("button",{name:"识别实际机会"}).click();
  const dialog=page.getByRole("dialog");
  await expect(dialog.getByText(/12 \/ 13 行/)).toBeVisible();
  return {dialog,panel,calls};
}

test("table evidence, manual aliases and continuation survive checkpoint restore",async({page})=>{
  const {dialog,panel,calls}=await openTables(page);
  const card=(name:string)=>dialog.locator(".MuiPaper-outlined").filter({hasText:new RegExp("^"+name+" ·")});
  await card("Alpha-2").getByRole("button",{name:"查看岗位证据"}).click();
  await expect(card("Alpha-2").getByText("申请条件：未知")).toBeVisible();
  await card("Alpha-2").getByText("导师：Mentor 2",{exact:true}).locator("..").getByRole("button").click();
  const reader=page.getByRole("dialog").last();
  await expect(reader.locator("mark")).toHaveText("Mentor 2");
  await reader.getByRole("button",{name:"关闭",exact:true}).click();
  await card("Alpha-1").getByRole("checkbox",{name:"选择别名"}).check();
  await card("Beta-1").getByRole("checkbox",{name:"选择别名"}).check();
  await dialog.getByRole("button",{name:/确认别名归组/}).click();
  await expect(dialog.getByText(/12 个当前独立候选/)).toBeVisible();
  await dialog.getByRole("button",{name:"关闭",exact:true}).click();
  await page.getByRole("button",{name:"保存工作区",exact:true}).click();
  await page.reload();
  await page.getByRole("button",{name:"恢复工作区",exact:true}).click();
  await panel.getByRole("button",{name:"查看机会识别结果"}).click();
  await dialog.getByRole("button",{name:"继续提取"}).click();
  await expect(card("Alpha-13")).toBeVisible();
  await expect(dialog.getByText(/13 个当前独立候选/)).toBeVisible();
  await expect(dialog.getByRole("button",{name:"继续提取"})).toHaveCount(0);
  await card("Beta-1").getByRole("button",{name:"撤销别名归组"}).click();
  await expect(dialog.getByText(/14 个当前独立候选/)).toBeVisible();
  expect(calls).toEqual([0,12]);
});
