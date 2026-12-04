const CACHE_NAME = "filler-app-v132";
const APP_SHELL = [
  "./",
  "./index.html",
  "./mi-filler.html",
  "./encuesta-satisfaccion.html",
  "./encuesta-satisfaccion.js",
  "./mi-filler.js?v=60",
  "./mi-fiiller-editorial.css?v=3",
  "./mi-fiiller-v2.css?v=4",
  "./mi-fiiller-v2.js?v=4",
  "./fiiller-order-actions.js?v=3",
  "./pedido.html",
  "./order-tracking.js?v=41",
  "./admin.html",
  "./caja.html",
  "./caja-existencias.html",
  "./fiiller-caja-existencias.js",
  "./manifest-caja.json",
  "./manifest-admin.json",
  "./manifest-pedidos.json",
  "./control-arrow.html",
  "./control-arrow.js",
  "./almacen-fiiller.html",
  "./almacen-fiiller.js",
  "./dashboard-ventas.html",
  "./dashboard-ventas.js",
  "./integracion-ocs.html",
  "./integracion-ocs.js",
  "./crm-clientes.html",
  "./crm-clientes.js",
  "./pedidos.html",
  "./monitor.html",
  "./menu-control.html",
  "./catalogo-tpv.html",
  "./catalogo-tpv.js",
  "./extras-control.js",
  "./extras-storefront.js?v=61",
  "./fiiller-vintage-menu.css?v=5",
  "./fiiller-vintage-photos.js?v=11",
  "./fiiller-editorial.css?v=12",
  "./fiiller-editorial.js?v=10",
  "./filler-favorites-menu.js?v=5",
  "./fiiller-base.css",
  "./fiiller-menu-priority.js",
  "./fiiller-app-experience.js?v=6",
  "./fiiller-app-experience.css",
  "./fiiller-motion.css?v=2",
  "./fiiller-checkout-v5.css?v=4",
  "./fiiller-motion.js",
  "./fiiller-catalog-core.js?v=7",
  "./fiiller-drawer.js",
  "./fiiller-ux-v2.js?v=3",
  "./fiiller-ux-v2.css",
  "./fiiller-conversion.js?v=6",
  "./fiiller-conversion.css",
  "./fiiller-premium.css",
  "./storefront-features.js",
  "./chicken-availability.js",
  "./filler-favorites-menu.js",
  "./photo-store.js",
  "./filler-cloud.js",
  "./menu-cloud.js",
  "./order-notifications.js",
  "./filler-sounds.js",
  "./filler-sound-admin.js",
  "./sonidos-filler.html",
  "./ticket-printer.js",
  "./ticket-print.css",
  "./kitchen-cloud.js",
  "./kitchen-messages.js",
  "./monitor-cloud.js",
  "./storefront-cloud.js?v=54",
  "./manifest.json",
  "./pwa.js",
  "./filler-marketing-push-client.js",
  "./atencion.html",
  "./fiiller-support-alerts.js?v=2",
  "./fiiller-support-push-client.js?v=2",
  "./fiiller-customer-session.js",
  "./filler-promo-push-admin.js",
  "./promociones-admin.html",
  "./promo-chilaquiles-rojos.html",
  "./promo-deeplink.js",
  "./assets/filler-logo-oficial.webp",
  "./assets/filler-icon-192.png",
  "./assets/filler-icon-512.png",
  "./assets/filler-vitrina-hero-hd.webp"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const documentOrScript = req.mode === "navigate" || /\.(?:html|js)$/.test(url.pathname);
  if (documentOrScript) {
    // Evitar que una PWA instalada muestre una versión anterior del checkout.
    event.respondWith(
      fetch(req).then(response => {
        if (response.ok) {
          const responseCopy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(req,responseCopy)).catch(()=>{}));
        }
        return response;
      }).catch(() => caches.match(req))
    );
  } else {
    event.respondWith(caches.match(req).then(cached => cached || fetch(req)));
  }
});

