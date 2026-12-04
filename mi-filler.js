(() => {
"use strict";
const BASE="https://qwxydjotwhniahaovrff.supabase.co";
const KEY="sb_publishable_17NekbDHp_ssL_Pf-CnqPg_v0acxqn3";
const STORE="filler_customer_session_v1";
const AUTH_RETURN=new URL("./mi-filler.html",window.location.href).href;
const $=id=>document.getElementById(id);
let session=null,profile=null,recoveryAccess=null;
const message=(text,bad=false)=>{const el=$("message");el.hidden=false;el.textContent=text;el.className="notice"+(bad?" error":"");};
const headers=()=>({"apikey":KEY,"Content-Type":"application/json"});
function save(value){session=value;try{if(value){const data=JSON.stringify(value);localStorage.setItem(STORE,data);sessionStorage.setItem(STORE,data);}else{localStorage.removeItem(STORE);sessionStorage.removeItem(STORE);}}catch(error){console.warn("Fiiller session storage unavailable",error);}}
try{session=JSON.parse(localStorage.getItem(STORE)||sessionStorage.getItem(STORE)||"null");if(session?.access_token)save(session);}catch{}
async function auth(path,body){
const res=await fetch(BASE+"/auth/v1/"+path,{method:"POST",headers:headers(),body:JSON.stringify(body)});
const json=await res.json().catch(()=>({}));
if(!res.ok){const error=Error(json.msg||json.error_description||json.message||"No se pudo completar la solicitud.");error.status=res.status;throw error;}
return json;
}
let refreshPromise=null;
async function token(){
 if(!session?.access_token)return null;
 const now=Math.floor(Date.now()/1000);
 if(session.expires_at && session.expires_at<=now+90){
  if(!session.refresh_token)return null;
  if(!refreshPromise){
   refreshPromise=(async()=>{
    try{
     const updated=await auth("token?grant_type=refresh_token",{refresh_token:session.refresh_token});
     if(!updated?.access_token||!updated?.refresh_token)throw Error("Respuesta de sesión incompleta.");
     save({...session,...updated,user:updated.user||session.user,
       expires_at:updated.expires_at||Math.floor(Date.now()/1000)+Number(updated.expires_in||3600)});
     return session.access_token;
    }catch(error){
     if([400,401,403].includes(Number(error.status)))save(null);
     return null;
    }finally{refreshPromise=null;}
   })();
  }
  return refreshPromise;
 }
 return session.access_token;
}
window.FillerCustomerAuth=Object.freeze({
 getSession:async()=>{const access=await token();return access?{...session,access_token:access}:null;}
});
async function request(path,{method="GET",body}={}){
const access=await token();if(!access)throw Error("Tu sesión terminó. Inicia sesión de nuevo.");
const res=await fetch(BASE+"/rest/v1/"+path,{method,headers:{...headers(),Authorization:"Bearer "+access, ...(method!=="GET"?{Prefer:"return=representation"}:{})},body:body===undefined?undefined:JSON.stringify(body),cache:"no-store"});
const data=await res.json().catch(()=>null);if(!res.ok)throw Error(data?.message||"No se pudo guardar el perfil.");return data;
}
function tab(which){
$("register").hidden=which!=="register";
$("login").hidden=which!=="login";
$("recover").hidden=which!=="recover";
$("new-password").hidden=which!=="new-password";
$("tab-register").className=which==="register"?"":"secondary";
$("tab-login").className=which==="login"?"":"secondary";
$("tab-register").setAttribute("aria-pressed",String(which==="register"));
$("tab-login").setAttribute("aria-pressed",String(which==="login"));
}
// La encuesta invita a crear cuenta, sin duplicar registros ni pedir el correo de nuevo.
try {
  const params=new URLSearchParams(window.location.search);
  if(params.get("modo")==="ingresar")tab("login");
  if(params.get("modo")==="registro"){
    tab("register");
    const surveyEmail=sessionStorage.getItem("filler_survey_signup_email");
    const surveyName=sessionStorage.getItem("filler_survey_signup_name");
    if(surveyEmail && $("register")?.elements?.email){
      $("register").elements.email.value=surveyEmail;
      sessionStorage.removeItem("filler_survey_signup_email");
    }
    if(surveyName && $("register")?.elements?.name){
      $("register").elements.name.value=surveyName.slice(0,60);
      sessionStorage.removeItem("filler_survey_signup_name");
    }
  }
}catch{}
$("tab-register").addEventListener("click",()=>tab("register"));
$("tab-login").addEventListener("click",()=>tab("login"));
$("forgot-link").addEventListener("click",()=>{
  $("recover").elements.email.value=$("login").elements.email.value.trim();
  tab("recover");
});
$("back-login").addEventListener("click",()=>tab("login"));
$("recover").addEventListener("submit",async e=>{
  e.preventDefault();
  const form=e.currentTarget,button=form.querySelector("button[type=submit]");
  button.disabled=true;
  try{
    const email=form.elements.email.value.trim();
    // Primero correo de marca Fiiller. Ante un fallo de Resend, restaurar el proveedor de Auth.
    let response;
    try{
      response=await fetch(BASE+"/functions/v1/filler-branded-recovery",{
        method:"POST",headers:headers(),body:JSON.stringify({email}),cache:"no-store"
      });
    }catch{response=null;}
    if(response?.status===429)throw Error("Ya solicitaste un correo recientemente. Revisa la bandeja o espera unos minutos antes de repetir.");
    if(!response?.ok){
      response=await fetch(BASE+"/auth/v1/recover?redirect_to="+encodeURIComponent(AUTH_RETURN),{
        method:"POST",headers:headers(),body:JSON.stringify({email}),cache:"no-store"
      });
      const fallback=await response.json().catch(()=>({}));
      if(!response.ok)throw Error(fallback.msg||fallback.error_description||fallback.message||"No se pudo enviar la recuperación.");
      message("Solicitud recibida por el servicio de respaldo. Revisa tu bandeja, spam y promociones.");
    }else{
      message("Solicitud de recuperación de Fiiller enviada. Revisa tu bandeja, spam y promociones.");
    }
  }catch(err){message(err.message,true);}finally{button.disabled=false;}
});
$("new-password").addEventListener("submit",async e=>{
  e.preventDefault();
  const form=e.currentTarget,button=form.querySelector("button[type=submit]");
  const password=form.elements.password.value;
  if(password!==form.elements.confirm_password.value){message("Las contraseñas no coinciden.",true);return;}
  if(!recoveryAccess){message("Enlace de recuperación inválido o vencido. Solicita uno nuevo.",true);return;}
  button.disabled=true;
  try{
    const response=await fetch(BASE+"/auth/v1/user",{
      method:"PUT",headers:{...headers(),Authorization:"Bearer "+recoveryAccess},
      body:JSON.stringify({password})
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(data.msg||data.error_description||data.message||"No se pudo actualizar la contraseña.");
    recoveryAccess=null;history.replaceState(null,"",location.pathname);
    tab("login");
    message("✓ Contraseña actualizada. Ahora inicia sesión con tu nueva contraseña.");
  }catch(err){message(err.message,true);}finally{button.disabled=false;}
});
function editProfile(open){
  const fields=$("profile-edit"),toggle=$("edit-profile"),summary=$("profile-display");
  if(!fields||!toggle)return;
  fields.hidden=!open;
  if(summary)summary.hidden=open;
  toggle.setAttribute("aria-expanded",String(open));
  toggle.textContent=open?"Cerrar edición":"Editar datos";
  const name=$("profile-name-editor");if(name)name.required=open;
  if(open)name?.focus();
}
function updateLastOrder(){
  const link=$("member-orders-link"),description=$("member-orders-description");
  if(!link||!description)return;
  // Una cuenta autenticada solo puede abrir pedidos asociados a esa misma cuenta.
  // No reutilizar enlaces locales de invitados u otras personas en dispositivos compartidos.
  link.hidden=true;description.textContent="";
  link.href="./mi-filler.html#mi-pedidos";link.removeAttribute("aria-disabled");link.removeAttribute("tabindex");
  link.classList.remove("is-inactive");
}
const escHistory=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// Un mismo criterio comercial para favoritos e historial; el servidor sigue
// verificando existencia y vigencia al confirmar cualquier pedido.
function isAvailableToOrder(product){
  if(!product||product.active===false||!Number.isFinite(Number(product.stock))||Number(product.stock)<=0)return false;
  const normalized=String(product.name||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const item={id:product.id,name:product.name,cat:product.category};
  return !(/hot\s*cakes?|panqueques?/.test(normalized)||
    window.FiillerAvailability?.isChilaquiles(item)||
    window.FiillerAvailability?.isDiscontinuedProduct(item)||
    window.FiillerAvailability?.isChickenProduct(item));
}


const DRAFT_KEY="filler_pending_cart_v1";
let recentOrders=[];
function prepareCart(lines,source){
  const safe=(Array.isArray(lines)?lines:[]).slice(0,80).map(item=>({
    id:String(item?.id||"").slice(0,180),
    qty:Number(item?.qty),
    extras:(Array.isArray(item?.extras)?item.extras:[]).slice(0,15)
      .map(extra=>String(typeof extra==="string"?extra:extra?.id||"").slice(0,180)).filter(Boolean)
  })).filter(item=>item.id&&Number.isSafeInteger(item.qty)&&item.qty>0&&item.qty<=100);
  if(!safe.length)throw Error("Este pedido ya no tiene productos disponibles para preparar.");
  sessionStorage.setItem(DRAFT_KEY,JSON.stringify({createdAt:Date.now(),source,lines:safe}));
  window.location.assign("./index.html#pedido");
}
async function loadMyFavorites(){
  const list=$("member-favorites-list"),summary=$("member-favorites-summary");
  if(!list||!summary||!session?.user?.id)return;
  list.innerHTML='<p class="muted">Consultando tus favoritos…</p>';
  try{
    const [rows,products]=await Promise.all([
      request("filler_customer_favorites?select=product_id,created_at&user_id=eq."+encodeURIComponent(session.user.id)+"&order=created_at.desc"),
      request("filler_products?select=id,name,category,price,stock,image_url,active&active=eq.true")
    ]);
    const byId=new Map((Array.isArray(products)?products:[]).map(p=>[String(p.id),p]));
    const favorites=Array.isArray(rows)?rows:[];
    summary.textContent=favorites.length+" producto"+(favorites.length===1?"":"s")+" guardado"+(favorites.length===1?"":"s")+" en tu cuenta.";
    window.dispatchEvent(new CustomEvent("fiiller:my-favorites-count",{detail:{count:favorites.length}}));
    if(!favorites.length){
      list.innerHTML='<p class="muted">Aún no guardas favoritos. En el menú, toca el corazón ♡ de los productos que te gustan.</p>';
      return;
    }
    const money=value=>"$"+Number(value||0).toLocaleString("es-MX",{minimumFractionDigits:2,maximumFractionDigits:2});
    list.innerHTML=favorites.map(f=>{
      const id=String(f.product_id),product=byId.get(id);
      const canOrder=isAvailableToOrder(product);
      const image=product?.image_url&&/^https:\/\//i.test(product.image_url)
        ? '<img src="'+escHistory(product.image_url)+'" alt="" loading="lazy" decoding="async">'
        : '<span aria-hidden="true">☕</span>';
      return '<article class="mi-v2-favorite-card"><div class="mi-v2-fav-image">'+image+'</div>'+
        '<div class="mi-v2-fav-content"><strong>'+escHistory(product?.name||"Producto no disponible")+'</strong><small>'+
        (product?(money(product.price)+(canOrder?" · Disponible":" · No disponible")):"Ya no está en el menú")+'</small>'+
        '<div class="mi-v2-fav-actions"><button type="button" data-favorite-order="'+escHistory(id)+'"'+(canOrder?"":" disabled")+'>+ Agregar</button>'+
        '<button type="button" class="secondary" data-favorite-remove="'+escHistory(id)+'" aria-label="Quitar '+escHistory(product?.name||"producto")+' de mis favoritos">Quitar ♡</button></div></div></article>';
    }).join("");
  }catch(error){
    summary.textContent="";
    list.textContent="No se pudieron consultar tus favoritos: "+error.message;
  }
}
$("refresh-my-favorites")?.addEventListener("click",loadMyFavorites);
$("member-favorites-list")?.addEventListener("click",async event=>{
  const order=event.target.closest("[data-favorite-order]");
  if(order){
    try{prepareCart([{id:order.dataset.favoriteOrder,qty:1,extras:[]}],"favoritos");}
    catch(error){message(error.message,true);}
    return;
  }
  const remove=event.target.closest("[data-favorite-remove]");
  if(!remove)return;
  remove.disabled=true;
  try{
    await request("filler_customer_favorites?user_id=eq."+encodeURIComponent(session.user.id)+"&product_id=eq."+encodeURIComponent(remove.dataset.favoriteRemove),{method:"DELETE"});
    await loadMyFavorites();
  }catch(error){message("No pudimos quitar el favorito: "+error.message,true);}
  finally{remove.disabled=false;}
});

async function loadMyOrderHistory(){
  const list=$("member-orders-list"),summary=$("member-orders-summary");
  if(!list||!summary||!session?.user?.id)return;
  list.classList.remove("mi-v2-orders-expanded");
  const more=$("mi-v2-orders-more");
  if(more){more.hidden=true;more.setAttribute("aria-expanded","false");}
  list.innerHTML='<p class="muted">Consultando tus pedidos…</p>';
  try{
    const since=new Date(Date.now()-90*24*60*60*1000).toISOString();
    // Supabase RLS comprueba auth.uid() tanto en órdenes como en sus artículos.
    const path="filler_orders?select=id,public_code,tracking_token,pickup,status,total,created_at,filler_order_items(product_id,name,qty,price,extras)&customer_user_id=eq."+
      encodeURIComponent(session.user.id)+"&created_at=gte."+encodeURIComponent(since)+"&order=created_at.desc&limit=100";
    // El fallo en catálogo nunca debe impedir consultar el historial privado.
    const [ordersResult,catalogResult]=await Promise.allSettled([
      request(path),
      request("filler_products?select=id,name,category,stock,active&active=eq.true")
    ]);
    if(ordersResult.status!=="fulfilled")throw ordersResult.reason;
    const orders=Array.isArray(ordersResult.value)?ordersResult.value:[];
    const currentCatalog=catalogResult.status==="fulfilled"&&Array.isArray(catalogResult.value)
      ? new Map(catalogResult.value.map(p=>[String(p.id),p])) : null;
    recentOrders=orders;
    const money=value=>"$"+Number(value||0).toLocaleString("es-MX",{minimumFractionDigits:2,maximumFractionDigits:2});
    summary.textContent=orders.length+" pedido"+(orders.length===1?"":"s")+" en los últimos 90 días · Total registrado "+money(orders.reduce((n,o)=>n+Number(o.total||0),0));
    // El pedido más reciente de la cuenta se puede consultar desde otro dispositivo.
    if(orders.length){
      const latest=orders[0],tracking=String(latest.tracking_token||"");
      if(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tracking)){
        const shortcut=$("member-orders-link"),description=$("member-orders-description");
        if(shortcut&&description){
          shortcut.href="./pedido.html#token="+encodeURIComponent(tracking);shortcut.hidden=false;
          shortcut.removeAttribute("aria-disabled");shortcut.removeAttribute("tabindex");
          shortcut.classList.remove("is-inactive");
          description.textContent="Pedido "+String(latest.public_code||"")+" · "+String(latest.status||"");
        }
      }
    }
    if(!orders.length){
      list.innerHTML='<p class="muted">Todavía no tienes pedidos asociados a tu cuenta en los últimos 90 días. Inicia sesión antes de tu próximo pedido para guardarlo aquí.</p>';
      return;
    }
    list.innerHTML=orders.map(o=>{
      const items=(o.filler_order_items||[]).map(i=>escHistory(i.qty)+" × "+escHistory(i.name)).join(" · ");
      const date=new Date(o.created_at).toLocaleDateString("es-MX",{day:"2-digit",month:"short",year:"numeric"});
      const rawPickup=String(o.pickup||"");
      const pickupDate=new Date(rawPickup.replace(" ","T"));
      const pickup=!Number.isNaN(pickupDate.getTime())
        ? pickupDate.toLocaleString("es-MX",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",hour12:false})
        : rawPickup;
      const tracking=String(o.tracking_token||"");
      const follow=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tracking)
        ? '<a href="./pedido.html#token='+encodeURIComponent(tracking)+'">Ver seguimiento →</a>' : '';
      const status=String(o.status||"");
      return '<article class="mi-v2-order-item">'+
        '<div class="mi-v2-order-header"><strong>'+escHistory(o.public_code)+'</strong><span class="mi-v2-order-status" data-status="'+escHistory(status)+'">'+escHistory(status)+'</span></div>'+
        '<span class="mi-v2-order-date">Registrado: '+escHistory(date)+' · Recoger: '+escHistory(pickup)+'</span>'+
        '<p class="mi-v2-order-products">'+(items||"Productos registrados")+'</p>'+
        '<div class="mi-v2-order-bottom"><strong>'+money(o.total)+'</strong><div class="mi-v2-order-actions">'+follow+
        (currentCatalog
          ? (o.filler_order_items||[]).some(line=>isAvailableToOrder(currentCatalog.get(String(line.product_id))))
            ? '<button type="button" class="secondary" data-reorder="'+escHistory(o.id)+'">Volver a pedir ↻</button>'
            : '<a class="mi-v2-reorder-unavailable" href="./index.html#menu" aria-label="Productos agotados o retirados, explorar el menú actual">Productos no disponibles · Ver menú</a>'
          : '<button type="button" class="secondary" data-reorder="'+escHistory(o.id)+'">Comprobar disponibilidad</button>')+
        '</div></div></article>';
    }).join("");
    if(more && orders.length>5){
      more.hidden=false;
      more.textContent="Ver "+(orders.length-5)+" pedidos más";
    }
  }catch(error){
    summary.textContent="";
    list.textContent="No se pudo consultar tu historial: "+error.message;
    if(more)more.hidden=true;
  }
}
$("mi-v2-orders-more")?.addEventListener("click",()=>{
  const list=$("member-orders-list"),button=$("mi-v2-orders-more");
  if(!list||!button)return;
  const expanded=list.classList.toggle("mi-v2-orders-expanded");
  button.setAttribute("aria-expanded",String(expanded));
  button.textContent=expanded?"Mostrar menos":"Ver "+Math.max(0,list.querySelectorAll(".mi-v2-order-item").length-5)+" pedidos más";
  if(!expanded)button.scrollIntoView({behavior:window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches?"auto":"smooth",block:"nearest"});
});
$("refresh-my-orders")?.addEventListener("click",loadMyOrderHistory);
// Antes de repetir un pedido, consultar el catálogo vigente. No reactivar recetas retiradas.
async function repeatOrderSafely(order){
 const button=$("member-orders-list").querySelector('[data-reorder="'+CSS.escape(String(order.id))+'"]');
 if(button)button.disabled=true;
 try{
   const products=await request("filler_products?select=id,name,category,stock,active&active=eq.true");
   if(!Array.isArray(products))throw Error("No pudimos verificar el catálogo actual.");
   const available=new Map(products.map(product=>[String(product.id),product]));
   const source=Array.isArray(order.filler_order_items)?order.filler_order_items:[];
   const valid=[];
   let skipped=0;
   for(const line of source){
     const product=available.get(String(line.product_id||""));
     if(!isAvailableToOrder(product)){skipped++;continue;}
     const requested=Math.floor(Number(line.qty||0));
     const qty=Math.min(requested,Math.floor(Number(product.stock)));
     if(qty<1){skipped++;continue;}
     if(qty<requested)skipped++;
     valid.push({id:product.id,qty,extras:line.extras});
   }
   if(!valid.length)throw Error("Los productos de este pedido ya no están disponibles. Explora el menú actual.");
   if(skipped && !window.confirm("Algunos productos ya no están disponibles o cambiaron de existencia. Se omitirá o ajustará "+skipped+" artículo(s). ¿Deseas continuar con los disponibles?"))return;
   prepareCart(valid,"repetir pedido");
 }catch(error){message(error.message,true);}
 finally{if(button?.isConnected)button.disabled=false;}
}
$("member-orders-list")?.addEventListener("click",event=>{
 const button=event.target.closest("[data-reorder]");
 if(!button)return;
 const order=recentOrders.find(item=>item.id===button.dataset.reorder);
 if(order)repeatOrderSafely(order);
});

const trackingUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function parseGuestTracking(value){
  const raw=String(value||"").trim();
  if(trackingUuid.test(raw))return raw;
  const match=raw.match(/(?:^|[#?&])token=([0-9a-f-]{36})(?:$|[&#?])/i);
  if(match&&trackingUuid.test(match[1]))return match[1];
  throw Error("Pega el enlace privado de seguimiento del pedido, no solo el folio.");
}
function claimStatus(text,bad=false){
  const el=$("claim-order-status");
  if(!el)return;
  el.textContent=text;el.style.color=bad?"#a63327":"#006241";
}
$("claim-last-device")?.addEventListener("click",()=>{
  let saved=null;
  try{saved=JSON.parse(localStorage.getItem("filler_last_tracking_v1")||"null");}catch{}
  const value=String(saved?.token||"");
  if(!trackingUuid.test(value)){
    claimStatus("No hay un enlace de pedido guardado en este celular. Pega el que recibiste al comprar.",true);
    return;
  }
  $("claim-order-form").elements.tracking.value="./pedido.html#token="+value;
  claimStatus("Enlace recuperado de este celular. Confirma el teléfono usado en ese pedido.");
});
$("claim-order-form")?.addEventListener("submit",async event=>{
  event.preventDefault();
  const form=event.currentTarget,button=$("claim-order-submit");
  if(button.disabled)return;
  button.disabled=true;claimStatus("Verificando el pedido…");
  try{
    const access=await token();
    if(!access)throw Error("Inicia sesión para vincular un pedido.");
    const tracking_token=parseGuestTracking(form.elements.tracking.value);
    const phone=form.elements.phone.value.trim();
    if(phone.replace(/\D/g,"").length<8)throw Error("Escribe el teléfono que registraste al comprar.");
    const response=await fetch(BASE+"/functions/v1/filler-claim-guest-order",{
      method:"POST",
      headers:{apikey:KEY,Authorization:"Bearer "+access,"Content-Type":"application/json"},
      body:JSON.stringify({tracking_token,phone}),cache:"no-store"
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.ok)throw Error(data.message||"No pudimos vincular ese pedido.");
    claimStatus("✓ Pedido "+String(data.code||"")+" vinculado a tu cuenta. Ya aparece en tu historial.");
    form.elements.tracking.value="";
    await loadMyOrderHistory();
  }catch(error){claimStatus(error.message||"No pudimos vincular el pedido.",true);}
  finally{button.disabled=false;}
});

function showMember(){
  $("visitor").hidden=true;$("member").hidden=false;
  const display=String(profile?.full_name||session?.user?.user_metadata?.filler_display_name||"cliente").trim()||"cliente";
  $("member-name").textContent=display;
  $("member-email").textContent=session?.user?.email||"";
  const initials=display.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0].toUpperCase()).join("");
  $("avatar-initials").textContent=initials||"FC";
  $("profile-view-name").textContent=display;
  $("profile-view-email").textContent=session?.user?.email||"—";
  $("profile-view-phone").textContent=profile?.phone||"Sin registrar";
  const f=$("preferences");f.elements.name.value=display;
  f.elements.phone.value=profile?.phone||"";
  f.elements.promotions.checked=!!profile?.promotions_opt_in;
  const claimForm=$("claim-order-form");if(claimForm)claimForm.elements.phone.value=profile?.phone||"";
  editProfile(false);
  updateLastOrder();
  loadMyOrderHistory();
  loadMyFavorites();
  window.dispatchEvent(new Event("fiiller:member-ready"));
  window.FillerPushClient?.refresh?.();
}
$("edit-profile").addEventListener("click",()=>{
  editProfile($("profile-edit").hidden);
});
$("cancel-profile-edit").addEventListener("click",()=>{
  const f=$("preferences");
  f.elements.name.value=profile?.full_name||"";
  f.elements.phone.value=profile?.phone||"";
  editProfile(false);
});
async function loadProfile(){
const access=await token();
if(!access){$("visitor").hidden=false;$("member").hidden=true;$("temporary-password-required").hidden=true;return;}
// Leer el estado actual desde el servidor; nunca confiar solamente en la sesión guardada.
const accountResponse=await fetch(BASE+"/auth/v1/user",{
  headers:{"apikey":KEY,"Authorization":"Bearer "+access},cache:"no-store"
});
if(!accountResponse.ok)throw Error("Tu sesión necesita actualizarse. Inicia sesión otra vez.");
const currentUser=await accountResponse.json();
session.user=currentUser;save(session);
if(currentUser.app_metadata?.filler_require_password_change===true){
  $("visitor").hidden=true;$("member").hidden=true;
  $("temporary-password-required").hidden=false;
  message("Para seguir usando Mi Fiiller, reemplaza la contraseña temporal que te proporcionó administración.");
  return;
}
$("temporary-password-required").hidden=true;
const rows=await request("filler_customers?select=user_id,full_name,phone,promotions_opt_in&user_id=eq."+encodeURIComponent(session.user.id));
profile=rows?.[0]||null;
if(!profile){
profile={full_name:session.user?.user_metadata?.filler_display_name||"",phone:null,promotions_opt_in:false};
showMember();
message("Completa tus datos desde «Editar datos». Las promociones están desactivadas hasta que las aceptes.");
return;
}
showMember();
}
$("temporary-password-form").addEventListener("submit",async e=>{
  e.preventDefault();
  const form=e.currentTarget,button=form.querySelector("button[type=submit]");
  const password=form.elements.password.value;
  if(password.length<10||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password)){
    message("Usa al menos 10 caracteres, incluyendo letras y números.",true);return;
  }
  if(password!==form.elements.confirm_password.value){
    message("Las contraseñas nuevas no coinciden.",true);return;
  }
  button.disabled=true;
  try{
    const access=await token();
    if(!access)throw Error("Tu sesión terminó. Inicia sesión nuevamente.");
    const response=await fetch(BASE+"/functions/v1/filler-clientes-admin",{
      method:"POST",headers:{"apikey":KEY,"authorization":"Bearer "+access,"content-type":"application/json"},
      body:JSON.stringify({action:"complete_temporary_password",password}),
      cache:"no-store"
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.ok)throw Error(data.error||"No se pudo guardar tu contraseña.");
    form.reset();
    save(null);profile=null;
    $("temporary-password-required").hidden=true;
    $("visitor").hidden=false;$("member").hidden=true;
    tab("login");
    message("✓ Contraseña personal guardada. Ya puedes iniciar sesión con tu nueva contraseña.");
  }catch(error){message(error.message,true)}
  finally{button.disabled=false;}
});
$("register").addEventListener("submit",async e=>{
e.preventDefault();const form=e.currentTarget,button=form.querySelector("button[type=submit]");
button.disabled=true;
try{
const name=form.elements.name.value.trim(),email=form.elements.email.value.trim(),password=form.elements.password.value;
if(name.length<2)throw Error("Ingresa tu nombre completo.");
const accepted=form.elements.promotions.checked;
const response=await fetch(BASE+"/functions/v1/filler-branded-signup",{
 method:"POST",headers:headers(),body:JSON.stringify({name,email,password}),cache:"no-store"
});
const data=await response.json().catch(()=>({}));
if(!response.ok)throw Error(data.message||"No fue posible registrar tu cuenta. Intenta de nuevo.");
try{sessionStorage.setItem("filler_pending_signup_v1",JSON.stringify({email,name,accepted}));}catch{}
form.reset();tab("login");
$("login").elements.email.value=email;
message(data.message||"Revisa tu correo para activar tu cuenta Mi Fiiller. Si ya tienes una cuenta, inicia sesión.");
}catch(err){message(err.message,true);}finally{button.disabled=false;}
});
async function saveProfile(data){
const body={user_id:session.user.id,full_name:data.full_name,phone:data.phone||null,
promotions_opt_in:!!data.promotions_opt_in,promotions_consented_at:data.promotions_opt_in?new Date().toISOString():null,updated_at:new Date().toISOString()};
const existing=await request("filler_customers?select=user_id&user_id=eq."+encodeURIComponent(session.user.id));
const rows=await request("filler_customers"+(existing?.length?"?user_id=eq."+encodeURIComponent(session.user.id):""),{method:existing?.length?"PATCH":"POST",body});
profile=rows?.[0]||body;
}
$("login").addEventListener("submit",async e=>{
e.preventDefault();const f=e.currentTarget,button=f.querySelector("button[type=submit]");button.disabled=true;
try{
const data=await auth("token?grant_type=password",{email:f.elements.email.value.trim(),password:f.elements.password.value});
save(data);
let pending=null;
try{pending=JSON.parse(sessionStorage.getItem("filler_pending_signup_v1")||"null");}catch{}
const existing=await request("filler_customers?select=user_id&user_id=eq."+encodeURIComponent(data.user.id));
if(!existing?.length && pending?.email?.toLowerCase()===data.user.email?.toLowerCase()){
await saveProfile({full_name:pending.name,phone:null,promotions_opt_in:pending.accepted});
sessionStorage.removeItem("filler_pending_signup_v1");
}
await loadProfile();
}catch(err){message(err.message,true);}finally{button.disabled=false;}
});
$("preferences").addEventListener("submit",async e=>{
e.preventDefault();const f=e.currentTarget,b=f.querySelector("button[type=submit]");b.disabled=true;
try{await saveProfile({full_name:f.elements.name.value.trim(),phone:f.elements.phone.value.trim(),promotions_opt_in:f.elements.promotions.checked});showMember();message("Preferencias actualizadas.");}
catch(err){message(err.message,true);}finally{b.disabled=false;}
});
$("logout").addEventListener("click",async()=>{const access=await token();if(access)fetch(BASE+"/auth/v1/logout",{method:"POST",headers:{...headers(),Authorization:"Bearer "+access}}).catch(()=>{});save(null);profile=null;recentOrders=[];$("member").hidden=true;$("visitor").hidden=false;
window.dispatchEvent(new Event("fiiller:member-logout"));tab("login");message("Sesión cerrada.");});
// El enlace de confirmación de Supabase regresa con los tokens en el fragmento.
async function receiveEmailConfirmation(params){
  const access=params.get("access_token"), refresh=params.get("refresh_token");
  if(params.get("type")!=="signup" || !access || !refresh)return false;
  try{
    const response=await fetch(BASE+"/auth/v1/user",{headers:{apikey:KEY,Authorization:"Bearer "+access},cache:"no-store"});
    if(!response.ok)throw Error("No pudimos validar el enlace de confirmación.");
    const user=await response.json();
    save({access_token:access,refresh_token:refresh,user,expires_at:Math.floor(Date.now()/1000)+Number(params.get("expires_in")||3600)});
    history.replaceState(null,"",location.pathname);
    await loadProfile();
    // Correo adicional de bienvenida con marca Fiiller: jamás envía credenciales ni bloquea el acceso.
    fetch(BASE+"/functions/v1/filler-welcome-email",{
      method:"POST",
      headers:{"apikey":KEY,"authorization":"Bearer "+access,"content-type":"application/json"},
      body:"{}",cache:"no-store"
    }).catch(()=>{});
    message("✓ Tu correo quedó confirmado. Bienvenido a Mi Fiiller. Completa tu perfil si te faltan datos.");
  }catch(error){
    history.replaceState(null,"",location.pathname);
    tab("login");
    message("No pudimos completar la activación. Intenta iniciar sesión o solicita un nuevo enlace.",true);
  }
  return true;
}
const resend=document.createElement("button");
resend.type="button";resend.className="secondary mi-editorial-resend";resend.textContent="Reenviar correo de activación";
resend.style.marginTop="8px";
$("login").appendChild(resend);
resend.addEventListener("click",async()=>{
  const email=$("login").elements.email.value.trim();
  if(!email){message("Primero escribe el correo de tu cuenta.",true);$("login").elements.email.focus();return;}
  resend.disabled=true;
  try{
    const response=await auth("resend",{type:"signup",email,options:{email_redirect_to:AUTH_RETURN}});
    message("Si tu cuenta está pendiente de activación, recibirás un nuevo enlace. Revisa tu bandeja y spam.");
  }catch(error){message("No se pudo solicitar el enlace: "+error.message,true);}
  finally{resend.disabled=false;}
});
const recoveryParams=new URLSearchParams(location.hash.slice(1));
if(recoveryParams.get("type")==="recovery" && recoveryParams.get("access_token")){
  recoveryAccess=recoveryParams.get("access_token");
  history.replaceState(null,"",location.pathname);
  tab("new-password");
  message("Enlace de recuperación confirmado. Crea tu nueva contraseña.");
}else if(recoveryParams.get("error")){
  tab("login");message("El enlace de recuperación venció o no es válido. Solicita uno nuevo.",true);
}
if(!recoveryAccess){receiveEmailConfirmation(recoveryParams).then(handled=>{if(!handled)loadProfile().catch(err=>message("No pudimos recuperar tu perfil: "+err.message,true));});}
})();