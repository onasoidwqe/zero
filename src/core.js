export function atomic(value, decimals) {
  if (!Number.isInteger(decimals)||decimals<0||decimals>18||!/^\d{1,20}(\.\d{1,18})?$/.test(value)) throw Error('Enter a valid amount.');
  const [whole,fraction='']=value.split('.');
  if(fraction.length>decimals)throw Error('Too many decimal places.');
  const n=BigInt(whole)*10n**BigInt(decimals)+BigInt(fraction.padEnd(decimals,'0')||'0');
  if(n<=0n||n>18446744073709551615n)throw Error('Amount out of range.');
  return n.toString();
}
export function display(raw,d){const s=BigInt(raw).toString().padStart(d+1,'0');return d?s.slice(0,-d)+(s.slice(-d).replace(/0+$/,'')?'.'+s.slice(-d).replace(/0+$/,''):''):s;}
export function verify(q,p){
 if(q.inputMint!==p.inputMint||q.outputMint!==p.outputMint||q.inAmount!==p.amount||q.swapMode!=='ExactIn'||Number(q.slippageBps)!==Number(p.slippageBps))throw Error('Quote mismatch.');
 if(!/^\d+$/.test(q.outAmount)||!/^\d+$/.test(q.otherAmountThreshold)||BigInt(q.outAmount)<=0n||BigInt(q.otherAmountThreshold)<=0n||BigInt(q.otherAmountThreshold)>BigInt(q.outAmount))throw Error('Invalid quote output.');
 if(BigInt(q.otherAmountThreshold)*10000n+10000n<BigInt(q.outAmount)*BigInt(10000-Number(p.slippageBps)))throw Error('Minimum output below selected slippage.');
 if(q.platformFee&&(Number(q.platformFee.feeBps||0)!==0||BigInt(q.platformFee.amount||'0')!==0n))throw Error('Unexpected fee.');
 if(q.tipInstruction||!q.swapInstruction||String(q.transactionVersion??0)!=='0'||!Array.isArray(q.routePlan)||!q.routePlan.length)throw Error('Unsupported route.');
 return q;
}
// Reserve a small SOL buffer for fees and potential account creation, not a fee estimate.
export function portion(balance,decimals,percent,isSol=false){if(![25,50,75,100].includes(percent))throw Error('Invalid percentage.');if(!balance||balance==='0')return '0';const total=BigInt(atomic(balance,decimals));const reserve=isSol?5000000n:0n;const available=total>reserve?total-reserve:0n;return display(String(available*BigInt(percent)/100n),decimals);}
