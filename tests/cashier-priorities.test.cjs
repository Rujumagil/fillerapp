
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

test('Caja muestra entregados de hoy aunque todas las colas activas estén vacías',()=>{
 const fields=new Map(['today-orders','today-counts'].map(id=>[id,{textContent:'',innerHTML:''}]));
 const src=script.slice(script.indexOf('const pickupClock='),script.indexOf('function renderClaim(o)'));
 const ctx={el:id=>fields.get(id),renderedLists:new Map(),esc:x=>String(x),money:n=>'$'+n,clock:new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',hour:'2-digit',minute:'2-digit',second:'2-digit'})};
 const fn=vm.runInNewContext(src+'\nrenderToday',ctx);
 const now=Date.parse('2026-12-08T02:00:00Z');
 fn([0,1,2].map(i=>({id:'HOY-'+i,createdTs:now-i*60000,status:'Entregado',total:40})).concat([{id:'AYER',createdTs:Date.parse('2026-12-07T05:59:00Z'),status:'Entregado'}]),now);
 a.equal(fields.get('today-counts').textContent,'3 pedidos · 3 entregados');
 a.match(fields.get('today-orders').innerHTML,/HOY-0.*HOY-1.*HOY-2/);
 a.doesNotMatch(fields.get('today-orders').innerHTML,/AYER|data-accept|data-deliver/);
});
test('consulta del historial de Caja recorre el día si hay más de 90 pedidos',async()=>{
 const s=read('filler-cloud.js'), src=s.slice(s.indexOf('  async function orders('),s.indexOf('  async function updateOrder('));
 const instant=Date.parse('2026-12-08T02:00:00Z');
 const DateFixed=class extends Date{constructor(...args){super(...(args.length?args:[instant]))}};
 const make=(id,date)=>({id,public_code:id,created_at:new Date(date).toISOString()});
 const first=Array.from({length:90},(_,i)=>make('id-'+i,instant-i*1000)), second=[make('id-final',instant-100000),make('id-ayer',Date.parse('2026-12-07T05:59:00Z'))];
 const calls=[];const request=async(url,options)=>{calls.push([url,options]);return calls.length===1?first:second;};
 const fn=vm.runInNewContext(src+'\norders',{Date:DateFixed,request});
 const rows=await fn({cashierClaims:true,cashierToday:true});
 a.equal(rows.length,91);a.equal(rows.at(-1).id,'id-final');a.equal(calls.length,2);
 a.match(calls[1][0],/created_at\.desc,id\.desc.*or=\(created_at\.lt\./);
 a.equal(calls[1][1].staff,true);
});
