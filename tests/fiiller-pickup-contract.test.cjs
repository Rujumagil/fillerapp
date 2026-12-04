const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const vm=require("node:vm");
const test=require("node:test");
const assert=require("node:assert/strict");

const raw=f=>readFileSync(join(__dirname,"..",f),"utf8");
function rendered(current,{previous="",day="today"}={}){
 const source=raw("fiiller-catalog-core.js");
 const start=source.indexOf("function renderPickupTimes()");
 const end=source.indexOf("function sendOrder()",start);
 assert.ok(start>=0&&end>start);
 class FixedDate extends Date {constructor(...args){super(...(args.length?args:[current]));}}
 const date={value:day},slot={dataset:{},value:previous,innerHTML:""},help={textContent:""};
 const events=[];
 const ctx={Date:FixedDate,Event:class{constructor(name){this.name=name;}},
  window:{dispatchEvent:(event)=>events.push(event.name)},document:{getElementById:id=>({"pickup-date":date,"pickup-time":slot,"pickup-help":help}[id])}};
 vm.runInNewContext(source.slice(start,end)+"\nrenderPickupTimes();",ctx);
 return {slot,events,options:[...slot.innerHTML.matchAll(/value="([^"]+)"(?: data-quick-delay="(\d+)")?/g)].map(m=>({value:m[1],delay:Number(m[2]||0)}))};
}
const accepts=/^20\d{2}-\d{2}-\d{2} (08|09|10|11|12|13|14|15|16):[03]0$/;

test("at 11:46 Guadalajara, quick choices never submit the rejected 12:01",()=>{
 const {options}=rendered("2026-12-03T17:46:00Z");
 assert.ok(options.length);
 assert.ok(options.every(x=>accepts.test(x.value)));
 assert.deepEqual(options.filter(o=>o.delay).map(o=>[o.value,o.delay]),[["2026-12-03 12:30",15]]);
});
test("a separate valid quick slot may exist and duplicate times are not offered",()=>{
 const {options}=rendered("2026-12-03T17:33:00Z");
 assert.deepEqual(options.filter(o=>o.delay).map(o=>o.value),["2026-12-03 12:00","2026-12-03 12:30"]);
 assert.equal(new Set(options.map(x=>x.value)).size,options.length);
});
test("seconds count toward the ten-minute kitchen cutoff",()=>{
 const {options}=rendered("2026-12-03T17:50:01Z");
 assert.equal(options[0].value,"2026-12-03 12:30");
});
test("a locally stored unsupported minute is dropped rather than submitted",()=>{
 const {slot,options}=rendered("2026-12-03T17:46:00Z",{previous:"2026-12-03 12:01"});
 assert.ok(options.every(x=>accepts.test(x.value)));
 assert.equal(slot.value,"");
});
test("today closes at 16:00 but tomorrow keeps scheduled half-hours",()=>{
 const now="2026-12-03T22:00:00Z";
 assert.equal(rendered(now).slot.disabled,true);
 const {options}=rendered(now,{day:"tomorrow"});
 assert.equal(options[0].value,"2026-12-04 08:00");
 assert.equal(options.at(-1).value,"2026-12-04 16:30");
 assert.ok(options.every(x=>accepts.test(x.value)&&!x.delay));
});
test("quick controls show the actual time, not a promise of fifteen minutes",()=>{
 assert.match(raw("fiiller-ux-v2.js"),/btn\.textContent="Recoger "\+opt\.label/);
 const version=raw("index.html").match(/fiiller-catalog-core\.js\?v=\d+/)?.[0];
 assert.ok(version);
 assert.ok(raw("sw.js").includes("./"+version));
});
test("a valid time is offered but never preselected in checkout",()=>{
 for(const day of ["today","tomorrow"]){
  const {slot,options}=rendered("2026-12-03T17:30:00Z",{day});
  assert.ok(options.length);
  assert.equal(slot.value,"");
  assert.match(slot.innerHTML,/<option value="" disabled>Elige un horario<\/option>/);
 }
});
