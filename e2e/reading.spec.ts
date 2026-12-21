import { expect, test } from "@playwright/test";

const source={
  title:"校史馆参观指南",versionId:"8".repeat(64),acquiredAt:"2026-12-18T06:00:00Z",url:"https://example.org/guide",
};
const quote="参观须提前一天预约。";
const prompt="我应该怎么准备参观校史馆？";
const result={
  mode:"reading",id:"05026915-09b0-4ad4-848d-28120d19b891",createdAt:source.acquiredAt,
  goal:prompt,requirements:[],note:"",turns:[],
  choices:[{name:source.title,members:[{source,findings:[],incomplete:false,
    excerpts:[{sourceVersionId:source.versionId,start:0,end:quote.length,quote}]}]}],
  reading:{format:"checklist",answer:{passages:[{text:"提前一天预约参观。",references:["1.1"]}],unanswered:["周末开放吗？"]}},
};

test("a question can end in a cited, downloadable checklist without discovery or comparison",async({page})=>{
  const requests:string[]=[];
  page.on("request",req=>{if(req.method()==="POST")requests.push(new URL(req.url()).pathname);});
  await page.route("**/api/comparison/sources",route=>route.fulfill({json:{sources:[source]}}));
  await page.route("**/api/sources/local/"+source.versionId,route=>route.fulfill({json:{content:quote}}));
  await page.route("**/api/brief/read",async route=>{
    expect(route.request().postDataJSON()).toEqual({question:prompt,versionIds:[source.versionId],format:"checklist"});
    return route.fulfill({json:result});
  });
  await page.goto("/");
  await page.getByRole("textbox",{name:"你的问题",exact:true}).fill(prompt);
  await page.getByRole("button",{name:"问资料",exact:true}).click();
  const form=page.getByRole("dialog",{name:"问资料"});
  await form.getByRole("checkbox",{name:/校史馆参观指南/}).check();
  await form.getByRole("button",{name:"操作清单"}).click();
  expect(requests).toEqual([]);
  await form.getByRole("button",{name:"生成清单"}).click();
  const reader=page.getByRole("dialog",{name:"操作清单"});
  await expect(reader.getByText("提前一天预约参观。")).toBeVisible();
  await expect(reader.getByText("逐项评估依据")).toHaveCount(0);
  await reader.getByRole("button",{name:"核查引文 1.1"}).click();
  const snapshot=page.getByRole("dialog",{name:"核对原文"});
  await expect(snapshot.locator("mark")).toHaveText(quote);
  await snapshot.getByRole("button",{name:"关闭",exact:true}).click();
  await reader.getByRole("checkbox",{name:"完成步骤 1"}).check();
  await reader.getByRole("textbox",{name:"我的笔记"}).fill("与同学约时间");
  await reader.getByRole("button",{name:"保存成果"}).click();
  await expect(reader.getByText("已存本机")).toBeVisible();
  const [file]=await Promise.all([page.waitForEvent("download"),reader.getByRole("button",{name:"下载成果"}).click()]);
  expect(file.suggestedFilename()).toContain("操作清单");
  await page.reload();
  await page.getByRole("button",{name:"已保存",exact:true}).click();
  await page.locator(".source-panel").getByRole("button",{name:prompt,exact:true}).click();
  await expect(reader.getByRole("checkbox",{name:"完成步骤 1"})).toBeChecked();
  await expect(reader.getByRole("textbox",{name:"我的笔记"})).toHaveValue("与同学约时间");
  await reader.getByRole("button",{name:"核对检索词并补查",exact:true}).click();
  const confirm=page.getByRole("dialog",{name:"确认发送检索请求"});
  await expect(confirm.getByText("周末开放吗？",{exact:true})).toBeVisible();
  await expect(confirm.getByText(/与同学约时间/)).toHaveCount(0);
  expect(requests).toEqual(["/api/brief/read"]);
});

test("a phone preserves the question on cancellation and refuses a mismatched result",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.route("**/api/comparison/sources",r=>r.fulfill({json:{sources:[source]}}));
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  let count=0;
  await page.route("**/api/brief/read",async route=>{
    const current=++count;
    if(current===1)await gate;
    await route.fulfill({json:current===1?result:{...result,goal:"别的任务"}}).catch(()=>{});
  });
  await page.goto("/");
  await page.getByRole("button",{name:"问资料",exact:true}).click();
  const form=page.getByRole("dialog",{name:"问资料"});
  await form.getByRole("textbox",{name:"问题",exact:true}).fill(prompt);
  await form.getByRole("checkbox",{name:/校史馆参观指南/}).check();
  await form.getByRole("button",{name:"操作清单"}).click();
  await form.getByRole("button",{name:"生成清单"}).click();
  await expect.poll(()=>count).toBe(1);
  await form.getByRole("button",{name:"取消研读"}).click();
  release();
  await expect(form.getByRole("textbox",{name:"问题",exact:true})).toHaveValue(prompt);
  await form.getByRole("button",{name:"生成清单"}).click();
  await expect(form.getByText(/与本次选择不符/)).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
});

