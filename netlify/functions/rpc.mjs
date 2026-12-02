const json=(d,status=200)=>Response.json(d,{status,headers:{'cache-control':'no-store'}});
export const config={path:'/api/rpc',method:'POST',rateLimit:{action:'rate_limit',aggregateBy:'ip',windowSize:60,windowLimit:90}};
const allowed=new Set(['getBalance','getFeeForMessage','simulateTransaction','sendTransaction','getSignatureStatuses','getBlockHeight','getLatestBlockhash','getTokenAccountsByOwner','getAccountInfo']);
export default async function(req){
 const url=Netlify.env.get('SOLANA_RPC_URL');if(!url)return json({error:'Mainnet RPC is not configured.'},503);
 try{const raw=await req.text();if(raw.length>10000)return json({error:'Request too large'},400);const x=JSON.parse(raw);
 if(!x||x.jsonrpc!=='2.0'||!allowed.has(x.method)||!Array.isArray(x.params)||!['number','string'].includes(typeof x.id))return json({error:'RPC method not allowed'},400);
 if(['simulateTransaction','sendTransaction','getFeeForMessage'].includes(x.method)&&(typeof x.params[0]!=='string'||x.params[0].length>1800))return json({error:'Invalid transaction'},400);
 if(x.method==='sendTransaction'){if(Netlify.env.get('ENABLE_MAINNET_SWAPS')!=='true')return json({error:'Mainnet signing is disabled.'},403);x.params=[x.params[0],{encoding:'base64',skipPreflight:false,preflightCommitment:'confirmed',maxRetries:2}];}
 const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(x),signal:AbortSignal.timeout(10000)});return json(await r.json(),r.ok?200:502);
 }catch{return json({error:'RPC unavailable'},502);}
}