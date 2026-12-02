const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const fail=(error,status=400)=>json({error},status);
const key=s=>typeof s==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
export const config={path:'/api/router',method:'GET',rateLimit:{action:'rate_limit',aggregateBy:'ip',windowSize:60,windowLimit:30}};
export default async function(req){
 const p=new URL(req.url).searchParams;const action=p.get('action');
 const apiKey=Netlify.env.get('JUPITER_API_KEY');
 if(action==='status')return json({quotes:!!apiKey,swaps:!!apiKey&&!!Netlify.env.get('SOLANA_RPC_URL')&&Netlify.env.get('ENABLE_MAINNET_SWAPS')==='true'});
 if(!apiKey)return fail('Live quotes are not configured yet.',503);
 let path,params;
 if(action==='tokens'){const q=(p.get('q')||'').trim();if(q.length<2||q.length>64||!/^[\p{L}\p{N} ._+\-]+$/u.test(q))return fail('Invalid search.');path='/tokens/v2/search';params={query:q};}
 else if(action==='build'){const inputMint=p.get('inputMint'),outputMint=p.get('outputMint'),taker=p.get('taker'),amount=p.get('amount'),slippageBps=p.get('slippageBps');if(![inputMint,outputMint,taker].every(key)||inputMint===outputMint||!/^\d{1,20}$/.test(amount||'')||BigInt(amount)<=0n||BigInt(amount)>18446744073709551615n||!['10','50','100','200','300'].includes(slippageBps))return fail('Invalid swap parameters.');path='/swap/v2/build';params={inputMint,outputMint,taker,amount,slippageBps,platformFeeBps:'0',transactionVersion:'0',computeUnitPricePercentile:'medium'};}
 else return fail('Unknown endpoint.',404);
 try{const r=await fetch('https://api.jup.ag'+path+'?'+new URLSearchParams(params),{headers:{'x-api-key':apiKey},signal:AbortSignal.timeout(10000)});const d=await r.json();return r.ok?json(d):fail(typeof d.error==='string'?d.error.slice(0,200):'No route or provider unavailable.',r.status===429?429:502);}catch{return fail('Routing provider unavailable.',502);}
}