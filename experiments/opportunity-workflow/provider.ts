import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { configuredModel } from "../../src/ai/provider";
import { proposeOpportunities, type OpportunityAnalyzer } from "../../src/ai/opportunities";
import { proposeScopedMatches, type OpportunityAssessor } from "../../src/ai/opportunity-assessment";

/** The recorded fixtures are local model outputs for pinned public inputs,
 * never provider envelopes, environment settings, raw logs or student data. */
export async function provider(mode:"--live"|"--replay", name?:string) {
  const live=mode==="--live";
  const root="data/captures";
  if (!live && !/^opportunity-run-[A-Za-z0-9]+$/u.test(name??"")) throw new Error("Pass a run directory name");
  const model=live ? configuredModel().model : undefined;
  if (live) await mkdir(root,{recursive:true,mode:0o700});
  const dir=live ? await mkdtemp(join(root,"opportunity-run-")) : join(root,name!);
  console.log(JSON.stringify({mode,directory:basename(dir)}));
  let calls=0;
  async function run(kind:string,input:unknown,invoke:()=>Promise<unknown>) {
    const digest=createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const path=join(dir,kind+"-"+digest+".json");
    if (++calls>13) throw new Error("Unexpected model request");
    if (!live) return JSON.parse(await readFile(path,"utf8")) as unknown;
    const output=await invoke();
    await writeFile(path,JSON.stringify(output),{mode:0o600,flag:"wx"});
    return output;
  }
  const opportunityAnalyzer:OpportunityAnalyzer=(window,signal)=>
    run("resolve",[window.id,window.content],()=>proposeOpportunities(model!,window,signal));
  const opportunityAssessor:OpportunityAssessor=(input,signal)=>
    run("assess",input,()=>proposeScopedMatches(model!,input,signal));
  return {opportunityAnalyzer,opportunityAssessor,count:()=>calls};
}
