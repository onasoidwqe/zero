import test from 'node:test';
import assert from 'node:assert/strict';
import {Keypair,SystemProgram,TransactionMessage,VersionedTransaction} from '@solana/web3.js';
globalThis.location??={origin:'https://example.com'};
const {signAndSubmit,checkExactTransaction,confirmationStatus}=await import('../src/transaction.js');
function fixture(){
 const payer=Keypair.generate(),recipient=Keypair.generate().publicKey;
 const tx=new VersionedTransaction(new TransactionMessage({payerKey:payer.publicKey,recentBlockhash:Keypair.generate().publicKey.toBase58(),instructions:[SystemProgram.transfer({fromPubkey:payer.publicKey,toPubkey:recipient,lamports:1})]}).compileToV0Message());
 const calls=[];
 const connection={getFeeForMessage:async()=>({value:5000}),simulateTransaction:async(t,opts)=>{calls.push({kind:'simulate',message:Buffer.from(t.message.serialize()),opts});return {value:{err:null}};},sendRawTransaction:async(bytes,opts)=>{calls.push({kind:'send',bytes:Buffer.from(bytes),opts});return 'signature';}};
 const account={address:payer.publicKey.toBase58()};
 const wallet={features:{'solana:signTransaction':{signTransaction:async({transaction})=>{calls.push({kind:'wallet',bytes:Buffer.from(transaction)});const signed=VersionedTransaction.deserialize(transaction);signed.sign([payer]);return [{signedTransaction:signed.serialize()}];}}}};
 return {payer,tx,calls,connection,account,wallet};
}
test('exact unsigned and signed transactions simulated around wallet signature with preflight enabled',async()=>{
 const {tx,calls,connection,account,wallet}=fixture();let signature;
 await signAndSubmit(wallet,account,tx,s=>{signature=s;},connection);
 assert.ok(signature);
 assert.deepEqual(calls.map(x=>x.kind),['simulate','wallet','simulate','send']);
 assert.deepEqual(calls[0].message,Buffer.from(tx.message.serialize()));
 assert.deepEqual(calls[2].message,calls[0].message);
 assert.equal(calls[0].opts.sigVerify,false);assert.equal(calls[0].opts.replaceRecentBlockhash,false);
 assert.equal(calls[2].opts.sigVerify,true);assert.equal(calls[2].opts.replaceRecentBlockhash,false);
 assert.equal(calls[3].opts.skipPreflight,false);
});
test('failed exact simulation prevents wallet prompt and submission',async()=>{
 const {tx,calls,connection,account,wallet}=fixture();
 connection.simulateTransaction=async()=>({value:{err:'BlockhashNotFound'}});
 await assert.rejects(signAndSubmit(wallet,account,tx,()=>assert.fail('signature callback'),connection),/failed simulation/);
 assert.equal(calls.length,0);
});
test('expired blockhash and excessive fee fail before simulation',async()=>{
 const {tx,calls,connection}=fixture();
 for(const value of [null,200001]){
  connection.getFeeForMessage=async()=>({value});
  await assert.rejects(checkExactTransaction(tx,{connection}),/expired or network fee/);
 }
 assert.equal(calls.length,0);
});
test('signed simulation failure prevents sending signed bytes',async()=>{
 const {tx,calls,connection,account,wallet}=fixture();
 const simulate=connection.simulateTransaction;
 connection.simulateTransaction=async(t,opts)=>opts.sigVerify?{value:{err:'InstructionError'}}:simulate(t,opts);
 await assert.rejects(signAndSubmit(wallet,account,tx,()=>assert.fail('signature callback'),connection),/Signed transaction failed simulation/);
 assert.deepEqual(calls.map(x=>x.kind),['simulate','wallet']);
});

test('RPC preflight rejection does not publish an explorer signature',async()=>{
 const {tx,calls,connection,account,wallet}=fixture();
 connection.sendRawTransaction=async()=>{throw Error('Transaction simulation failed: Blockhash not found');};
 await assert.rejects(signAndSubmit(wallet,account,tx,()=>assert.fail('signature callback'),connection),/Network rejected/);
});
test('transport failure retains original signature as unacknowledged',async()=>{
 const {tx,connection,account,wallet}=fixture();let state;
 connection.sendRawTransaction=async()=>{throw Error('Network timeout');};
 const sig=await signAndSubmit(wallet,account,tx,(s,meta)=>{state={s,meta};},connection);
 assert.equal(state.s,sig);assert.equal(state.meta.acknowledged,false);
});
test('confirmation only expires after finalized height and second history check',async()=>{
 let queries=0;const connection={getSignatureStatuses:async()=>{queries++;return {value:[null]};},getBlockHeight:async commitment=>{assert.equal(commitment,'finalized');return 101;}};
 assert.equal(await confirmationStatus('sig',100,connection),'expired');assert.equal(queries,2);
});
test('late confirmed status wins over expiration',async()=>{
 let queries=0;const connection={getSignatureStatuses:async()=>({value:[++queries===1?null:{confirmationStatus:'confirmed',err:null}]}),getBlockHeight:async()=>101};
 assert.equal(await confirmationStatus('sig',100,connection),'confirmed');
});
test('processed failure is not treated as final',async()=>{
 const connection={getSignatureStatuses:async()=>({value:[{confirmationStatus:'processed',err:{InstructionError:[1,'Custom']}}]})};
 assert.equal(await confirmationStatus('sig',100,connection),'pending');
});
