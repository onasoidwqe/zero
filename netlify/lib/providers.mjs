import {normalizeRaydium,normalizeDflow} from './provider-utils.mjs';
const request=async(url,headers={})=>{const r=await fetch(url,{headers,signal:AbortSignal.timeout(6500)});if(!r.ok)throw Error('Provider unavailable');return r.json();};
export async function extraQuotes(p,env){
 const query=new URLSearchParams({inputMint:p.inputMint,outputMint:p.outputMint,amount:p.amount,slippageBps:p.slippageBps});
 const ray=async()=>{try{const d=await request('https://transaction-v1.raydium.io/compute/swap-base-in?'+query+'&txVersion=V0');return normalizeRaydium(d,p)||{name:'Raydium',status:'unavailable'};}catch{return {name:'Raydium',status:'unavailable'};}};
 const df=async()=>{const key=env('DFLOW_API_KEY');if(!key)return {name:'DFlow',status:'not-configured'};try{const d=await request('https://quote-api.dflow.net/quote?'+query,{'x-api-key':key});return normalizeDflow(d,p)||{name:'DFlow',status:'unavailable'};}catch{return {name:'DFlow',status:'unavailable'};}};
 return Promise.all([ray(),df()]);
}
