import {expect,test} from "@playwright/test";

test("personal lookup is one-shot, starts blank, and disappears on close",async({page})=>{
  const posts:unknown[]=[];
  await page.route("**/api/**",route=>{
    const request=route.request();
    if(request.url().endsWith("/api/health"))
      return route.fulfill({json:{status:"ok",sourceAccess:true,personalAccess:true,renderAvailable:true}});
    if(request.method()==="POST")posts.push(request.postDataJSON());
    if(request.url().endsWith("/channels/personal"))
      return route.fulfill({json:{site:"bilibili",checkedAt:"2026-12-21T00:00:00Z",
        items:[{title:"隔离测试讲座",date:"",url:null,excerpt:"合成简介"}]}});
    return route.abort();
  });
  await page.goto("/");
  await page.getByRole("textbox",{name:"你的问题",exact:true}).fill("不应带入的个人背景");
  await page.getByRole("button",{name:"查找来源"}).click();
  const dialog=page.getByRole("dialog",{name:"查找来源"});
  await dialog.getByRole("tab",{name:"个人渠道"}).click();
  const query=dialog.getByRole("textbox",{name:"站内检索词"});
  await expect(query).toHaveValue("");
  await dialog.getByRole("combobox",{name:"平台"}).click();
  await page.getByRole("option",{name:"B 站"}).click();
  const detail=dialog.getByRole("checkbox");
  await expect(detail).not.toBeChecked();
  await detail.check();await query.fill("合成查询");
  expect(posts).toHaveLength(0);
  await dialog.getByRole("button",{name:"授权本次查询"}).click();
  await expect(dialog.getByText("合成简介")).toBeVisible();
  expect(posts).toEqual([{approved:true,site:"bilibili",query:"合成查询",detail:true}]);
  await page.setViewportSize({width:390,height:844});
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await dialog.getByRole("button",{name:"关闭"}).click();
  await page.getByRole("button",{name:"打开导航"}).click();
  await page.getByRole("button",{name:"查找来源"}).click();
  await dialog.getByRole("tab",{name:"个人渠道"}).click();
  await expect(query).toHaveValue("");
  await expect(dialog.getByText("合成简介")).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain("合成");
  expect(posts).toHaveLength(1);
});
