import {ComputeBudgetProgram} from '@solana/web3.js';
import {Buffer} from 'buffer';
export const LIGHTHOUSE='L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95';
const COMPUTE=ComputeBudgetProgram.programId.toBase58();
const fail=reason=>{throw Error('Wallet changed '+reason+'. Transaction not sent.');};
function resolve(m,tables){const keys=m.getAccountKeys({addressLookupTableAccounts:tables});const map=new Map();for(let i=0;i<keys.length;i++){const k=keys.get(i)?.toBase58();if(!k||map.has(k))fail('account list');map.set(k,{signer:m.isAccountSigner(i),writable:m.isAccountWritable(i)});}const instructions=m.compiledInstructions.map(ix=>({program:keys.get(ix.programIdIndex).toBase58(),accounts:ix.accountKeyIndexes.map(i=>keys.get(i).toBase58()),data:Buffer.from(ix.data)}));return {map,instructions};}
function same(a,b){return a.program===b.program&&a.data.equals(b.data)&&a.accounts.length===b.accounts.length&&a.accounts.every((k,i)=>k===b.accounts[i]);}
function split(instructions,allowGuard){let units=0,price=0n,limitSeen=false,priceSeen=false,guards=0,body=[];for(const x of instructions){if(x.program===COMPUTE){if(x.accounts.length)fail('compute accounts');if(x.data.length===5&&x.data[0]===2&&!limitSeen){units=x.data.readUInt32LE(1);limitSeen=true;if(!units||units>1400000)fail('compute limit');}else if(x.data.length===9&&x.data[0]===3&&!priceSeen){price=x.data.readBigUInt64LE(1);priceSeen=true;if(price>100000n)fail('priority fee');}else fail('compute instructions');}else if(allowGuard&&x.program===LIGHTHOUSE){if(++guards>8||x.data.length<2||x.data[0]<2||x.data[0]>15)fail('Lighthouse instructions');}else body.push(x);}return {body,guards,units,price};}
export function validateWalletMessage(original,signed,tables=[]){
 if(original.version!==0||signed.version!==0||original.recentBlockhash!==signed.recentBlockhash)fail('transaction version or blockhash');
 if(!original.staticAccountKeys[0].equals(signed.staticAccountKeys[0])||original.header.numRequiredSignatures!==1||signed.header.numRequiredSignatures!==1)fail('fee payer or signers');
 const a=resolve(original,tables),b=resolve(signed,tables);
 for(const [k,v] of a.map){const n=b.map.get(k);if(!n||v.signer!==n.signer||v.writable!==n.writable)fail('account permissions');}
 for(const [k,v] of b.map)if(!a.map.has(k)&&(v.signer||v.writable))fail('additional writable accounts or signers');
 const before=split(a.instructions,false),after=split(b.instructions,true);
 if(before.body.length!==after.body.length||!before.body.every((x,i)=>same(x,after.body[i])))fail('swap or transfer instructions');
 if(after.price>before.price&&after.price>100000n)fail('priority fee');
 return true;
}
