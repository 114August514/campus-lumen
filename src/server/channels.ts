import {readLinks,readViaVlab} from "./link-reader";
import {PublicLink,type PublicReader} from "../public-link";
import {createHash} from "node:crypto";
import {ReadingDraft,type Researcher} from "../research";
import {Hono} from "hono";
import {z} from "zod";
import {existsSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {capturePublicSource,createSourceVersionFromText,type FetchPage} from "../acquisition";
import {directPages,personalAnalysis,personalLink,personalQuery,personalResults,personalSites,type PersonalQuery} from "../channels";
import {candidateSource} from "./comparison";
import type {SourceStore} from "./source-store";

type Reach=(request:PersonalQuery|z.infer<typeof personalLink>,signal:AbortSignal)=>Promise<unknown>;
export type ChannelAccess={origin:string;reader?:PublicReader;reach?:Reach;fetchPage?:FetchPage;render?:(url:string,signal:AbortSignal)=>Promise<string>};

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
  const web={origin,...(process.env.CAMPUS_LUMEN_VLAB_READER==="1"?{reader:readViaVlab}:{}),...(process.env.CAMPUS_LUMEN_CHROMIUM?{render}:{})};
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
const directRequest=z.strictObject({approved:z.literal(true),url:PublicLink});
const allowed=new Set(directPages.filter(s=>!s.render).map(s=>s.url));
const fingerprint=(text:string)=>createHash("sha256").update(text).digest("hex");
export function channelRoutes(access:ChannelAccess,store?:SourceStore,researcher?:Researcher){
  // Loopback only. Keep a short-lived single-use fingerprint, never account text or cookies.
  const reviews=new Map<string,{digest:string;checkedAt:string}>();
  const loginRequests=new Set<string>();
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
    if(!input.success||!store)return c.json({error:"INVALID"},400);
    const entry=directPages.find(e=>e.url===input.data.url);
    if(access.reader){
      const {url}=input.data;
      const [result]=await readLinks([{url,title:entry?.name??new URL(url).hostname,kind:"public-discovery"}],
        access.reader,store,c.req.raw.signal);
      if(result?.status==="login")return c.json({error:"AUTH_REQUIRED"},401);
      if(result?.status!=="ok")return c.json({error:result?.status==="blocked"?"BLOCKED":"UNAVAILABLE"},502);
      return c.json({...result.source,characters:result.characters});
    }
    if(!entry)return c.json({error:"INVALID"},400);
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
    const req=z.union([personalQuery,personalLink]).safeParse(await c.req.json().catch(()=>null));
    if(!req.success)return c.json({error:"INVALID"},400);
    if(!access.reach)return c.json({error:"NEED_SETUP"},503);
    const site=personalSites.find(s=>s.id===req.data.site)!;
    if("login" in req.data && req.data.login && !loginRequests.delete(req.data.url))return c.json({error:"DENIED"},403);
    try{
      const response=z.object({opened:z.boolean().optional(),items:personalResults.shape.items.optional(),error:z.string().optional()})
        .parse(await access.reach(req.data,c.req.raw.signal));
      if(response.opened&&"login" in req.data&&req.data.login)return c.json({opened:true});
      if("url" in req.data){
        const {url}=req.data;
        if(response.error==="NEED_LOGIN"){
          loginRequests.add(url);
          setTimeout(()=>loginRequests.delete(url),120_000).unref();
        }else loginRequests.delete(url);
      }
      if(!response.items)return c.json({error:code(response.error)},502);
      const checkedAt=new Date().toISOString();
      const items=response.items.map((item,i)=>{
        const u=item.url && URL.canParse(item.url)?new URL(item.url):null;
        const url=u&&u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&
          site.domains.some(domain=>u.hostname===domain||u.hostname.endsWith("."+domain))?u.origin+u.pathname:null;
        let reviewId:string|undefined;
        if(i===0 && req.data.detail && researcher && url && item.excerpt && item.allowExternalModel!==false && !item.error){
          const id=crypto.randomUUID();
          reviews.set(id,{digest:fingerprint(item.excerpt),checkedAt});
          setTimeout(()=>reviews.delete(id),600_000).unref();
          reviewId=id;
        }
        return {title:item.title,date:item.date,url,reviewId,...(req.data.detail&&i===0?
          {excerpt:item.excerpt,error:item.error?code(item.error):undefined}:{})};
      });
      return c.json({items,site:site.id,checkedAt});
    }catch{return c.json({error:"UNAVAILABLE"},502)}
  });
  app.post("/personal/analyze",async c=>{
    const input=personalAnalysis.safeParse(await c.req.json().catch(()=>null));
    if(!input.success||!access.reach||!researcher)return c.json({error:"DENIED"},403);
    const {reviewId,original,excerpt,question}=input.data;
    const review=reviews.get(reviewId);
    if(!review||review.digest!==fingerprint(original))return c.json({error:"INVALID_SCOPE"},403);
    reviews.delete(reviewId);
    try{
      const answer=ReadingDraft.parse(await researcher({question,format:"answer",documents:[
        {id:"D1",title:"所选摘录",acquiredAt:review.checkedAt.slice(0,10),text:excerpt},
      ]},c.req.raw.signal));
      for(const p of answer.passages)for(const ref of p.citations){
        const start=ref.start??excerpt.indexOf(ref.quote);
        if(ref.document!=="D1"||start<0||!excerpt.startsWith(ref.quote,start))throw new Error("Invalid quote");
      }
      if(!answer.passages.length&&!answer.unanswered.length)throw new Error("Empty response");
      return c.json(answer);
    }catch{return c.json({error:"UNAVAILABLE"},502);}
  });
  return app;
}
