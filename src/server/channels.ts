import {Hono} from "hono";
import {z} from "zod";
import {existsSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {capturePublicSource,createSourceVersionFromText,type FetchPage} from "../acquisition";
import {directPages,personalQuery,personalResults,personalSites,type PersonalQuery} from "../channels";
import {candidateSource} from "./comparison";
import type {SourceStore} from "./source-store";

type Reach=(request:PersonalQuery,signal:AbortSignal)=>Promise<unknown>;
export type ChannelAccess={origin:string;reach?:Reach;fetchPage?:FetchPage;render?:(url:string,signal:AbortSignal)=>Promise<string>};

async function render(url:string,signal:AbortSignal){
  const script=fileURLToPath(new URL("../../scripts/render-public.mjs",import.meta.url));
  const proc=Bun.spawn(["node",script,url],{
    stdout:"pipe",stderr:"ignore",stdin:"ignore",
    env:{PATH:"/usr/local/bin:/usr/bin:/bin",LANG:"C.UTF-8",CAMPUS_LUMEN_CHROMIUM:process.env.CAMPUS_LUMEN_CHROMIUM},
    signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),
  });
  const text=await new Response(proc.stdout).text();
  if(await proc.exited!==0||!text)throw new Error("Render failed");
  return text;
}

export function localChannels(home:string|undefined,origin:string|undefined):ChannelAccess|undefined {
  if(!origin||!URL.canParse(origin))return;
  const u=new URL(origin);
  if(origin!==u.origin||!["127.0.0.1","localhost","[::1]"].includes(u.hostname))return;
  const web={origin,...(process.env.CAMPUS_LUMEN_CHROMIUM?{render}:{})};
  if(!home || !existsSync(join(home,".venv/bin/agent-reach")))return web;
  const script=fileURLToPath(new URL("../../scripts/personal-query.py",import.meta.url));
  return {...web,reach:async(request,signal)=>{
    // No model keys, inherited profile settings, user content in shell commands or stderr logs.
    const env:Record<string,string>={HOME:home,PATH:join(home,".venv/bin")+":"+join(home,".agent-reach/tools/npm-global/bin")+":/usr/local/bin:/usr/bin:/bin",
      UV_CACHE_DIR:join(home,"cache"),LANG:"C.UTF-8"};
    for(const key of ["DISPLAY","WAYLAND_DISPLAY","XDG_RUNTIME_DIR","DBUS_SESSION_BUS_ADDRESS","XAUTHORITY"]){
      if(process.env[key])env[key]=process.env[key]!;
    }
    const proc=Bun.spawn(["uv","run","--offline","--no-project","--python",join(home,".venv/bin/python"),"python","-B",script],
      {cwd:home,env,stdin:new Blob([JSON.stringify(request)]),stdout:"pipe",stderr:"ignore",
        signal:AbortSignal.any([signal,AbortSignal.timeout(120000)])});
    const body=await new Response(proc.stdout).text();
    if(await proc.exited!==0)throw new Error("Local tool unavailable");
    return JSON.parse(body);
  }};
}

const errors=["NEED_LOGIN","NEED_SETUP","TIMEOUT","RATE_LIMITED","PLATFORM_BLOCKED","NOT_FOUND","BUSY"];
const code=(error:unknown)=>typeof error==="string"&&errors.includes(error)?error:"UNAVAILABLE";
const directRequest=z.strictObject({approved:z.literal(true),url:z.string()});
const allowed=new Set(directPages.filter(s=>!s.render).map(s=>s.url));
export function channelRoutes(access:ChannelAccess,store?:SourceStore){
  const app=new Hono();
  app.use("*",async(c,next)=>{
    c.header("Cache-Control","no-store");
    if(c.req.header("Origin")!==access.origin||c.req.header("Host")!==new URL(access.origin).host||
      c.req.header("X-Lumen-Intent")!=="reviewed"||c.req.header("Content-Type")!=="application/json")
      return c.json({error:"DENIED"},403);
    await next();
  });
  app.post("/public",async c=>{
    const input=directRequest.safeParse(await c.req.json().catch(()=>null));
    const entry=input.success&&directPages.find(e=>e.url===input.data.url);
    if(!entry||!store)return c.json({error:"INVALID"},400);
    try{
      if(entry.render&&!access.render)return c.json({error:"NEED_SETUP"},503);
      const source={title:entry.name,url:entry.url,kind:"public-discovery"};
      const capture=entry.render&&access.render
        ? createSourceVersionFromText(source,await access.render(entry.url,c.req.raw.signal),{captureMethod:"browser-rendered"})
        : await capturePublicSource(source,allowed,(url,init)=>(access.fetchPage??fetch)(url,{
            ...init,signal:init.signal?AbortSignal.any([c.req.raw.signal,init.signal]):c.req.raw.signal,
          }));
      c.req.raw.signal.throwIfAborted();
      await store.save(capture);
      const saved=await store.get(capture.version.id);
      if(!saved)throw new Error("Storage unavailable");
      return c.json({...candidateSource(saved),kind:saved.source.kind,characters:saved.version.content.length});
    }catch{return c.json({error:"UNAVAILABLE"},502)}
  });
  app.post("/personal",async c=>{
    const req=personalQuery.safeParse(await c.req.json().catch(()=>null));
    if(!req.success)return c.json({error:"INVALID"},400);
    if(!access.reach)return c.json({error:"NEED_SETUP"},503);
    const site=personalSites.find(s=>s.id===req.data.site)!;
    try{
      const response=z.object({items:personalResults.shape.items.optional(),error:z.string().optional()})
        .parse(await access.reach(req.data,c.req.raw.signal));
      if(!response.items)return c.json({error:code(response.error)},502);
      const items=response.items.map((item,i)=>{
        const u=item.url && URL.canParse(item.url)?new URL(item.url):null;
        const url=u&&u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&
          site.domains.some(domain=>u.hostname===domain||u.hostname.endsWith("."+domain))?u.origin+u.pathname:null;
        return {title:item.title,date:item.date,url,...(req.data.detail&&i===0?
          {excerpt:item.excerpt,error:item.error?code(item.error):undefined}:{})};
      });
      return c.json({items,site:site.id,checkedAt:new Date().toISOString()});
    }catch{return c.json({error:"UNAVAILABLE"},502)}
  });
  return app;
}