test("reviewing the proposed search never sends a raw profile, a local note or inferred constraints",async({page})=>{
  const question="我想了解图书馆开放时间，自己的行程不公开";
  const plan={approach:"先查官方开放公告，区分工作日和周末。",format:"answer",publicQuery:"图书馆 官方开放时间"};
  await page.route("**/api/requirements/propose",r=>r.fulfill({json:{goal:"开放时间",plan,questions:[],suggestions:[]}}));
  let searches=0;
  await page.route("**/api/search/discover",route=>{searches++;return route.abort();});
  await page.goto("/");
  const input=page.getByRole("textbox",{name:"你的问题",exact:true});
  await input.fill(question);
  await input.press("Enter");
  await expect(page.getByText(plan.approach)).toBeVisible();
  await page.getByRole("button",{name:"核对检索词",exact:true}).click();
  const consent=page.getByRole("dialog",{name:"确认发送检索请求"});
  await expect(consent.getByText(plan.publicQuery)).toBeVisible();
  await expect(consent.getByText(/自己的行程/)).toHaveCount(0);
  await consent.getByRole("button",{name:"返回编辑"}).click();
  expect(searches).toBe(0);
});

test("home controls fit narrow screens and do not submit during text composition",async({page})=>{
  const outbound:string[]=[];
  page.on("request",r=>{if(r.method()==="POST")outbound.push(r.url());});
  await page.goto("/");
  const field=page.getByRole("textbox",{name:"你的问题",exact:true});
  await expect(page.locator("#research-disclosure")).toBeHidden();
  await field.focus();
  await expect(page.locator("#research-disclosure")).toContainText("发给模型");
  await expect(page.locator("#research-disclosure")).toBeVisible();
  for (const width of [1440,1015,390,320]) {
    await page.setViewportSize({width,height:800});
    const controls=page.getByRole("form",{name:"提问"});
    await expect(controls).toBeInViewport();
    for (const name of ["问资料","搜索网页","帮我明确需求","开始研究"]) {
      const b=controls.getByRole("button",{name});
      await expect(b).toBeInViewport();
      expect(await b.evaluate(el=>el.getBoundingClientRect().height)).toBeLessThanOrEqual(44);
    }
    expect(await page.evaluate(()=>document.body.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await field.fill("我想了解图书馆");
  await field.dispatchEvent("keydown",{key:"Enter",isComposing:true,bubbles:true});
  await field.press("Shift+Enter");
  await expect(field).toHaveValue("我想了解图书馆\n");
  expect(outbound).toEqual([]);
});

test("saving a method from a brief submits only its reviewed example and leaves the original intact",async({page})=>{
  await page.addInitScript(b=>localStorage.setItem("campus-lumen.saved-briefs.v1",JSON.stringify([b])),{...result,note:"私有笔记"});
  const requests:unknown[]=[];
  await page.route("**/api/guide",r=>{
    requests.push(r.request().postDataJSON());
    return r.fulfill({json:{summary:"示例",facts:[],questions:[],unknowns:[],method:{name:"核实场馆",steps:"检查开放时间",sources:"官网"}}});
  });
  await page.goto("/");
  const btn=(name:string)=>page.getByRole("button",{name,exact:true});
  await btn("已保存").click();
  await page.locator(".source-panel").getByRole("button",{name:prompt,exact:true}).click();
  await btn("保存为工作流").click();
  expect(requests).toHaveLength(0);
  await page.getByLabel(/用于提炼的示例/).fill("核实预约方式");
  await btn("用模型提炼示例").click();
  await expect(page.getByLabel("工作流名称")).toHaveValue("核实场馆");
  expect(requests).toEqual([{mode:"extract",text:"核实预约方式",turns:[]}]);
  await btn("保存工作流").click();await btn("关闭").click();
  await expect(page.getByLabel("我的笔记")).toHaveValue("私有笔记");
  const saved=await page.evaluate(()=>localStorage.getItem("campus-lumen.workflows.v1"));
  expect(saved).toContain("核实场馆");expect(saved).not.toContain("私有笔记");expect(saved).not.toContain(prompt);
});
