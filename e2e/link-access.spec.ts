import {test,expect} from "@playwright/test";

test("a user can skip a gated link or resume the same source after a personal login",async({page})=>{
  const url="https://www.xiaohongshu.com/explore/sample";
  const actions:boolean[]=[];
  await page.route("**/api/health",r=>r.fulfill({json:{sourceAccess:true,personalAccess:true,linkAvailable:true}}));
  await page.route("**/api/channels/public",route=>{
    expect(route.request().postDataJSON()).toEqual({approved:true,url});
    return route.fulfill({status:401,json:{error:"AUTH_REQUIRED"}});
  });
  await page.route("**/api/channels/personal",r=>{
    const input=r.request().postDataJSON();
    expect(input.url).toBe(url);
    actions.push(input.login);
    if(actions.length===1)return r.fulfill({status:502,json:{error:"NEED_LOGIN"}});
    if(input.login)return r.fulfill({json:{opened:true}});
    return r.fulfill({json:{site:input.site,items:[{title:"登录态合成示例",date:"",url,excerpt:"不进入公开资料库"}],checkedAt:new Date().toISOString()}});
  });
  await page.goto("/");
  const click=(name:string)=>page.getByRole("button",{name,exact:true}).click();
  async function enter(){
    await click("查找来源");
    await page.getByRole("combobox",{name:"公开网址或站点名称"}).fill(url);
    await click("保存并查看原文");
  }
  await enter();
  await click("跳过此来源");
  expect(actions).toEqual([]);
  await enter();
  await click("授权本机读取");await click("登录并继续");
  await expect(page.getByRole("button",{name:"我已登录，继续"})).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("不进入公开资料库")).toBeVisible();
  expect(actions).toEqual([false,true,false]);
  await click("关闭");
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain("登录态合成示例");
});

test("a manually typed research starting point appears in the approved request and can be skipped independently",async({page})=>{
  const startUrl="https://dept.example.org/guide",query="学习指南",title="另一份可读资料";
  await page.route("**/api/health",r=>r.fulfill({json:{sourceAccess:true,linkAvailable:true}}));
  await page.route("**/api/requirements/propose",r=>r.fulfill({json:{goal:"课程准备",questions:[],suggestions:[],
    plan:{publicQuery:query,verifyQuery:"第二轮",format:"answer",approach:"核实课程要求"}}}));
  const runs:string[]=[];
  await page.route("**/api/research/run",r=>{
    runs.push(r.request().postDataJSON().plan.startUrl);
    return r.fulfill({contentType:"application/x-ndjson",body:JSON.stringify({kind:"pass",pass:{
      query,focus:"准备",gap:"",found:2,cost:0,skipped:1,waiting:[startUrl],pages:[{
        title,url:"https://public.example.org/course",versionId:"a".repeat(64),acquiredAt:"2026-12-21T00:00:00Z"
      }]}})+"\n"+JSON.stringify({kind:"error",message:"合成测试已暂停"})+"\n"});
  });
  await page.goto("/");
  const box=page.getByRole("textbox",{name:"你的问题",exact:true});
  await box.fill("如何准备课程");await box.press("Enter");
  await page.getByRole("button",{name:"深度研究",exact:true}).click();
  const start=page.getByRole("combobox",{name:/首轮优先阅读/});
  await start.fill(startUrl);await start.press("Tab");
  await expect(start).toHaveValue(startUrl);
  expect(runs).toHaveLength(0);
  await page.getByRole("button",{name:"确认并开始研究"}).click();
  await page.getByRole("button",{name:"跳过此来源"}).click();
  await expect(page.getByRole("button",{name:title})).toBeVisible();
  await expect(page.getByText(/需要账号/)).toHaveCount(0);
  expect(runs).toEqual([startUrl]);
});
