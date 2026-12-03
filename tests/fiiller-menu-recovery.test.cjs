const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const vm=require("node:vm");

const raw=filename=>readFileSync(join(__dirname,"..",filename),"utf8");
function sandbox(steps){
 const calls=[], timers=new Map();
 const w={}; let key=0;
 vm.runInNewContext(raw("filler-cloud.js"),{window:w,AbortController,
  sessionStorage:{getItem:()=>null},localStorage:{getItem:()=>null},
  setTimeout(fn,delay){const id=++key;if(delay===250)queueMicrotask(fn);else timers.set(id,fn);return id;},
  clearTimeout(id){timers.delete(id);},
  fetch:async (url,init)=>{
   calls.push([url,init]);
   assert.ok(steps.length,"unexpected fetch");
   return steps.shift()(init,timers);
  },
 });
 return {client:w.FillerCloud,calls,timers};
}
const response=(value,status=200)=>()=>Response.json(value,{status});
const x={id:"qa-coffee",name:"Café QA",category:"Café",price:30,stock:3};
test("a transient outage on catalog GET retries once and retains the verified stock",async()=>{
 const s=sandbox([response({message:"unavailable"},503),response([x])]);
 assert.equal((await s.client.catalog())[0].stock,3);
 assert.equal(s.calls.length,2);
 assert.ok(s.calls.every(([url,options])=>url.includes("filler_products?")&&options.method==="GET"&&options.signal));
 assert.equal(s.timers.size,0);
});
test("timeout on extras GET aborts and gives exactly one recovery attempt",async()=>{
 const timeout=(init,timers)=>new Promise((resolve,reject)=>{
  init.signal.addEventListener("abort",()=>reject(new Error("abort")),{once:true});
  [...timers.values()].forEach(timer=>timer());
 });
 const s=sandbox([timeout,response([{id:"qa-extra",name:"Extra QA",price:10}])]);
 assert.equal((await s.client.extras())[0].price,10);
 assert.equal(s.calls.length,2);
});
test("repeated errors stop after two attempts",async()=>{
 const rejected=()=>{throw Error("network");};
 const s=sandbox([rejected,rejected]);
 await assert.rejects(s.client.catalog(),/conectar/);
 assert.equal(s.calls.length,2);
 assert.equal(s.timers.size,0);
});
test("permissions failure is not retried",async()=>{
 const s=sandbox([response({message:"Sin permiso"},403)]);
 await assert.rejects(s.client.extras(),/Sin permiso/);
 assert.equal(s.calls.length,1);
});
test("empty valid extras stays empty, malformed results are not mistaken for empty",async()=>{
 const s=sandbox([response({error:"invalid gateway response"}),response([])]);
 assert.equal((await s.client.extras()).length,0);
 assert.equal(s.calls.length,2);
});
test("a failed order submission is never resent",async()=>{
 const s=sandbox([response({message:"unavailable"},503)]);
 await assert.rejects(s.client.placeOrder({p_lines:[{id:"qa-coffee",qty:1}]}));
 assert.equal(s.calls.length,1);
 assert.equal(s.calls[0][1].method,"POST");
});
test("manual recovery uses the same single in-flight request without reloading the cart",()=>{
 const index=raw("index.html"), storefront=raw("storefront-cloud.js");
 assert.match(index,/id="fiiller-catalog-retry"/);
 assert.doesNotMatch(index,/onclick="location.reload\(\)">Reintentar/);
 assert.match(storefront,/if\(catalogInFlight\)return catalogInFlight/);
 assert.match(storefront,/retryCatalog\?\.addEventListener\("click"/);
});