// Destinos internos permitidos; evita abrir enlaces externos desde un push.
function safeMarketingTarget(value){
  if(typeof value!=="string")return null;
  if(/^\.\/index\.html(?:\?fiiller_daily=\d{8}-(?:09|12))?#(?:promociones|proximos|menu|menu-list)$/.test(value))return value;
  if(value==="./promo-chilaquiles-rojos.html")return value;
  return null;
}

// Abre la pantalla correspondiente al aviso de cocina o promoción.
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const raw=event.notification.data?.url || "./pedidos.html";
  const isSupport=event.notification.data?.type==="support";
  const isPromotion=event.notification.data?.type==="promotion" &&
    Boolean(safeMarketingTarget(raw));
  const isPrivateTracking=typeof raw==="string" &&
    /^\.\/pedido\.html#token=[0-9a-f-]{36}$/i.test(raw);
  const supportTarget=isSupport && (raw==="./atencion.html"||raw==="./atencion.html?personal=1")?raw:null;
  const target=raw==="./caja.html"?"./caja.html":supportTarget|| (isPromotion?raw:(isPrivateTracking?raw:(raw==="./pedido.html"?"./pedido.html":(raw==="./monitor.html"?"./monitor.html":"./pedidos.html"))));
  const absolute=new URL(target,self.registration.scope).href;
  event.waitUntil((async()=>{
    const all=await clients.matchAll({type:"window",includeUncontrolled:true});
    const existing=all.find(c=>{
      const seen=new URL(c.url);
      const target=new URL(absolute);
      return isPrivateTracking?seen.href===target.href:
        (seen.origin===target.origin && seen.pathname===target.pathname);
    });
    if(existing){
      if((isPromotion||isSupport)&&typeof existing.navigate==="function"){
        const changed=await existing.navigate(absolute).catch(()=>null);
        if(changed){await changed.focus();return;}
      }
      await existing.focus();
      if(!isPromotion&&!isSupport)existing.postMessage({kind:"filler-order-notification-click"});
      return;
    }
    await clients.openWindow(absolute);
  })());
});

// Web Push de promociones y estados de pedidos: solo muestra avisos recibidos.
// El envío a clientes exige consentimiento y un dispositivo suscrito al servicio.
self.addEventListener("push",event=>{
  if(!event.data)return;
  let payload={};
  try{payload=event.data.json();}catch{payload={body:event.data.text()};}
  if(payload?.type==="cashier"){
    event.waitUntil((async()=>{
      await self.registration.showNotification(String(payload.title||"Fiiller Caja").slice(0,110),{body:String(payload.body||"Nuevo aviso").slice(0,160),icon:"./assets/filler-icon-192.png",badge:"./assets/filler-icon-192.png",tag:"fiiller-cashier-"+String(payload.id||"").slice(0,40),data:{type:"cashier",url:"./caja.html"}});
      const windows=await clients.matchAll({type:"window",includeUncontrolled:true});
      for(const client of windows){if(new URL(client.url).pathname.endsWith("/caja.html"))client.postMessage({kind:"fiiller-cashier-refresh"});}
    })());return;
  }
  const support=payload?.type==="support";
  const customer=payload?.type==="customer";
  const promo=payload?.type==="promotion";
  const code=typeof payload.code==="string"?payload.code.slice(0,40):"Fiiller Café";
  const tracking=typeof payload.tracking_url==="string" && /^\.\/pedido\.html#token=[0-9a-f-]{36}$/i.test(payload.tracking_url)?payload.tracking_url:null;
  const title=support?"💬 Fiiller Café · Nuevo mensaje":promo?String(payload.title||"🥐 Fiiller Promos").slice(0,110):
    customer?"☕ Aviso de tu pedido Fiiller":"🔔 Nuevo pedido Fiiller Café";
  const body=support?"Tienes un mensaje nuevo de Fiiller.":promo?String(payload.body||"¡Descubre nuestras promociones!").slice(0,200):
    customer?String(payload.body||"Tu pedido tiene una actualización.").slice(0,160):code;
  const marketingTarget=promo?(safeMarketingTarget(payload.url)||"./index.html#promociones"):null;
  const photo=typeof payload.image==="string" && /^https:\/\/qwxydjotwhniahaovrff\.supabase\.co\/storage\/v1\/object\/public\/filler-product-images\//.test(payload.image)?
    payload.image:undefined;
  const options={
    body,
    icon:promo?(photo||"./assets/filler-icon-192.png"):"./assets/filler-icon-192.png",
    ...(promo?{}:{badge:"./assets/filler-icon-192.png"}),
    tag:support?"filler-support-"+String(payload.thread_id||"general").slice(0,50):promo?"filler-promo-"+String(payload.campaign_id||"").slice(0,40):(customer?"filler-cliente-":"filler-cocina-")+code,
    data:{type:support?"support":promo?"promotion":customer?"customer":"kitchen",url:support?(payload.url==="./atencion.html?personal=1"?"./atencion.html?personal=1":"./atencion.html"):promo?marketingTarget:customer?(tracking||"./pedido.html"):"./pedidos.html"}
  };
  if(promo&&photo)options.image=photo;
  event.waitUntil(self.registration.showNotification(title,options));
});
