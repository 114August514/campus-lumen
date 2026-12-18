import {expect,test} from "@playwright/test";

test("two independent conversations resume in place, only the opted-in background follows a project",async({page})=>{
  const sent:string[]=[];
  await page.route("**/api/requirements/propose",route=>{
    const text=route.request().postDataJSON().text;
    sent.push(text);
    return route.fulfill({json:{goal:"核对安排",reply:"请说明希望查明的时间。",suggestions:[],questions:[]}});
  });
  await page.goto("/");
  await page.getByRole("button",{name:/项目与个人资料/}).click();
  await page.getByLabel("我的背景").fill("大学二年级");
  await page.getByRole("checkbox",{name:/一并发给模型/}).check();
  await page.getByRole("button",{name:"确认保存"}).click();
  const box=page.getByRole("textbox",{name:"你的问题",exact:true});
  async function send(value:string) {
    await box.fill(value);await box.press("Enter");
    await expect(page.getByText("请说明希望查明的时间。").last()).toBeVisible();
  }
  await send("暑期研究");
  await page.getByRole("button",{name:"新建对话"}).click();
  await send("场馆借阅");
  await page.reload();
  await page.getByRole("button",{name:"继续 暑期研究",exact:true}).click();
  await expect(page.getByText("请说明希望查明的时间。")).toBeVisible();
  await send("只看七月");
  await expect.poll(()=>sent.length).toBe(3);
  expect(sent[2]).toContain("大学二年级");
  expect(sent[2]).toContain("暑期研究");
  expect(sent[2]).not.toContain("场馆借阅");
  await page.getByRole("button",{name:/项目与个人资料/}).click();
  await page.getByRole("button",{name:"清空背景与偏好"}).click();
  await page.getByRole("button",{name:"确认保存"}).click();
  await page.getByRole("button",{name:"新建对话"}).click();
  await send("研究选课");
  expect(sent[3]).not.toContain("大学二年级");
});

test("a stopped investigation retains finished work and requires confirmation before further requests",async({page})=>{
  const q="比较校际交流项目";
  const plan={approach:"分别查询通知和费用。",publicQuery:"查交流",verifyQuery:"查费用",format:"digest"};
  const source={title:"第一份公告",url:"https://example.org/a",versionId:"a".repeat(64),acquiredAt:"2026-12-17T00:00:00Z"};
  const pass={query:"查交流",found:1,pages:[source],focus:"查证第一份公告",gap:"",cost:0,skipped:0};
  await page.route("**/api/requirements/propose",r=>r.fulfill({json:{goal:"查学校交流",plan,questions:[],suggestions:[]}}));
  const runs:unknown[]=[];
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route("**/api/research/run",async r=>{
    runs.push(r.request().postDataJSON());
    if(runs.length===1) return r.fulfill({contentType:"application/x-ndjson",body:JSON.stringify({kind:"pass",pass})+"\n"+JSON.stringify({kind:"error",message:"已中断"})+"\n"});
    await gate;
    return r.abort().catch(()=>{});
  });
  await page.goto("/");
  const box=page.getByRole("textbox",{name:"你的问题",exact:true});
  await box.fill(q);await box.press("Enter");
  await page.getByRole("button",{name:"深度研究",exact:true}).click();
  expect(runs.length).toBe(0);
  await page.getByRole("button",{name:"确认并开始研究"}).click();
  await expect(page.getByRole("button",{name:"第一份公告",exact:true})).toBeVisible();
  await page.reload();
  await page.getByRole("button",{name:"继续 "+q,exact:true}).click();
  await page.getByRole("button",{name:"调整并继续"}).click();
  await expect(page.getByRole("textbox",{name:/首轮检索/})).toBeDisabled();
  await page.getByRole("textbox",{name:/补充要求/}).fill("核对奖学金");
  await page.getByRole("textbox",{name:"交叉核查"}).fill("官方奖学金条件");
  expect(runs.length).toBe(1);
  await page.getByRole("button",{name:"确认并继续"}).click();
  await expect.poll(()=>runs.length).toBe(2);
  expect(runs[1]).toMatchObject({approved:true,amendment:"核对奖学金",completed:[pass],plan:{queries:["查交流","官方奖学金条件"]}});
  await page.getByRole("button",{name:"暂停并补充要求"}).click();
  release();
  await expect(page.getByRole("button",{name:"调整并继续"})).toBeVisible();
  await expect(page.getByRole("button",{name:"第一份公告",exact:true})).toBeVisible();
});
