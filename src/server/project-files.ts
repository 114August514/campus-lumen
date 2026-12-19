import {fileURLToPath} from "node:url";
import {Hono} from "hono";
import {bodyLimit} from "hono/body-limit";
import {z} from "zod";
import {Brief} from "../brief";
import {FileFormat,FileQuestion,ProjectFile,fileOrigin} from "../project-files";
import {Evidence} from "../domain";

const raw=z.object({document_id:z.string(),body_sha256:z.string(),quote:z.string().min(1).max(1000),
  start:z.int().nonnegative(),end:z.int().positive()});
const limit=10*1024*1024;

export function localFileRoutes(project?:string) {
  const api=new Hono();
  api.use("*",bodyLimit({maxSize:limit+65536,onError:c=>c.json({error:"File too large"},413)}));
  async function run(action:string,data:Blob,signal:AbortSignal){
    if(!project)throw new Error("Parser unavailable");
    const helper=fileURLToPath(new URL("../../scripts/read-file.py",import.meta.url));
    const p=Bun.spawn(["uv","run","--offline","--no-sync","--project",project,"python","-B",helper,action],{
      stdin:data,stdout:"pipe",stderr:"ignore",signal:AbortSignal.any([signal,AbortSignal.timeout(55_000)]),
      env:{HOME:process.env.HOME,PATH:process.env.PATH,PYTHONNOUSERSITE:"1"},
    });
    const [code,body]=await Promise.all([p.exited,new Response(p.stdout).text()]);
    if(code!==0)throw new Error("No readable file");
    return JSON.parse(body) as unknown;
  }
  api.post("/parse",async c=>{
    if(!project)return c.json({error:"Parser not configured"},503);
    const data=await c.req.formData().catch(()=>null);
    const file=data?.get("file");
    if(!(file instanceof File) || !file.size || file.size>limit)return c.json({error:"Invalid upload"},400);
    const format=FileFormat.safeParse(file.name.split(".").at(-1)?.toLowerCase());
    if(!format.success)return c.json({error:"Unsupported type"},415);
    try{
      const parsed=await run(format.data,file,c.req.raw.signal);
      return c.json(ProjectFile.parse({...parsed as object,format:format.data,
        title:file.name.slice(0,250),acquiredAt:new Date().toISOString()}));
    }catch{return c.json({error:"Unreadable file"},422);}
  });
  api.post("/read",async c=>{
    const input=FileQuestion.safeParse(await c.req.json().catch(()=>null));
    if(!input.success)return c.json({error:"Invalid selection"},400);
    try{
      const {files,question}=input.data;
      const items=raw.array().max(3).array().length(files.length)
        .parse(await run("extract",new Blob([JSON.stringify(input.data)]),c.req.raw.signal));
      const choices=files.map((file,i)=>{
        const chars=Array.from(file.text);
        const excerpts=items[i]!.slice(0,files.length>2?2:3).map(e=>{
          if(file.versionId!==e.document_id || file.versionId!==e.body_sha256 || e.end>chars.length ||
            chars.slice(e.start,e.end).join("")!==e.quote)throw new Error("Wrong file");
          const start=chars.slice(0,e.start).join("").length;
          return Evidence.parse({sourceVersionId:file.versionId,start,end:start+e.quote.length,quote:e.quote});
        });
        return {name:file.title,members:[{source:{title:file.title,versionId:file.versionId,url:fileOrigin(file.versionId),
          acquiredAt:file.acquiredAt},excerpts,findings:[],incomplete:file.status==="partial"}]};
      });
      const passages=choices.flatMap((choice,i)=>choice.members[0]!.excerpts.map((e,j)=>({text:e.quote,references:[(i+1)+"."+(j+1)]})));
      const unanswered=choices.filter(c=>!c.members[0]!.excerpts.length).map(c=>"《"+c.name+"》未定位到原句，请查看原文。");
      return c.json(Brief.parse({id:crypto.randomUUID(),createdAt:new Date().toISOString(),mode:"reading",
        goal:question,choices,requirements:[],turns:[],note:"",reading:{files:true,format:"digest",answer:{passages,unanswered}}}));
    }catch{return c.json({error:"Unverified file"},422);}
  });
  return api;
}
