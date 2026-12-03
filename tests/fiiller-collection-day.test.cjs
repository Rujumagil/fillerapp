const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const source=file=>readFileSync(join(__dirname,'..',file),'utf8');

class Element extends EventTarget{
 constructor(values={}){super();Object.assign(this,{attributes:{},dataset:{},value:"",textContent:"",hidden:false},values);}
 setAttribute(key,value){this.attributes[key]=value;}
 getAttribute(key){return this.attributes[key];}
 click(){this.dispatchEvent(new Event('click'));}
}

function harness({closed=false,pending=false}={}){
 const today=new Element({dataset:{collectionDay:'today'}});
 const tomorrow=new Element({dataset:{collectionDay:'tomorrow'}});
 const date=new Element({value:'today'});
 const hint=new Element();
 const dayPanel=new Element({hidden:true,querySelectorAll:()=>[today,tomorrow]});
 const schedule=new Element({querySelector:()=>null,querySelectorAll:()=>[]});
 const time=new Element({options:[],selectedIndex:0,disabled:false});
 const window=new EventTarget();
 window.matchMedia=()=>new EventTarget();
 function slots(){
  const isTomorrow=date.value==='tomorrow';
  time.disabled=!isTomorrow&&closed;
  const day=isTomorrow?'2026-12-04':'2026-12-03';
  const label=isTomorrow?'08:30 h':'12:30 h';
  time.options=time.disabled?[]:[{value:day+' '+label.slice(0,5),textContent:label,dataset:{}}];
  time.value=time.options[0]?.value??'';
  time.dataset.available=day;
  window.dispatchEvent(new Event('fiiller:pickup-options-updated'));
 }
 date.addEventListener('change',slots);
 if(!pending)slots();
 const page={
  'pickup-date':date,'pickup-time':time,'fiiller-schedule-chips':schedule,
  'fiiller-collection-day':dayPanel,'fiiller-collection-hint':hint,
 };
 vm.runInNewContext(source('fiiller-ux-v2.js'),{window,document:{getElementById:key=>page[key],querySelectorAll:()=>[]},renderPickupTimes:slots,Event});
 return {date,time,hint,dayPanel,today,tomorrow,slots};
}

test('changing day from the menu recalculates the existing cart selector',()=>{
 const s=harness();
 assert.equal(s.today.getAttribute('aria-pressed'),'true');
 s.tomorrow.click();
 assert.equal(s.date.value,'tomorrow');
 assert.equal(s.time.value,'2026-12-04 08:30');
 assert.equal(s.tomorrow.getAttribute('aria-pressed'),'true');
 assert.match(s.hint.textContent,/mañana a las 08:30/);
});

test('changing day inside the cart updates the menu in the other direction',()=>{
 const s=harness();
 s.tomorrow.click();
 s.date.value='today';
 s.date.dispatchEvent(new Event('change'));
 assert.equal(s.today.getAttribute('aria-pressed'),'true');
 assert.equal(s.tomorrow.getAttribute('aria-pressed'),'false');
 assert.match(s.hint.textContent,/hoy a las 12:30/);
});

test('after cutoff default tomorrow even when the first render occurs later',()=>{
 const s=harness({closed:true,pending:true});
 assert.equal(s.dayPanel.hidden,true);
 s.slots();
 assert.equal(s.date.value,'tomorrow');
 assert.equal(s.time.value,'2026-12-04 08:30');
 assert.equal(s.dayPanel.hidden,false);
});

test('do not silently override an explicit day selection after startup',()=>{
 const s=harness({closed:true});
 s.today.click();
 assert.equal(s.date.value,'today');
 assert.equal(s.time.disabled,true);
 assert.match(s.hint.textContent,/Ya no hay horarios para hoy/);
 s.slots();
 assert.equal(s.date.value,'today');
});

test('menu selector does not claim stock is available by day and uses native buttons',()=>{
 const html=source('index.html');
 assert.match(html,/<button type="button" data-collection-day="today"[^>]+>Hoy/);
 assert.match(html,/<button type="button" data-collection-day="tomorrow"[^>]+>Mañana/);
 assert.match(html,/fiiller-ux-v2\.js\?v=3/);
 assert.doesNotMatch(source('fiiller-ux-v2.js'),/stock|placeOrder|fetch\(/);
});
