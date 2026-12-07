// Run with: node --test tests/cashier-two-stations.test.cjs
// Runs the real dashboard and alarm scripts with two independent Caja pages.
// The shared service is mocked; this neither sends push nor touches real data.
'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','caja.html'),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const dashboard=scripts.find(s=>s.includes('function changeOrder'));
const alarm=scripts.find(s=>s.includes('function ensureLoop'));
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const settle=()=>new Promise(setImmediate);
const tag=id=>'fiiller-cashier-'+id;

function station(label,service){
  const ev=new Map();
  const listeners=(map,key,fn)=>map.set(key,[...(map.get(key)||[]),fn]);
  const byId=new Map(ids.map(id=>[id,{
    textContent:'',innerHTML:'',dataset:{},hidden:id==='workspace',
    hooks:new Map(),addEventListener(key,fn){listeners(this.hooks,key,fn)},
    querySelectorAll(){return []},replaceChildren(){this.innerHTML=''}
  }]));
  const el=id=>byId.get(id);
  let loopStarts=0,loopStops=0;
  const notices=new Map();
  const device={
    active:true,
    async showNotification(title,options){this.addNotice(options.tag,options.data.type)},
    addNotice(key,type){
      notices.set(key,{tag:key,data:{type},close(){notices.delete(key)}});
    },
    async getNotifications(){return [...notices.values()]}
  };
  const window={
    addEventListener(k,fn){listeners(ev,k,fn)},
    dispatchEvent(e){return Promise.all((ev.get(e.type)||[]).map(fn=>fn(e)))}
  };
  const navigator={onLine:true,serviceWorker:{
    getRegistration:async()=>device,addEventListener(k,fn){listeners(ev,'sw:'+k,fn)}
  }};
  const document={hidden:false,title:'',getElementById:el,addEventListener(){}};
  class AudioContext{
    state='suspended';
    async resume(){this.state='running';}
  }
  window.AudioContext=AudioContext;
  const FillerSounds={async createLoop(){
    return {start(){loopStarts++},stop(){loopStops++}};
  }};
  window.FillerSounds=FillerSounds;
  class Notification{static permission='granted';static async requestPermission(){return 'granted'}}
  window.Notification=Notification;
  const FillerCloud={
    staffRole:async()=>'cajera',present:()=>true,
    orders:async({cashierClaims})=>{assert.equal(cashierClaims,true);return structuredClone(service.rows)},
    updateOrder:async(id,status)=>service.take(label,id,status),logout(){}
  };
  const ctx=vm.createContext({window,navigator,document,Notification,FillerCloud,FillerSounds,
    setInterval(){return 1},clearInterval(){},Event,CustomEvent:class{
      constructor(type,contents){this.type=type;this.detail=contents.detail}
    },confirm:()=>true
  });
  vm.runInContext(dashboard,ctx);
  vm.runInContext(alarm,ctx);
  const act=(id)=>Promise.all(el('new-orders').hooks.get('click').map(fn=>fn({
    target:{closest:()=>({dataset:{accept:id}})}
  })));
  return {el,notices,device,act,navigator,
    unlock:()=>el('cashier-alert-enable').onclick(),
    sync:()=>el('refresh').hooks.get('click')[0](),
    stats:()=>({loopStarts,loopStops}),
    emit:(type)=>window.dispatchEvent({type})
  };
}
function shared(count){
  const api={
    rows:Array.from({length:count},(_,i)=>({id:700+i,uuid:'d'+i,status:'Nuevo',pickup:'Hoy · 11:30',
      total:65,customer:'Cliente Demo',items:[{name:'Café americano',qty:1}]})),
    accepts:[],
    take(label,id,status){
      assert.equal(status,'Preparando');
      const row=api.rows.find(r=>r.uuid===id);
      if(!row||row.status!=='Nuevo')throw Error('Ya no está disponible');
      row.status=status;row.claim={accepted_label:label,accepted_at:'2026-12-07T16:00:00Z'};
      api.accepts.push({id,label});
    }
  };
  return api;
}

test('dos cajas intentan el mismo folio: un responsable y mismo resultado en ambas',async()=>{
  const service=shared(1), a=station('Caja 1',service), b=station('Caja 2',service);
  await settle();
  await a.unlock();await b.unlock();await settle();
  assert.equal(a.el('cashier-sound-state').textContent,'Sonido activo');
  assert.equal(a.stats().loopStarts,1);assert.equal(b.stats().loopStarts,1);
  assert.equal(a.notices.has(tag('d0')),true);assert.equal(b.notices.has(tag('d0')),true);
  await Promise.all([a.act('d0'),b.act('d0')]);await settle();
  assert.deepEqual(service.accepts,[{id:'d0',label:'Caja 1'}]);
  for(const c of [a,b]){
    assert.match(c.el('other-orders').innerHTML,/Tomó el pedido:.*Caja 1/);
    assert.equal(c.stats().loopStops,1);
    assert.equal(c.notices.has(tag('d0')),false);
    assert.equal(c.el('cashier-alert-banner').hidden,true);
  }
  assert.match(b.el('message').textContent,/ya fue tomado por Caja 1/);
});

test('desconexión de una estación y un segundo folio mantienen su aviso hasta la lectura correcta',async()=>{
  const service=shared(2), a=station('Caja 1',service), b=station('Caja 2',service);
  await settle();
  await a.unlock();await b.unlock();await settle();
  b.device.addNotice('fiiller-support-demo','support');
  b.navigator.onLine=false;await b.emit('offline');
  await a.act('d0');await settle();
  assert.equal(a.notices.has(tag('d0')),false);
  assert.equal(a.notices.has(tag('d1')),true);
  assert.equal(a.stats().loopStops,0);
  assert.equal(b.notices.has(tag('d0')),true);
  assert.match(b.el('sync-state').textContent,/Sin conexión/);
  await b.act('d1');
  assert.equal(service.accepts.length,1);
  b.navigator.onLine=true;await b.emit('online');await settle();
  assert.equal(b.notices.has(tag('d0')),false);
  assert.equal(b.notices.has(tag('d1')),true);
  assert.match(b.el('cashier-alert-banner').textContent,/#701/);
  assert.doesNotMatch(b.el('cashier-alert-banner').textContent,/#700/);
  await b.act('d1');await a.sync();await settle();
  for(const c of [a,b]){
    assert.equal(c.stats().loopStops,1);
    assert.equal(c.notices.has(tag('d1')),false);
    assert.match(c.el('other-orders').innerHTML,/Tomó el pedido:.*Caja 2/);
  }
  assert.equal(b.notices.has('fiiller-support-demo'),true);
});
