import React,{useEffect,useId,useState} from 'react';
import {Route,ChevronDown,ArrowRight} from 'lucide-react';
const short=s=>typeof s==='string'?s.slice(0,5)+'…'+s.slice(-4):'Unknown';
function FlowLine(){return <span aria-hidden="true" className="zr-flow"><i/></span>}
export default function RouteInspector({quote,input,output,route}){
 const [expanded,Expand]=useState(false),id=useId();
 const hops=Array.isArray(quote?.routePlan)?quote.routePlan:[];
 const available=hops.length>0;
 const label=m=>m===input.id?input.symbol:m===output.id?output.symbol:short(m);
 const names=[...new Set(hops.map(h=>h.swapInfo?.label||'Liquidity pool'))];
 useEffect(()=>{Expand(false)},[input.id,output.id,available]);
 const summary=names.length===1?names[0]:names.length>1?names.length+' venues':'Smart routing';
 return <section className="zr-routing" onKeyDown={e=>{if(e.key==='Escape'){Expand(false);e.stopPropagation();}}}>
 <button type="button" className="zr-route-button" aria-expanded={expanded&&available} aria-controls={available?id:undefined} disabled={!available} onClick={()=>Expand(v=>!v)}>
 <span className="zr-route-head"><span className="zr-route-label"><Route size={15}/> Routing</span><span className="zr-route-name">{available?(expanded?'Hide details':'View route'):'Smart routing'}{available&&<ChevronDown className={expanded?'zr-rotated':''} size={13}/>}</span></span>
 {available&&<span className="zr-overview"><span className="zr-endpoint" title={input.symbol}>{input.symbol}</span><FlowLine/><span className="zr-venue"><span className="zr-venue-name" title={names.join(' · ')}>{summary}</span>{hops.length>1&&<small>{hops.length} route steps</small>}</span><FlowLine/><span className="zr-endpoint" title={output.symbol}>{output.symbol}</span></span>}
 </button>
 {available&&expanded&&<div id={id} className="zr-details" role="region" aria-label="Quoted liquidity route"><div className="zr-details-head"><span>Route breakdown</span><small>{hops.length} {hops.length===1?'step':'steps'}</small></div><div className="zr-hops">{hops.map((h,i)=>{const s=h.swapInfo||{};const allocation=Number.isFinite(h.bps)?h.bps/100:Number.isFinite(h.percent)?h.percent:null;return <div className="zr-hop" key={String(s.ammKey||'')+'-'+i}><div className="zr-hop-meta"><strong>{s.label||'Liquidity pool'}</strong>{allocation!==null&&<small>{allocation}% of route step</small>}</div><div className="zr-hop-path"><span title={s.inputMint}>{label(s.inputMint)}</span><ArrowRight size={12}/><span title={s.outputMint}>{label(s.outputMint)}</span></div></div>})}</div><small className="zr-caption">Quoted route · not a transfer in progress</small></div>}
 </section>;
}
