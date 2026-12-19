import {expect,test} from "@playwright/test";

test("campus-only reading checks the original and reopens without contacting a model or web search",async({page})=>{
  const snapshot="4".repeat(64);
  const source={title:"校园测试资料",url:"https://example.ustc.edu.cn/guide",versionId:"c".repeat(64),acquiredAt:"2026-12-18T10:00:00Z"};
  const quote="请提前预约。";
  const publisher="合成资料";
  const documentId="a".repeat(16);
  const calls:string[]=[];
  await page.route("**/api/**",async route=>{
    const request=route.request();
    const path=new URL(request.url()).pathname;
    if(request.method()==="POST")calls.push(path);
    if(path==="/api/health")return route.fulfill({json:{status:"ok",campusAvailable:true}});
    if(path==="/api/campus/search")return route.fulfill({json:{snapshot,total:1,count:1,allowExternalModel:false,
      results:[{url:source.url,title:source.title,publishedAt:null,author:publisher,providerResultId:documentId}]}});
    if(path==="/api/campus/read"){
      expect(request.postDataJSON()).toEqual({query:"预约",snapshot,urls:[source.url]});
      return route.fulfill({json:{
        id:"80ffb82d-8e5c-4cf3-bd42-825e6108cc4a",createdAt:source.acquiredAt,mode:"reading",goal:"预约",
        reading:{format:"digest",processing:"local-only",campus:{snapshot,documents:[{documentId,publisher,publishedAt:null,format:"html"}]},
          answer:{passages:[{text:quote,references:["1.1"]}],unanswered:[]}},
        choices:[{name:source.title,members:[{source,excerpts:[{sourceVersionId:source.versionId,start:0,end:quote.length,quote}],
          findings:[],incomplete:false}]}],requirements:[],note:"",turns:[],
      }});
    }
    if(path==="/api/campus/versions/"+source.versionId)return route.fulfill({json:{versionId:source.versionId,content:quote}});
    return route.abort();
  });
  await page.goto("/");
  const tools=page.getByRole("form",{name:"提问"});
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:840});
    await expect(tools.getByRole("button",{name:"校内资料"})).toBeVisible();
    const actions=tools.getByRole("button",{name:/^(校内资料|问资料|搜索网页)$/});
    await expect(actions).toHaveText(["校内资料","问资料","搜索网页"]);
    const styles=await actions.evaluateAll(items=>items.map(el=>{
      const style=getComputedStyle(el);
      const icon=el.querySelector("svg");
      const box=el.getBoundingClientRect();
      return [style.color,style.fontSize,style.fontWeight,style.lineHeight,box.y,box.height,icon?.getBoundingClientRect().width??0];
    }));
    expect(styles[1]).toEqual(styles[0]);
    expect(styles[2]).toEqual(styles[0]);
    expect(await tools.evaluate(form=>form.scrollWidth<=form.clientWidth)).toBe(true);
  }
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole("textbox",{name:"你的问题",exact:true}).fill("预约");
  await page.getByRole("button",{name:"校内资料",exact:true}).click();
  await expect(page.getByText(/仅获本机检索授权/)).toBeVisible();
  await expect(page.getByText(/发给已配置模型整理回答/)).toHaveCount(0);
  await page.getByRole("button",{name:"分析 "+source.title}).click();
  const reader=page.getByRole("dialog",{name:"校内资料摘录"});
  await expect(reader.getByText(/仅在本机处理/)).toBeVisible();
  await expect(reader.getByRole("button",{name:"发送追问"})).toHaveCount(0);
  await reader.getByRole("button",{name:"保存成果"}).click();
  await expect(reader.getByText("已存本机")).toBeVisible();
  await page.reload();
  await page.getByRole("button",{name:"已保存",exact:true}).click();
  await page.locator(".source-panel").getByRole("button",{name:"预约",exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  await reader.getByRole("button",{name:"核查引文 1.1"}).click();
  await expect(page.getByRole("dialog",{name:"核对原文"}).locator("mark")).toHaveText(quote);
  expect(calls).toEqual(["/api/campus/search","/api/campus/read"]);
});
