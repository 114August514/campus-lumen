import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { configuredModel } from "../../src/ai/provider";
import { proposeOpportunities, type OpportunityAnalyzer } from "../../src/ai/opportunities";
import { proposeScopedMatches, type OpportunityAssessor } from "../../src/ai/opportunity-assessment";

export type RunMode="--live"|"--replay"|"--live-missing";

/** The recorded fixtures are local model outputs for pinned public inputs,
 * never provider envelopes, environment settings, raw logs or student data. */
export async function provider(mode:RunMode, name?:string) {
  const live=mode!=="--replay";
  const root="data/captures";
  if (mode!=="--live" && !/^opportunity-run-[A-Za-z0-9]+$/u.test(name??"")) throw new Error("Pass a run directory name");
  const prior=mode!=="--live" ? join(root,name!) : undefined;
  // A typo in a recorded run name must not lead to fresh model calls.
  if (prior && !(await stat(prior)).isDirectory()) throw new Error("Expected a run directory");
  const model=live ? configuredModel().model : undefined;
  if (live) await mkdir(root,{recursive:true,mode:0o700});
  const dir=live ? await mkdtemp(join(root,"opportunity-run-")) : join(root,name!);
  console.log(JSON.stringify({mode,directory:basename(dir)}));
  let requests=0, modelCalls=0, reused=0, missing=0;
  async function run(kind:string,input:unknown,invoke:()=>Promise<unknown>) {
    const digest=createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const file=kind+"-"+digest+".json";
    if (++requests>13) throw new Error("Unexpected model request");
    let recorded:string|undefined;
    if (prior) {
      try { recorded=await readFile(join(prior,file),"utf8"); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code!=="ENOENT") throw error;
        missing++;
        if (!live) throw new Error("Missing recorded response for this exact input");
      }
    }
    if (recorded!==undefined) reused++;
    else modelCalls++;
    const output:unknown=recorded===undefined ? await invoke() : JSON.parse(recorded);
    if (live) await writeFile(join(dir,file),JSON.stringify(output),{mode:0o600,flag:"wx"});
    return output;
  }
  const opportunityAnalyzer:OpportunityAnalyzer=(window,signal)=>
    run("resolve",[window.id,window.content],()=>proposeOpportunities(model!,window,signal));
  const opportunityAssessor:OpportunityAssessor=(input,signal)=>
    run("assess",input,()=>proposeScopedMatches(model!,input,signal));
  return {opportunityAnalyzer,opportunityAssessor,stats:()=>({modelCalls,reused,missing})};
}
