import {expect,test} from "bun:test";
import {type Capture,verifiesCapture} from "../src/acquisition";
import {createApp} from "../src/server/app";
import {localChannels} from "../src/server/channels";
import {directPages,personalQuery,personalSites} from "../src/channels";

const origin="http://127.0.0.1:5254";
const headers={Origin:origin,Host:"127.0.0.1:5254","X-Lumen-Intent":"reviewed","Content-Type":"application/json"};
const query={site:"bilibili",query:"课程资料",detail:false,approved:true};
function post(app:ReturnType<typeof createApp>,data:unknown,path="personal",custom=headers){
  return app.request(origin+"/api/channels/"+path,{method:"POST",headers:custom,body:JSON.stringify(data)});
}

test("local source access is off by default, requires matching origin and explicit read scope",async()=>{
  expect(localChannels(undefined,"https://example.com")).toBeUndefined();
  expect((await post(createApp(),query)).status).toBe(404);
  let calls=0;
  const app=createApp({channels:{origin,reach:async()=>{calls++;return {items:[]}}}});
  expect((await post(app,query,"personal",{...headers,Origin:"https://example.com"})).status).toBe(403);
  for(const patch of [{site:"qq"},{approved:false},{site:"zhihu",detail:true},{query:"--help"},{action:"publish"}])
    expect((await post(app,{...query,...patch})).status).toBe(400);
  expect(calls).toBe(0);
  expect(new Set(personalSites.map(s=>s.id)).size).toBe(personalSites.length);
  for(const site of personalSites)expect(personalQuery.safeParse({...query,site:site.id}).success).toBe(true);
});

test("titles only unless authorized, no signed URLs, no profile or raw errors in results",async()=>{
  const item={title:"公开讲座",url:"https://www.bilibili.com/video/abc?private=omitted",date:"",excerpt:"简介",raw:"private"};
  const app=createApp({channels:{origin,reach:async()=>({items:[item,{...item,url:"https://example.org/abc"}]})}});
  const res=await post(app,query);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  const plain=await res.text();
  expect(plain).not.toContain("private");
  expect(plain).not.toContain("简介");
  const detailed=await (await post(app,{...query,detail:true})).json();
  expect(detailed.items[0].excerpt).toBe("简介");
  expect(detailed.items[1].excerpt).toBeUndefined();
  expect(detailed.items[1].url).toBeNull();
  const failed=createApp({channels:{origin,reach:async()=>({error:"raw upstream exception"})}});
  expect(await (await post(failed,query)).json()).toEqual({error:"UNAVAILABLE"});
});

test("public sources are pinned to one reviewed reader, never retry access failures in a browser",async()=>{
  const stored=new Map<string,Capture>();
  const staticURL=directPages.find(e=>!e.render)!.url;
  const dynamicURL=directPages.find(e=>e.render)!.url;
  const calls:string[]=[];
  const text="公开网页正文。".repeat(50);
  const app=createApp({sourceStore:{get:async id=>stored.get(id)??null,save:async c=>{stored.set(c.version.id,c);return {created:true}}},
    channels:{origin,fetchPage:async(url,init)=>{
      calls.push(url);expect(init.redirect).toBe("manual");
      return calls.length===1?new Response("",{status:403}):new Response(text, {headers:{"Content-Type":"text/plain"}});
    },render:async url=>{calls.push(url);return text;}}});
  const read=(url:string)=>post(app,{url,approved:true},"public");
  expect((await read("https://example.org/unknown")).status).toBe(400);
  expect((await read(staticURL)).status).toBe(502);
  expect(calls).toEqual([staticURL]);
  expect(stored.size).toBe(0);
  for(const url of [staticURL,dynamicURL]){
    const result=await (await read(url)).json();
    const snapshot=stored.get(result.versionId)!;
    expect(verifiesCapture(snapshot)).toBe(true);
    expect(snapshot.captureMethod).toBe(url===staticURL?"direct-http":"browser-rendered");
    expect(snapshot.source.url).toBe(url);
  }
  expect(calls).toEqual([staticURL,staticURL,dynamicURL]);
  expect(directPages.every(entry=>!!entry.name)).toBe(true);
});
