import {validateWalletMessage} from './wallet-guard.js';
import {Connection,PublicKey,TransactionInstruction,TransactionMessage,VersionedTransaction,AddressLookupTableAccount,ComputeBudgetProgram} from '@solana/web3.js';
import {Buffer} from 'buffer';
export const rpc=new Connection(location.origin+'/api/rpc','confirmed');
const ix=x=>new TransactionInstruction({programId:new PublicKey(x.programId),keys:x.accounts.map(a=>({pubkey:new PublicKey(a.pubkey),isSigner:a.isSigner,isWritable:a.isWritable})),data:Buffer.from(x.data,'base64')});
export async function prepare(q,p){
 const payer=new PublicKey(p.taker),bh=q.blockhashWithMetadata;
 const blockhash=new PublicKey(Uint8Array.from(bh.blockhash)).toBase58();
 const alts=Object.entries(q.addressesByLookupTableAddress||{}).map(([k,a])=>new AddressLookupTableAccount({key:new PublicKey(k),state:{deactivationSlot:18446744073709551615n,lastExtendedSlot:0,lastExtendedSlotStartIndex:0,authority:undefined,addresses:a.map(x=>new PublicKey(x))}}));
 const body=[...(q.setupInstructions||[]),q.swapInstruction,...(q.cleanupInstruction?[q.cleanupInstruction]:[]),...(q.otherInstructions||[])].map(ix);
 if(body.some(i=>i.keys.some(k=>k.isSigner&&!k.pubkey.equals(payer))))throw Error('Unexpected signer.');
 let micro=0n;for(const x of q.computeBudgetInstructions||[]){const d=Buffer.from(x.data,'base64');if(x.programId!==ComputeBudgetProgram.programId.toBase58()||d.length!==9||d[0]!==3)throw Error('Unexpected compute instruction.');micro=d.readBigUInt64LE(1);if(micro>100000n)micro=100000n;}
 const make=units=>new VersionedTransaction(new TransactionMessage({payerKey:payer,recentBlockhash:blockhash,instructions:[ComputeBudgetProgram.setComputeUnitLimit({units}),ComputeBudgetProgram.setComputeUnitPrice({microLamports:micro}),...body]}).compileToV0Message(alts));
 const sim=await rpc.simulateTransaction(make(1400000),{sigVerify:false,replaceRecentBlockhash:true,commitment:'confirmed'});if(sim.value.err)throw Error('Simulation failed. Check balance, route and slippage.');
 const tx=make(Math.min(1400000,Math.ceil((sim.value.unitsConsumed||1400000)*1.2)+30000));const fee=await rpc.getFeeForMessage(tx.message,'confirmed');if(fee.value===null||fee.value>200000)throw Error('Quote expired or network fee above safety cap.');
 return {tx,fee:fee.value,lastValidBlockHeight:bh.lastValidBlockHeight};
}
function base58(bytes){const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';let n=0n;for(const b of bytes)n=n*256n+BigInt(b);let s='';while(n){s=alphabet[Number(n%58n)]+s;n/=58n;}for(const b of bytes){if(b!==0)break;s='1'+s;}return s;}
export async function signAndSubmit(wallet,account,tx,onSignature){
 const original=VersionedTransaction.deserialize(tx.serialize());
 const [s]=await wallet.features['solana:signTransaction'].signTransaction({account,chain:'solana:mainnet',transaction:original.serialize()});
 if(!s?.signedTransaction)throw Error('Wallet returned no signed transaction.');
 const signed=VersionedTransaction.deserialize(s.signedTransaction);
 if(!signed.signatures[0]||signed.signatures[0].every(b=>b===0)||signed.message.staticAccountKeys[0]?.toBase58()!==account.address)throw Error('Wallet signature missing or fee payer changed. Transaction not sent.');
 const unchanged=Buffer.from(signed.message.serialize()).equals(Buffer.from(original.message.serialize()));
 if(!unchanged){
 const lookupKeys=[...new Set([...original.message.addressTableLookups,...(signed.message.addressTableLookups||[])].map(x=>x.accountKey.toBase58()))];
 const tables=await Promise.all(lookupKeys.map(async k=>{const r=await rpc.getAddressLookupTable(new PublicKey(k),{commitment:'confirmed'});if(!r.value)throw Error('Unable to verify wallet address lookup table. Transaction not sent.');return r.value;}));
 validateWalletMessage(original.message,signed.message,tables);
 const fee=await rpc.getFeeForMessage(signed.message,'confirmed');
 if(fee.value===null||fee.value>200000)throw Error('Wallet-adjusted network fee exceeds the limit or quote expired. Transaction not sent.');
 const sim=await rpc.simulateTransaction(signed,{sigVerify:true,commitment:'confirmed'});
 if(sim.value.err)throw Error('Wallet-protected transaction failed simulation. Get a fresh quote.');
 }
 const sig=base58(signed.signatures[0]);onSignature(sig);
 try{await rpc.sendRawTransaction(signed.serialize(),{skipPreflight:false,maxRetries:2});}catch{}return sig;
}
export async function confirm(sig,height){for(let i=0;i<35;i++){try{const s=(await rpc.getSignatureStatuses([sig],{searchTransactionHistory:true})).value[0];if(s?.err)return 'failed';if(['confirmed','finalized'].includes(s?.confirmationStatus))return 'confirmed';if(!s&&await rpc.getBlockHeight('confirmed')>height)return 'unknown';}catch{}await new Promise(r=>setTimeout(r,1800));}return 'unknown';}