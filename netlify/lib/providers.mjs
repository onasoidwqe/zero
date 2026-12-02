import {normalizeRaydium} from './provider-utils.mjs';
const request=async(url)=>{const r=await fetch(url,{signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('Provider unavailable');return r.json();};
export async function extraQuotes(p){const query=new URLSearchParams({inputMint:p.inputMint,outputMint:p.outputMint,amount:p.amount,slippageBps:p.slippageBps});try{const d=await request('https://transaction-v1.raydium.io/compute/swap-base-in?'+query+'&txVersion=V0');const q=normalizeRaydium(d,p);return q?[q]:[];}catch{return [];}}
