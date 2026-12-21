import pages from "../../data/rendered-pages.json" with {type:"json"};

// The private Vlab relay accepts fixed identifiers only. No URL, user identifier,
// search terms or account cookies are transmitted to the worker.
export async function vlabReader(url:string,signal:AbortSignal){
  const page=["jobs","research"][pages.indexOf(url)];
  if(!page)throw Error("Unsupported public page");
  const response=await fetch("http://localhost/"+page,{method:"POST",unix:process.env.LUMEN_RENDER_SOCKET!,
    redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(42000)])});
  if(!response.ok)throw Error("Renderer unavailable");
  const result=await response.json() as {page:string;text:string};
  if(result.page!==page||typeof result.text!=="string"||result.text.length<200||result.text.length>120000)
    throw Error("Invalid page");
  return result.text;
}
