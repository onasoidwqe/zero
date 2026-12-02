import {normalizeRaydium,normalizePump} from './provider-utils.mjs';
const request=async(url,headers={})=>{const r=await fetch(url,{headers,signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('Provider unavailable');return r.json();};
export async function extraQuotes(p,env){
 const query=new URLSearchParams({inputMint:p.inputMint,outputMint:p.outputMint,amount:p.amount,slippageBps:p.slippageBps});
 const ray=async()=>{try{const d=await request('https://transaction-v1.raydium.io/compute/swap-base-in?'+query+'&txVersion=V0');return normalizeRaydium(d,p)||{name:'Raydium',status:'unavailable'};}catch{return {name:'Raydium',status:'unavailable'};}};
 const pump=async()=>{try{const key=env('JUPITER_API_KEY');if(!key||!p.taker)return {name:'Pump.fun',status:'unavailable'};const params=new URLSearchParams(query);params.set('taker',p.taker);params.set('dexes','Pump.fun,Pump.fun AMM');params.set('platformFeeBps','0');const d=await request('https://api.jup.ag/swap/v2/build?'+params,{'x-api-key':key});return normalizePump(d,p)||{name:'Pump.fun',status:'unavailable'};}catch{return {name:'Pump.fun',status:'unavailable'};}};
 return Promise.all([ray(),pump()]);
}
