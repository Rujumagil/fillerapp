/* Fiiller Café - cocina conectada, pedidos de la nube y alarma audible. */
(() => {
  "use strict";
  const root=document.getElementById("orders");
  const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const money=n=>"$"+Number(n||0).toLocaleString("es-MX",{minimumFractionDigits:0,maximumFractionDigits:2});
  const min=n=>Math.max(0,Math.floor(n/60000));
  // Solo se muestra en pedidos listos; el operador confirma el envío dentro de WhatsApp.
  function whatsappNumber(value){
    const digits=String(value||"").replace(/\D/g,"");
    if(/^\d{10}$/.test(digits))return "52"+digits;
    if(/^52\d{10}$/.test(digits))return digits;
    if(/^521\d{10}$/.test(digits))return "52"+digits.slice(3);
    if(/^1\d{10}$/.test(digits))return digits;
    return null;
  }
  function whatsappReadyLink(o){
    if(o.status!=="Listo")return "";
    const number=whatsappNumber(o.phone);
    if(!number)return '<span class="note" role="note">WhatsApp no disponible: revisa el teléfono del pedido.</span>';
    const firstName=String(o.customer||"").trim().split(/\s+/)[0];
    const greeting="Hola"+(firstName?", "+firstName:"")+" 👋☕";
    const text=greeting+"\nTu pedido "+String(o.id||"")+" de Fiiller Café ya está listo para recoger. ¡Te esperamos!";
    const url="https://wa.me/"+number+"?text="+encodeURIComponent(text);
    return '<a class="whatsapp-ready" href="'+escape(url)+'" target="_blank" rel="noopener noreferrer" aria-label="Abrir WhatsApp con aviso de pedido listo para '+escape(o.customer)+'">🟢 WhatsApp · Avisar listo</a>';
  }
  let role=null, orders=[], running=false, timer=null, lastSuccessfulPoll=0;
  const detailRoot=document.getElementById("fiiller-order-detail");
  let selectedOrderId=null,showHistory=false;
  const historyButton=document.getElementById("fiiller-history-toggle");
  historyButton?.addEventListener("click",()=>{
    showHistory=!showHistory;
    historyButton.textContent=showHistory?"Ocultar historial":"Ver historial";
    historyButton.setAttribute("aria-pressed",String(showHistory));
    render();
  });
  function syncCompactView(){
    if(!detailRoot)return;
    const cards=[...root.querySelectorAll(".order-card[data-order-id]")];
    const available=cards.map(card=>card.dataset.orderId);
    if(!available.includes(selectedOrderId))selectedOrderId=available[0]||null;
    for(const card of cards){
      const order=orders.find(o=>o.uuid===card.dataset.orderId);
      if(!order)continue;
      card.classList.toggle("is-selected",card.dataset.orderId===selectedOrderId);
      const meta=document.createElement("div");
      meta.className="fiiller-compact-meta";
      const name=document.createElement("span");name.textContent="👤 "+String(order.customer||"Cliente");
      const total=document.createElement("strong");total.textContent=money(order.total);
      meta.append(name,total);
      const pickup=document.createElement("div");pickup.className="fiiller-compact-meta";
      pickup.textContent="🕒 "+String(order.pickup||"Sin horario");
      const select=document.createElement("button");
      select.type="button";select.className="fiiller-select-order";
      select.dataset.select=card.dataset.orderId;
      select.textContent=card.dataset.orderId===selectedOrderId?"✓ Seleccionado":"Ver detalle";
      meta.append(select);
      card.append(meta,pickup);
      if(order.claim?.accepted_label){
        const owner=document.createElement("div");
        owner.className="fiiller-compact-meta pedido-owner";
        owner.textContent="Tomó el pedido: "+order.claim.accepted_label;
        card.append(owner);
      }
    }
    const active=cards.find(c=>c.dataset.orderId===selectedOrderId);
    if(active){
      const detail=active.cloneNode(true);
      detail.classList.remove("is-selected");
      detail.classList.add("detail-expanded");
      detail.querySelectorAll(".fiiller-compact-meta").forEach(el=>el.remove());
      detailRoot.replaceChildren(detail);
    }else detailRoot.textContent="No hay pedidos para mostrar.";
  }

  const REFRESH_MS=3000;
  const retryNow=()=>{if(!role||running)return; if(timer)clearTimeout(timer);timer=setTimeout(poll,0);};
  window.addEventListener("online",retryNow);
  window.addEventListener("focus",retryNow);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)retryNow();});
  const shell=document.createElement("section");
  shell.className="card";
  shell.style.marginBottom="12px";
  // Barra de conexión y controles fuera del grid: evita desplazar las comandas y el detalle.
  const workspace=document.getElementById("fiiller-workspace");
  if(workspace?.parentElement)workspace.before(shell);
  else root.parentElement.before(shell);
  shell.classList.add("fiiller-kitchen-toolbar");
  shell.innerHTML='<div id="filler-kitchen-info" class="muted">Conectando con Supabase…</div><div id="filler-kitchen-access"></div>';
  const info=document.getElementById("filler-kitchen-info");
  const access=document.getElementById("filler-kitchen-access");
  function message(m,bad=false){info.textContent=m;info.style.color=bad?"#b64235":"#155b42";}
  const notifier=FillerOrderNotifications.create({onStatus:message,untilTaken:true});
  function loginForm(){
    access.innerHTML='<form id="kitchen-login" style="display:grid;gap:10px;max-width:480px;margin:15px 0"><label>Usuario<input name="username" type="text" placeholder="admin o cocina" autocapitalize="none" spellcheck="false" required autocomplete="username"></label><label>Contraseña<input name="password" type="password" required autocomplete="current-password"></label><button type="submit">Entrar a cocina</button></form>';
    const form=document.getElementById("kitchen-login");
    form.addEventListener("submit",async ev=>{
      ev.preventDefault(); const submit=form.querySelector("button");submit.disabled=true;
      try{role=(await FillerCloud.login(form.elements.namedItem("username").value,form.elements.namedItem("password").value)).role;start();}catch(err){message(err.message,true);}
      finally{submit.disabled=false;}
    });
    root.innerHTML='<div class="empty">Ingresa con usuario y contraseña para ver los pedidos reales. Usa la cuenta admin o cocina autorizada.</div>';
  }
  const mexicoToday=()=>{const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const p=k=>parts.find(x=>x.type===k)?.value||"";return p("year")+"-"+p("month")+"-"+p("day");};
  function isScheduled(o){const m=String(o.pickup||"").match(/^(20\d{2}-\d{2}-\d{2})\s/);return !!m && m[1]>mexicoToday() && o.status==="Nuevo";}
  const dueParts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  function dueKey(raw){
    const m=String(raw||"").trim().match(/^(20\d{2})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
    if(!m)return null;
    const [y,mo,d,h,mi]=m.slice(1).map(Number), date=new Date(Date.UTC(y,mo-1,d));
    if(date.getUTCFullYear()!==y||date.getUTCMonth()+1!==mo||date.getUTCDate()!==d||h>23||mi>59)return null;
    return Number(m.slice(1).join(""));
  }
  function currentDueKey(at=new Date()){
    const p=Object.fromEntries(dueParts.formatToParts(at).map(x=>[x.type,x.value]));
    return Number(p.year+p.month+p.day+p.hour+p.minute);
  }
  function compareDue(a,b){
    return (dueKey(a.pickup)??Infinity)-(dueKey(b.pickup)??Infinity)||(a.createdTs??Infinity)-(b.createdTs??Infinity)||
      String(a.id).localeCompare(String(b.id),"es-MX",{numeric:true});
  }
  function statusRow(o){
    if(isScheduled(o))return {cls:"new",line:"wait",label:"Programado",detail:"Para mañana · no preparar todavía"};
    const scheduled=String(o.pickup||"").match(/^(20\d{2}-\d{2}-\d{2}) (\d{2}:\d{2})$/);
    const due=dueKey(o.pickup);
    if(due!==null&&due<currentDueKey()&&["Nuevo","Preparando","Listo"].includes(o.status))
      return {cls:"late",line:"alert",label:"Recolección vencida",detail:String(o.pickup).slice(-5)};
    const age=scheduled ? Math.max(0,Date.now()-Math.max(o.createdTs,new Date(scheduled[1]+"T"+scheduled[2]+":00-06:00").getTime()-30*60000)) : Date.now()-o.createdTs;
    const since=Date.now()-o.statusUpdatedAt;
    if(["Nuevo","Preparando"].includes(o.status)&&age>600000) return {cls:"late",line:"alert",label:"Fuera de tiempo",detail:min(age)+" min desde que entró"};
    if(o.status==="Listo"&&since>600000) return {cls:"late",line:"alert",label:"Fuera de tiempo",detail:min(since)+" min esperando recolección"};
    if(o.status==="Listo")return {cls:"ready",line:"ok",label:"Listo",detail:"Listo hace "+min(since)+" min"};
    if(o.status==="Preparando")return {cls:"prep",line:"wait",label:"Preparando",detail:min(age)+" min preparando"};
    if(o.status==="Entregado")return {cls:"done",line:"ok",label:"Entregado",detail:"Pedido cerrado"};
    if(o.status==="Cancelado")return {cls:"done",line:"ok",label:"Cancelado",detail:"Pedido cancelado"};
    return {cls:"new",line:"wait",label:"Nuevo",detail:min(age)+" min desde que entró"};
  }
  const sections=[
    {title:"🟡 Por preparar",status:"Nuevo"},
    {title:"🔵 En preparación",status:"Preparando"},
    {title:"🟢 Listos para entregar",status:"Listo"},
    {title:"📅 Programados",status:"Programado"},
    {title:"⚪ Entregados",status:"Entregado"},
    {title:"⚫ Cancelados",status:"Cancelado"}
  ];
  function render(){
    const closed=o=>o.status==="Entregado"||o.status==="Cancelado";
    if(historyButton)historyButton.hidden=!orders.some(closed);
    const visible=showHistory?orders:orders.filter(o=>!closed(o));
    if(!visible.length){
      root.innerHTML='<div class="empty">No hay pedidos activos.</div>';
      if(detailRoot)detailRoot.textContent="No hay pedidos para mostrar.";
      return;
    }
    root.innerHTML=sections.map(group=>{
      const filtered=visible.filter(o=>group.status==="Programado"?isScheduled(o):(o.status===group.status&&!isScheduled(o)))
        .sort((a,b)=>["Entregado","Cancelado"].includes(group.status)?b.createdTs-a.createdTs:compareDue(a,b));
      if(!filtered.length)return "";
      return '<section class="kitchen-group"><h2>'+group.title+' <small>('+filtered.length+')</small></h2>'+
        '<div class="kitchen-orders">'+filtered.map(o=>{
          const s=statusRow(o);
          const items=(Array.isArray(o.items)?o.items:[]).map(i=>
            '<div class="order-product"><strong class="order-qty">'+Number(i.qty)+'×</strong><div><b>'+escape(i.name)+'</b>'+
            (i.extras?.length?'<div class="note"><strong>Extras:</strong> '+i.extras.map(e=>escape(e.name)).join(", ")+'</div>':"")+
            '</div></div>'
          ).join("");
          const date=new Date(o.createdTs);
          const time=Number.isFinite(date.getTime())?date.toLocaleString("es-MX",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"";
          return '<article class="order-card '+s.line+'" data-order-id="'+escape(o.uuid)+'">'+
            '<div class="progress"><span class="dot '+s.cls+'">'+s.label+'</span><span class="timer">'+escape(s.detail)+'</span></div>'+
            '<div class="order-heading"><h3>'+escape(o.id)+'</h3><span>'+escape(time)+'</span></div>'+
            '<div><strong>Cliente:</strong> '+escape(o.customer)+'</div>'+
            '<div><strong>Recoge:</strong> '+escape(o.pickup)+' · '+escape(o.phone)+'</div>'+
            (o.claim?.accepted_label?'<p class="pedido-owner">Tomó el pedido: '+escape(o.claim.accepted_label)+'</p>':"")+
            '<div class="order-products">'+items+'</div>'+
            (o.notes?'<div class="order-notes"><strong>Indicaciones:</strong> '+escape(o.notes)+'</div>':"")+
            '<div class="order-total">Total: '+money(o.total)+'</div>'+
            '<div class="actions print-actions">'+
            '<button type="button" data-print="'+escape(o.uuid)+'" data-kind="cocina">🖨 Imprimir comanda</button>'+
            '<button type="button" class="secondary" data-print="'+escape(o.uuid)+'" data-kind="cliente">Ticket cliente</button>'+
            '<button type="button" class="secondary" data-message="'+escape(o.uuid)+'">✉ Mensaje al cliente</button>'+
            whatsappReadyLink(o)+
            '</div>'+
            (o.status==="Listo"?
              '<div class="order-ready-note" role="status">✓ Estado «Listo» publicado en el seguimiento web del cliente.</div>':"")+
            (!["Entregado","Cancelado"].includes(o.status)?'<div class="actions state-actions">'+
            (o.status==="Nuevo"&&!isScheduled(o)?'<button type="button" data-change="'+escape(o.uuid)+'" data-status="Preparando">Preparando</button>':"")+
            (o.status!=="Listo"&&!isScheduled(o)?'<button type="button" data-change="'+escape(o.uuid)+'" data-status="Listo">Listo</button>':"")+
            (isScheduled(o)?'<span class="muted">Se preparará mañana</span>':'<button type="button" data-change="'+escape(o.uuid)+'" data-status="Entregado">Entregado</button>')+'</div>':"")+
            '</article>';
        }).join("")+'</div></section>';
    }).join("");
    syncCompactView();
  }
  // Un único controlador, preservado aunque los pedidos se refresquen cada tres segundos.
  async function handleOrderClick(event){
    const button=event.target.closest("button");
    if(!button||( !root.contains(button) && !detailRoot?.contains(button)))return;
    const selectId=button.dataset.select;
    if(selectId){
      selectedOrderId=selectId;
      syncCompactView();
      return;
    }
    const messageId=button.dataset.message;
    if(messageId){
      const order=orders.find(o=>o.uuid===messageId);
      if(!order)return message("No se encontró este pedido.",true);
      if(!window.FillerKitchenMessages)return message("El panel de mensajes aún está cargando; actualiza Cocina.",true);
      window.FillerKitchenMessages.open(order);
      return;
    }
    const printId=button.dataset.print;
    const changeId=button.dataset.change;
    if(printId){
      const order=orders.find(o=>o.uuid===printId);
      if(!order)return message("No se encontró el pedido. Actualiza la lista.",true);
      try{FillerTickets.print(order,button.dataset.kind);}catch(error){message("No se pudo imprimir: "+error.message,true);}
      return;
    }
    if(!changeId)return;
    button.disabled=true;
    try{await FillerCloud.updateOrder(changeId,button.dataset.status);retryNow();}
    catch(error){message(error.message,true);}
    finally{button.disabled=false;}
  }
  root.addEventListener("click",handleOrderClick);
  detailRoot?.addEventListener("click",handleOrderClick);
  function paintSoundStatus(){
    const state=document.getElementById("pedidos-sound-state"), button=document.getElementById("kitchen-sound");
    if(!state||!button)return;
    const live=notifier.isEnabled();
    const label=live?"Sonido activo":"Sonido sin activar", action=live?"Probar sonido":"Activar sonido";
    if(state.textContent!==label)state.textContent=label;
    if(button.textContent!==action)button.textContent=action;
    state.dataset.state=live?"active":"paused";
  }
  function activationUI(){
    access.innerHTML='<div class="actions"><span id="pedidos-sound-state" class="pedidos-sound-state" data-state="paused" role="status">Sonido sin activar</span><button id="kitchen-sound" type="button">Activar sonido</button><label class="paper-choice">Intensidad: <select id="kitchen-volume" aria-label="Intensidad de la alarma de pedidos"><option value="normal">Normal</option><option value="alto">Alto</option><option value="max">Muy alto</option></select></label><label class="paper-choice">Papel: <select id="kitchen-paper" aria-label="Ancho de papel"><option value="80">80 mm</option><option value="58">58 mm</option></select></label><button id="kitchen-exit" class="secondary" type="button">Cerrar sesión</button><span id="sound-status" class="muted">En el celular toca Activar alarma al abrir Cocina; ajusta también el volumen multimedia.</span></div>';
    const paperInput=document.getElementById("kitchen-paper");
    paperInput.value=FillerTickets.paper();
    paperInput.addEventListener("change",()=>FillerTickets.setPaper(paperInput.value));
    paintSoundStatus();
    const volumeInput=document.getElementById("kitchen-volume");
    volumeInput.value=notifier.soundLevel();
    volumeInput.addEventListener("change",()=>{
      notifier.setSoundLevel(volumeInput.value);
      if(notifier.isEnabled())notifier.beep();
      else document.getElementById("sound-status").textContent="Intensidad guardada. Pulsa «Activar alarma» para escucharla.";
    });
    const test=document.getElementById("kitchen-sound");
    test.addEventListener("click",async()=>{
      test.disabled=true;
      try{
        const active=await notifier.enable();
        document.getElementById("sound-status").textContent=active.notifications?"✓ Avisos del sistema habilitados":"El aviso visual funciona; activa permisos para avisos del sistema";
        paintSoundStatus();
      }finally{test.disabled=false;}
    });
    document.getElementById("kitchen-exit").addEventListener("click",()=>{
      notifier.reset();FillerCloud.logout();role=null;orders=[];selectedOrderId=null;showHistory=false;
      if(historyButton){historyButton.hidden=true;historyButton.textContent="Ver historial";historyButton.setAttribute("aria-pressed","false");}
      if(detailRoot)detailRoot.textContent="Selecciona un pedido para ver sus productos y acciones.";
      if(timer)clearTimeout(timer);timer=null;loginForm();message("Sesión cerrada.");
    });
  }
  async function poll(){
    if(!role || running)return;
    running=true;
    try{
      const fresh=await FillerCloud.orders({cashierClaims:true});
      if(!role)return;
      paintSoundStatus();
      notifier.incoming(fresh.filter(o=>!isScheduled(o)));
      orders=fresh;lastSuccessfulPoll=Date.now();render();
      message("En línea con Supabase · "+new Date().toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit",second:"2-digit"})+" · Pedidos sincronizados cada 3 segundos");
    }catch(err){message("Sin conexión a pedidos: "+err.message,true);}
    finally {running=false;if(role)timer=setTimeout(poll,REFRESH_MS);}
  }
  // Indicador independiente del sondeo: señala si el navegador dejó de consultar.
  setInterval(()=>{
    if(!role||running)return;
    if(!navigator.onLine){message("Sin conexión de Windows. Los pedidos se recuperarán al volver internet.",true);return;}
    if(lastSuccessfulPoll && Date.now()-lastSuccessfulPoll>20000)
      message("⚠ Sin sincronización confirmada desde hace más de 20 segundos. Reintentando…",true);
  },5000);
  async function start(){activationUI();await poll();}
  (async()=>{
    role=await FillerCloud.staffRole();
    if(role==="cajera"){window.location.replace("caja.html");return;}
    if(role)await start();else{message("Inicia sesión para recibir pedidos en esta computadora.");loginForm();}
  })();
})();
