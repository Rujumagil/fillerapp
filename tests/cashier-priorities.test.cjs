
'use strict';
const {readFileSync}=require('node:fs'), vm=require('node:vm'), test=require('node:test'), a=require('node:assert/strict');
const root=require('node:path').join(__dirname,'..');
const read=name=>readFileSync(require('node:path').join(root,name),'utf8');
const caja=read('caja.html'), h=read('pedidos.html'), k=read('kitchen-cloud.js'), notices=read('order-notifications.js');
const script=[...caja.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes('function changeOrder'));
function forCaja(el){
 const rows=el||(()=>({querySelectorAll:()=>[]}));
 let source=script.slice(script.indexOf('const pickupClock='),script.indexOf('function renderClaim(o)'));
 return vm.runInNewContext(source+'\n({pickupSlot,byPickup,refreshOrderTiming,currentPickupKey})',{el:rows});
}
test('Caja usa la cita de CDMX; respeta medianoche, fechas inválidas y folios sin cita',()=>{
 const f=forCaja();
 const now=new Date('2026-12-08T05:55:00Z');
 a.equal(f.currentPickupKey(now),202612072355);
 a.equal(f.pickupSlot('2026-12-07 23:50').key,202612072350);
 for(const bad of ['','Hay prisa','2026-02-29 12:20','2026-12-07 24:30','2026-12-07 13:60','2026-12-07 10:00 basura'])a.equal(f.pickupSlot(bad),null);
 a.equal(f.pickupSlot('2028-02-29 07:00').key,202802290700);
 const ordered=[{id:'B',pickup:'2026-12-08 08:00'},{id:'C',pickup:'?'},{id:'A',pickup:'2026-12-07 09:00'}].sort(f.byPickup);
 a.deepEqual(ordered.map(x=>x.id),['A','B','C']);
});
test('marcador de retraso y tiempo preparando se actualizan sin redibujar la tarjeta',()=>{
 const badge={},age={};const at=Date.parse('2026-12-07T16:45:00Z');
 const row={dataset:{due:'202612071030',since:String(at-18*60000),preparing:'true'},querySelector:s=>s.includes('delay')?badge:age};
 const f=forCaja(()=>({querySelectorAll:()=>[row]}));
 f.refreshOrderTiming(at);a.equal(badge.hidden,false);a.equal(age.textContent,'En preparación · 18 min');
 row.dataset.due='202612071046';row.dataset.since=String(at+5000);
 f.refreshOrderTiming(at);a.equal(badge.hidden,true);a.equal(age.hidden,true);
});
test('Pedidos usa prioridad, logo y vista operativa sin perder tickets ni mensajes',()=>{
 const src=k.slice(k.indexOf('  const dueParts='),k.indexOf('  const sections='));
 const DateFixed=class extends Date{constructor(...args){super(...(args.length?args:['2026-12-07T16:45:00Z']))}static now(){return Date.parse('2026-12-07T16:45:00Z')}};
 const f=vm.runInNewContext(src+'\n({compareDue,statusRow})',{Date:DateFixed,isScheduled:()=>false,min:n=>Math.max(0,Math.floor(n/60000))});
 const rows=[{id:'B',pickup:'2026-12-07 11:00'},{id:'A',pickup:'2026-12-07 10:30'},{id:'C',pickup:'Sin horario'}];
 a.deepEqual(rows.sort(f.compareDue).map(x=>x.id),['A','B','C']);
 a.equal(f.statusRow({...rows[0],status:'Listo'}).label,'Recolección vencida');
 a.equal(f.statusRow({...rows[0],status:'Entregado'}).label,'Entregado');
 a.match(h,/data-view="pedidos"/);a.match(h,/\[data-view="pedidos"\] \.fiiller-chat-panel\{display:none\}/);
 for(const value of ['assets/filler-logo-oficial.webp','fiiller-history-toggle','fiiller-chat-toggle','fiiller-order-detail','ticket-printer.js','kitchen-cloud.js?v=52'])a(h.includes(value),value);
 for(const value of ['FillerTickets.print(order,button.dataset.kind)','FillerKitchenMessages.open(order)','Tomó el pedido:','cashierClaims:true','paintSoundStatus();'])a(k.includes(value),value);
});
test('Pedidos retira solo el aviso tomado, mantiene el segundo y deja Monitor con su lógica',async()=>{
 const pieces=new Map();const el=()=>({hidden:true,style:{},textContent:'',setAttribute(){},addEventListener(){},focus(){},querySelector(q){if(!pieces.has(q))pieces.set(q,el());return pieces.get(q)}});
 const overlay=el();let created=0,stops=0;
 const document={title:'Pedidos',createElement(){return created++===0?overlay:el()},head:{appendChild(){}},body:{appendChild(){}}};
 const device={async getNotifications(){return [{tag:'filler-new-aa',close(){stops++}},{tag:'filler-support-aa',close(){throw Error('wrong tag')}}]}};
 const window={}, navigator={serviceWorker:{getRegistration:async()=>device}};
 vm.runInNewContext(notices,{window,document,navigator,location:{pathname:'/pedidos.html'},
    localStorage:{getItem(){return null},setItem(){}},sessionStorage:{getItem(){return null},setItem(){}},setInterval(){return 1},clearInterval(){}});
 const fn=window.FillerOrderNotifications.create({untilTaken:true});
 const now=Date.now();const row=id=>({id:id.toUpperCase(),uuid:id,status:'Nuevo',createdTs:now,items:[{qty:1}]});
 const x=row('aa'), y=row('bb');
 fn.incoming([x,y]);a.equal(overlay.hidden,false);
 fn.incoming([{...x,status:'Preparando'},y]);await new Promise(setImmediate);
 a.equal(overlay.hidden,false);a.match(pieces.get('#filler-popup-details').textContent,/BB/);a.doesNotMatch(pieces.get('#filler-popup-details').textContent,/AA/);a.equal(stops,1);
 fn.incoming([{...x,status:'Preparando'},{...y,status:'Preparando'}]);a.equal(overlay.hidden,true);
});
