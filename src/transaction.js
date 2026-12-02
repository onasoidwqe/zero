import {validateWalletMessage} from './wallet-guard.js';
import {Connection,PublicKey,TransactionInstruction,TransactionMessage,VersionedTransaction,ComputeBudgetProgram} from '@solana/web3.js';
import {Buffer} from 'buffer';
export const rpc=new Connection(location.origin+'/api/rpc','confirmed');
const ix=x=>new TransactionInstruction({programId:new PublicKey(x.programId),keys:x.accounts.map(a=>({pubkey:new PublicKey(a.pubkey),isSigner:a.isSigner,isWritable:a.isWritable})),data:Buffer.from(x.data,'base64')});
const MAX_TX_BYTES=1232;
function checkedBytes(tx){
 let bytes;try{bytes=tx.serialize();}catch{throw Error('Transaction is too large to safely sign. Request a new route.');}
 if(bytes.length>MAX_TX_BYTES)throw Error('Transaction is too large to safely sign. Request a new route.');
 return bytes;
}
export function simulationReason(err){
 if(err==='BlockhashNotFound')return 'Transaction expired. Get a fresh quote.';
 if(err==='InsufficientFundsForFee')return 'Not enough SOL to pay the network fee.';
 if(err==='AccountNotFound')return 'A required account is missing. Check wallet balance and refresh the quote.';
 if(err?.InstructionError){
  const [index,detail]=err.InstructionError;
  if(detail?.Custom===6001)return 'Price changed beyond your slippage tolerance. Get a fresh quote.';
  if(detail?.Custom===6024||detail==='InsufficientFunds')return 'Insufficient funds for the swap or account creation. Leave enough SOL for fees and rent.';
  return 'Route instruction '+(index+1)+' failed ('+(detail?.Custom!=null?'program error '+detail.Custom:typeof detail==='string'?detail:'instruction error')+'). Get a fresh quote.';
 }
 return 'Transaction simulation failed ('+(typeof err==='string'?err:'RPC execution error')+'). Get a fresh quote.';
}
export async function checkExactTransaction(tx,{connection=rpc,signed=false}={}){
 checkedBytes(tx);
 const fee=await connection.getFeeForMessage(tx.message,'confirmed');
 if(fee.value===null||fee.value>200000)throw Error('Transaction expired or network fee above safety cap. Request a fresh quote.');
 const sim=await connection.simulateTransaction(tx,{sigVerify:signed,replaceRecentBlockhash:false,commitment:'confirmed'});
 if(sim.value.err)throw Error((signed?'Signed transaction failed simulation. Nothing was sent. ':'Transaction failed simulation. ')+simulationReason(sim.value.err));
 return fee.value;
}
export async function prepare(q,p){
 const payer=new PublicKey(p.taker);
 // Resolve lookup tables against mainnet, not just the provider's metadata.
 const alts=await Promise.all(Object.entries(q.addressesByLookupTableAddress||{}).map(async ([k,a])=>{
  const {value}=await rpc.getAddressLookupTable(new PublicKey(k),{commitment:'confirmed'});
  if(!value||!value.isActive()||!Array.isArray(a)||a.some((x,i)=>value.state.addresses[i]?.toBase58()!==x))throw Error('Route lookup table unavailable or changed. Request a fresh quote.');
  return value;
 }));
 // Use a recent confirmed blockhash from the same RPC that simulates and submits.
 const bh=await rpc.getLatestBlockhash('confirmed'),blockhash=bh.blockhash;
 const body=[...(q.setupInstructions||[]),q.swapInstruction,...(q.cleanupInstruction?[q.cleanupInstruction]:[]),...(q.otherInstructions||[])].map(ix);
 if(body.some(i=>i.keys.some(k=>k.isSigner&&!k.pubkey.equals(payer))))throw Error('Unexpected signer.');
 let micro=0n;for(const x of q.computeBudgetInstructions||[]){const d=Buffer.from(x.data,'base64');if(x.programId!==ComputeBudgetProgram.programId.toBase58()||d.length!==9||d[0]!==3)throw Error('Unexpected compute instruction.');micro=d.readBigUInt64LE(1);if(micro>100000n)micro=100000n;}
 const make=units=>new VersionedTransaction(new TransactionMessage({payerKey:payer,recentBlockhash:blockhash,instructions:[ComputeBudgetProgram.setComputeUnitLimit({units}),ComputeBudgetProgram.setComputeUnitPrice({microLamports:micro}),...body]}).compileToV0Message(alts));
 const estimate=make(1400000);checkedBytes(estimate);const sim=await rpc.simulateTransaction(estimate,{sigVerify:false,replaceRecentBlockhash:false,commitment:'confirmed'});if(sim.value.err)throw Error(simulationReason(sim.value.err));
 const tx=make(Math.min(1400000,Math.ceil((sim.value.unitsConsumed||1400000)*1.2)+30000));const fee=await checkExactTransaction(tx);
 return {tx,fee,lastValidBlockHeight:bh.lastValidBlockHeight};
}
function base58(bytes){const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';let n=0n;for(const b of bytes)n=n*256n+BigInt(b);let s='';while(n){s=alphabet[Number(n%58n)]+s;n/=58n;}for(const b of bytes){if(b!==0)break;s='1'+s;}return s;}
export async function signAndSubmit(wallet,account,tx,onSignature,connection=rpc){
 const original=VersionedTransaction.deserialize(checkedBytes(tx));
 if(original.message.header.numRequiredSignatures!==1||original.message.staticAccountKeys[0]?.toBase58()!==account.address||original.signatures.some(s=>s.some(b=>b!==0)))throw Error('Unexpected fee payer, signer or existing signature. Nothing was sent.');
 // Simulate the exact reviewed message with its real blockhash immediately before signing.
 await checkExactTransaction(original,{connection});
 const [s]=await wallet.features['solana:signTransaction'].signTransaction({account,chain:'solana:mainnet',transaction:checkedBytes(original)});
 if(!s?.signedTransaction)throw Error('Wallet returned no signed transaction.');
 const signed=VersionedTransaction.deserialize(s.signedTransaction);
 if(!signed.signatures[0]||signed.signatures[0].every(b=>b===0)||signed.message.staticAccountKeys[0]?.toBase58()!==account.address)throw Error('Wallet signature missing or fee payer changed. Transaction not sent.');
 const unchanged=Buffer.from(signed.message.serialize()).equals(Buffer.from(original.message.serialize()));
 if(!unchanged){
 const lookupKeys=[...new Set([...original.message.addressTableLookups,...(signed.message.addressTableLookups||[])].map(x=>x.accountKey.toBase58()))];
 const tables=await Promise.all(lookupKeys.map(async k=>{const r=await connection.getAddressLookupTable(new PublicKey(k),{commitment:'confirmed'});if(!r.value)throw Error('Unable to verify wallet address lookup table. Transaction not sent.');return r.value;}));
 validateWalletMessage(original.message,signed.message,tables);
 }
 // Always verify the actual signed bytes, including any validated wallet safety instructions.
 // Never remove or rewrite the wallet's protections.
 await checkExactTransaction(signed,{connection,signed:true});
 const sig=base58(signed.signatures[0]);
 let returned;try{returned=await connection.sendRawTransaction(checkedBytes(signed),{skipPreflight:false,preflightCommitment:'confirmed'});}catch(e){
  // Explicit preflight rejection means the node did not forward these bytes. A transport failure is ambiguous.
  if(/transaction simulation failed|transaction signature verification failure|signature verification failed/i.test(String(e?.message||'')))throw Error('Network rejected the transaction before broadcast. '+String(e.message).split('Logs:')[0].slice(0,240));
  onSignature(sig,{acknowledged:false});return sig;
 }
 onSignature(sig,{acknowledged:returned===sig});return sig;
}
export async function confirmationStatus(sig,height,connection=rpc){
 const status=async()=>(await connection.getSignatureStatuses([sig],{searchTransactionHistory:true})).value[0];
 const terminal=s=>['confirmed','finalized'].includes(s?.confirmationStatus)?(s.err?'failed':'confirmed'):null;
 const first=await status();const result=terminal(first);if(result)return result;
 // Only unlock after finalized block height has passed validity and a second history query finds no transaction.
 if(!first&&Number.isSafeInteger(height)&&await connection.getBlockHeight('finalized')>height){
  const again=await status();return terminal(again)||(!again?'expired':'pending');
 }
 return 'pending';
}
export async function confirm(sig,height,onUncertain=()=>{}){
 let attempts=0;
 for(;;){
  try{const state=await confirmationStatus(sig,height);if(state!=='pending')return state;}catch{}
  if(++attempts%20===0)onUncertain();
  await new Promise(r=>setTimeout(r,3000));
 }
}