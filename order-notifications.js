/* Fiiller Café — avisos visuales de pedidos mientras Cocina/Monitor están abiertos.
 * La ventana visual no requiere permisos de Windows; el aviso del sistema sí.
 * El push con el navegador cerrado requiere un servidor VAPID.
 */
(() => {
  "use strict";
  const SCREEN=location.pathname.endsWith("/monitor.html")?"monitor":"pedidos";
  const KEY="filler_seen_"+SCREEN+"_v2";
  const MAX_AGE=30*60*1000;
  const VOLUME_KEY="filler_kitchen_alert_volume_v1";
  const LEVELS=Object.freeze({normal:.25,alto:.46,max:.67});
  const readLevel=()=>{
    try{const value=localStorage.getItem(VOLUME_KEY);return Object.hasOwn(LEVELS,value)?value:"max";}
    catch{return "max";}
  };
  const writeLevel=value=>{
    if(!Object.hasOwn(LEVELS,value))return;
    try{localStorage.setItem(VOLUME_KEY,value);}catch{}
  };
  const originalTitle=document.title;
  let seen=[];
  try{
    const stored=JSON.parse(sessionStorage.getItem(KEY)||"[]");
    if(Array.isArray(stored))seen=stored.filter(v=>typeof v==="string").slice(-350);
  }catch{}
  const saveSeen=()=>{try{sessionStorage.setItem(KEY,JSON.stringify(seen));}catch{}};

  function create({onStatus=()=>{},untilTaken=false}={}) {
    let audio=null, audioEnabled=false, lastNotice=null, reminder=null;
    const pendingNotices=new Map();
    const overlay=document.createElement("section");
    overlay.id="filler-order-popup";
    overlay.hidden=true;
    overlay.setAttribute("role","alertdialog");
    overlay.setAttribute("aria-modal","true");
    overlay.setAttribute("aria-labelledby","filler-popup-title");
    overlay.setAttribute("aria-describedby","filler-popup-details");
    overlay.style.cssText="display:flex;align-items:center;justify-content:center;position:fixed;inset:0;z-index:2147483647;background:rgba(6,28,22,.83);padding:16px";
    overlay.innerHTML=
      '<div style="width:min(100%,570px);background:#fffdf5;border:5px solid #ffa924;border-radius:26px;box-shadow:0 30px 110px rgba(0,0,0,.55);padding:27px 23px;color:#143e2b;font-family:system-ui,sans-serif;text-align:center">'+
      '<div aria-hidden="true" style="font-size:66px;line-height:1.2">🔔</div>'+
      '<h2 id="filler-popup-title" style="margin:9px 0;font-size:clamp(25px,5vw,37px);line-height:1.15;color:#125537">¡Nuevo pedido recibido!</h2>'+
      '<p id="filler-popup-details" style="margin:12px 0;font-size:clamp(18px,3vw,24px);line-height:1.5;color:#233d30;font-weight:750"></p>'+
      '<div style="font-size:14px;background:#fff1cd;border:1px solid #ffd98e;border-radius:11px;padding:10px;margin:14px 0;color:#745114">Pedido recibido en cocina · Confirma que lo viste</div>'+
      '<div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap">'+
      '<button type="button" id="filler-popup-show" style="font:inherit;font-size:16px;font-weight:850;border:0;border-radius:13px;background:#006241;color:#fff;padding:15px 19px;cursor:pointer;min-width:145px">Ver pedido</button>'+
      '<button type="button" id="filler-popup-close" style="font:inherit;font-size:16px;font-weight:850;border:2px solid #bfcfc2;border-radius:13px;background:#f5f8f5;color:#16432e;padding:13px 19px;cursor:pointer">Entendido</button>'+
      '</div></div>';
    const css=document.createElement("style");
    css.textContent="#filler-order-popup[hidden]{display:none!important}";
    document.head.appendChild(css);
    document.body.appendChild(overlay);

    const stopReminder=()=>{if(reminder!==null){clearInterval(reminder);reminder=null;}};
    const close=()=>{pendingNotices.clear();stopReminder();overlay.hidden=true;document.title=originalTitle;};
    function remindUntilAcknowledged(){
      stopReminder();
      // Solo mientras el personal no confirme que vio el pedido.
      reminder=setInterval(()=>{if(!overlay.hidden && audioEnabled)sound();},11000);
    }
    // La alarma solo se silencia con una acción explícita del operador.
    overlay.querySelector("#filler-popup-close").addEventListener("click",close);
    overlay.querySelector("#filler-popup-show").addEventListener("click",()=>{
      close();document.getElementById("orders")?.scrollIntoView({behavior:"smooth",block:"start"});
    });

    function showVisual(title,details){
      overlay.querySelector("#filler-popup-title").textContent=title;
      overlay.querySelector("#filler-popup-details").textContent=details;
      overlay.hidden=false;
      document.title="🔔 PEDIDO NUEVO — Fiiller Café";
      overlay.querySelector("#filler-popup-show").focus({preventScroll:true});
    }
    // Sonido oficial Fiiller Café: versión de cocina del motivo do-mi-sol-do.
    function sound(){
      if(!audioEnabled||!audio)return;
      audio.resume().then(()=>{
        window.FillerSounds?.prepare(audio).catch(()=>{});
        if(window.FillerSounds?.play(audio,"newOrder",readLevel()))return;
        // Respaldo sencillo si el archivo de identidad sonora no cargó.
        const at=audio.currentTime+.02,osc=audio.createOscillator(),gain=audio.createGain();
        osc.type="triangle";osc.frequency.setValueAtTime(783.99,at);
        gain.gain.setValueAtTime(.001,at);
        gain.gain.linearRampToValueAtTime(.25,at+.02);
        gain.gain.exponentialRampToValueAtTime(.001,at+.50);
        osc.connect(gain);gain.connect(audio.destination);
        osc.start(at);osc.stop(at+.52);
        osc.onended=()=>{osc.disconnect();gain.disconnect();};
      }).catch(()=>onStatus("El celular bloqueó el audio. Toca «Activar alarma» para habilitarlo.",true));
    }
    async function systemNotification(title,details,tag){
      if(!("Notification" in window)||Notification.permission!=="granted")return false;
      const icon="./assets/filler-icon-192.png";
      const options={body:details,icon,badge:icon,tag,renotify:true,requireInteraction:true,
        data:{url:SCREEN==="monitor"?"./monitor.html":"./pedidos.html"}};
      try{
        if("serviceWorker" in navigator){
          const registration=await navigator.serviceWorker.getRegistration();
          if(registration?.active&&typeof registration.showNotification==="function"){
            await registration.showNotification(title,options);return true;
          }
        }
        const notification=new Notification(title,options);
        notification.onclick=()=>{window.focus();document.getElementById("orders")?.scrollIntoView({block:"start"});notification.close();};
        return true;
      }catch(error){
        onStatus("La alerta visual funciona; el sistema bloqueó la notificación externa.",true);
        return false;
      }
    }
    async function enable(){
      // La solicitud de permiso comienza durante el clic, antes de operaciones asincrónicas.
      const permissionRequest=("Notification" in window&&Notification.permission==="default")
        ? Notification.requestPermission()
        : Promise.resolve("Notification" in window?Notification.permission:"unsupported");
      try{
        if(!audio)audio=new (window.AudioContext||window.webkitAudioContext)();
        await audio.resume();audioEnabled=true;
        await window.FillerSounds?.prepare(audio).catch(()=>{});
      }catch(error){onStatus("Audio no disponible: "+error.message,true);}
      let permission="unsupported";
      try{permission=await permissionRequest;}catch{}
      showVisual("🔔 Prueba de notificación","Prueba visual. No se creó ningún pedido.");
      sound();
      await systemNotification("🔔 Prueba Fiiller Café","Notificación de prueba, sin pedido real.","filler-test-"+SCREEN);
      if(permission==="granted")onStatus("✓ Alerta visual, sonido y avisos del sistema habilitados.");
      else onStatus("✓ Alerta visual y sonido activos. Avisos del sistema: "+(permission==="denied"?"permiso bloqueado":"permiso pendiente")+".");
      return {sound:audioEnabled,notifications:permission==="granted",permission};
    }
    const alertId=o=>String(o?.uuid||o?.id||"");
    function showPendingNotice(){
      const pending=[...pendingNotices.values()];
      if(!pending.length)return;
      lastNotice=pending[0];
      const qty=pending.reduce((n,o)=>n+(Array.isArray(o.items)?o.items:[])
        .reduce((sum,i)=>sum+Number(i.qty||0),0),0);
      showVisual(pending.length===1?"🔔 ¡Nuevo pedido recibido!":"🔔 "+pending.length+" pedidos nuevos",
        pending.map(o=>String(o.id)).join(" · ")+" · "+qty+" artículos");
    }
    async function closeHandledNotices(ids){
      if(!ids.size||!navigator.serviceWorker?.getRegistration)return;
      try{
        const registration=await navigator.serviceWorker.getRegistration();
        for(const notice of await registration?.getNotifications?.()||[]){
          if(notice.tag.startsWith("filler-new-")&&ids.has(notice.tag.slice(11)))notice.close();
        }
      }catch{}
    }
    function incoming(orders){
      if(untilTaken&&Array.isArray(orders)){
        const handled=new Set(orders.filter(o=>o?.status!=="Nuevo"&&alertId(o)).map(alertId));
        let changed=false;
        for(const key of handled)changed=pendingNotices.delete(key)||changed;
        if(changed&&!pendingNotices.size)close();
        else if(changed)showPendingNotice();
        void closeHandledNotices(handled);
      }
      const incomingOrders=(Array.isArray(orders)?orders:[]).filter(o=>{
        const id=String(o?.uuid||o?.id||""),ts=Number(o?.createdTs),age=Date.now()-ts;
        return o?.status==="Nuevo"&&id&&Number.isFinite(ts)&&age>=-120000&&age<MAX_AGE&&!seen.includes(id);
      });
      if(!incomingOrders.length)return;
      // Si entra otro pedido antes de confirmar el anterior, seguir mostrando la alerta.
      if(!overlay.hidden){
        const previous=overlay.querySelector("#filler-popup-details")?.textContent||"";
        onStatus("Hay nuevos pedidos mientras una alarma sigue pendiente de confirmación.");
      }
      const ids=incomingOrders.map(o=>String(o.uuid||o.id));
      seen=[...new Set([...seen,...ids])].slice(-350);
      saveSeen();
      lastNotice=incomingOrders[0];
      const qty=incomingOrders.reduce((n,o)=>n+(Array.isArray(o.items)?o.items:[])
        .reduce((sum,i)=>sum+Number(i.qty||0),0),0);
      const title=incomingOrders.length===1?"🔔 ¡Nuevo pedido recibido!":"🔔 "+incomingOrders.length+" pedidos nuevos";
      const details=(incomingOrders.length===1?String(incomingOrders[0].id):incomingOrders.map(o=>String(o.id)).join(" · "))+
        " · "+qty+" artículos";
      if(untilTaken){for(const o of incomingOrders)pendingNotices.set(alertId(o),o);showPendingNotice();}
      else showVisual(title,details);
      sound();
      // Complemento háptico para móviles compatibles; no sustituye al sonido.
      try{if("vibrate" in navigator)navigator.vibrate([220,90,220,90,350]);}catch{}
      remindUntilAcknowledged();
      systemNotification("🔔 Nuevo pedido Fiiller Café",details,"filler-new-"+ids[0]);
    }
    return Object.freeze({enable,incoming,reset:close,beep:sound,isEnabled:()=>audioEnabled&&audio?.state==="running",
      soundLevel:readLevel,setSoundLevel:writeLevel,
      permission:()=>("Notification" in window?Notification.permission:"unsupported"),lastNotice:()=>lastNotice});
  }
  window.FillerOrderNotifications=Object.freeze({create});
})();
