const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const fail=(error,status=400)=>json({error},status);
const key=s=>typeof s==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
export const config={path:'/api/router',method:'GET',rateLimit:{action:'rate_limit',aggregateBy:'ip',windowSize:60,windowLimit:30}};
export default async function(req){
 const p=new URL(req.url).searchParams;const action=p.get('action');
 const apiKey=Netlify.env.get('JUPITER_API_KEY');
 if(action==='status'){
  const rpcUrl=Netlify.env.get('SOLANA_RPC_URL');
  const jup=async()=>{if(!apiKey)return 'Missing Jupiter API key';try{const r=await fetch('https://api.jup.ag/tokens/v2/search?query=So11111111111111111111111111111111111111112',{headers:{'x-api-key':apiKey},signal:AbortSignal.timeout(6500)});if(!r.ok)return 'Jupiter HTTP '+r.status;const d=await r.json();return Array.isArray(d)&&d.some(t=>t.id==='So11111111111111111111111111111111111111112')?'ok':'Unexpected Jupiter response';}catch{return 'Jupiter connection failed';}};
  const rpc=async()=>{if(!rpcUrl)return 'Missing Solana RPC URL';try{const r=await fetch(rpcUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getSlot',params:[{commitment:'confirmed'}]}),signal:AbortSignal.timeout(6500)});if(!r.ok)return 'RPC HTTP '+r.status;const d=await r.json();return Number.isSafeInteger(d.result)?'ok':'RPC rejected request';}catch{return 'RPC connection failed';}};
  const [jupiter,rpcStatus]=await Promise.all([jup(),rpc()]);return json({quotes:jupiter==='ok',rpcReady:rpcStatus==='ok',swaps:jupiter==='ok'&&rpcStatus==='ok'&&Netlify.env.get('ENABLE_MAINNET_SWAPS')==='true',jupiter,rpc:rpcStatus});
 }
 if(!apiKey)return fail('Live quotes are not configured yet.',503);
 let path,params;
 if(action==='tokens'){const q=(p.get('q')||'').trim();if(q.length<2||q.length>64||!/^[\p{L}\p{N} ._+\-]+$/u.test(q))return fail('Invalid search.');path='/tokens/v2/search';params={query:q};}
 else if(action==='build'){const inputMint=p.get('inputMint'),outputMint=p.get('outputMint'),taker=p.get('taker'),amount=p.get('amount'),slippageBps=p.get('slippageBps');if(![inputMint,outputMint,taker].every(key)||inputMint===outputMint||!/^\d{1,20}$/.test(amount||'')||BigInt(amount)<=0n||BigInt(amount)>18446744073709551615n||!['10','50','100','200','300'].includes(slippageBps))return fail('Invalid swap parameters.');path='/swap/v2/build';params={inputMint,outputMint,taker,amount,slippageBps,platformFeeBps:'0',transactionVersion:'0',computeUnitPricePercentile:'medium'};}
 else return fail('Unknown endpoint.',404);
 try{const r=await fetch('https://api.jup.ag'+path+'?'+new URLSearchParams(params),{headers:{'x-api-key':apiKey},signal:AbortSignal.timeout(10000)});const d=await r.json();if(r.ok)return json(d);if(r.status===401||r.status===403)return fail('Jupiter rejected the server credentials (HTTP '+r.status+').',502);if(r.status===429)return fail('Jupiter rate limit reached. Retry shortly.',429);return fail('Jupiter HTTP '+r.status+': '+(typeof d.error==='string'?d.error.slice(0,160).replace(/[A-Za-z0-9_-]{45,}/g,'[redacted]'):'No route or provider unavailable.'),502);}catch{return fail('Routing provider unavailable.',502);}
}