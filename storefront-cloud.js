/* Activa recepción real únicamente cuando el catálogo ya está sincronizado. */
(() => {
  "use strict";
  const banner=document.createElement("div");
  banner.id="filler-online-status";
  banner.style.cssText="padding:12px 15px;margin:-9px 0 18px;border-radius:14px;border:1px solid #bfdcc9;background:#e8f4ea;color:#07583d;font-weight:750";
  // La conexión con cocina solo se muestra dentro del checkout, nunca sobre el catálogo.
  const loader=document.getElementById("fiiller-cloud-connection");
  const catalogLoader=document.getElementById("fiiller-catalog-skeleton");
  const catalogError=document.getElementById("fiiller-catalog-error");
  const retryCatalog=document.getElementById("fiiller-catalog-retry");
  loader?.after(banner);
  banner.setAttribute("role","status");
  banner.setAttribute("aria-live","polite");
  banner.hidden=true;
  const confirm=document.getElementById("send-order");
  const button=confirm.cloneNode(true);
  button.disabled=true;
  confirm.replaceWith(button);
  const attemptKey="fiiller_checkout_attempt_v1";
  const cartTabKey="fiiller_checkout_cart_tab_v1";
  const newId=()=>globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random();
  let cartTab=newId();
  try{cartTab=sessionStorage.getItem(cartTabKey)||cartTab;sessionStorage.setItem(cartTabKey,cartTab);}catch{}
  let enabled=false, working=false, memoryAttempt=null, syncTimer;
  let attemptStorage=null;
  try{attemptStorage=localStorage;attemptStorage.getItem(attemptKey);}catch{try{attemptStorage=sessionStorage;attemptStorage.getItem(attemptKey);}catch{attemptStorage=null;}}
  const readAttempt=()=>{
    if(memoryAttempt)return memoryAttempt;
    try{
      const a=JSON.parse(attemptStorage?.getItem(attemptKey)||"null");
      return !a?.resolved&&typeof a?.id==="string"&&typeof a?.pickup==="string"&&Number.isFinite(a.sentAt)?a:null;
    }catch{return null;}
  };
  function writeAttempt(a){
    try{
      if(!attemptStorage)throw Error("storage");
      if(a)attemptStorage.setItem(attemptKey,JSON.stringify(a));
      else attemptStorage.removeItem(attemptKey);
      memoryAttempt=null;
    }catch{memoryAttempt=a?.resolved?null:a;}
  }
  const pendingPanel=document.createElement("section");
  pendingPanel.id="fiiller-pending-checkout";
  pendingPanel.hidden=true;
  pendingPanel.tabIndex=-1;
  pendingPanel.setAttribute("aria-labelledby","fiiller-pending-checkout-title");
  pendingPanel.innerHTML='<h3 id="fiiller-pending-checkout-title">Pedido sin confirmar</h3>'+
    '<p data-fiiller-attempt-text role="status" aria-live="polite"></p><a href="./atencion.html">Abrir Mensajes Fiiller (con cuenta)</a>'+
    '<div class="fiiller-pending-actions"><button type="button" data-fiiller-found>Ya encontré mi pedido</button>'+
    '<button type="button" data-fiiller-not-found>Fiiller confirmó que no lo recibió</button></div>';
  document.getElementById("client-status").after(pendingPanel);
  const pendingHome=document.createElement("button");
  pendingHome.type="button";
  pendingHome.id="fiiller-pending-home";
  pendingHome.hidden=true;
  pendingHome.textContent="Revisar pedido sin confirmar";
  document.getElementById("comprar-rapido").before(pendingHome);
  pendingHome.addEventListener("click",()=>{window.openFillerCart?.();pendingPanel.focus();});
  const pickupLabel=value=>value.replace(" "," a las ")+" h";
  function canResolve(a){
    return a&&!working&&(a.uncertain||Date.now()>=a.sentAt+24000);
  }
  const validCustomer=name=>name.length>=2&&name.length<=90;
  const validPhone=phone=>phone.replace(/\D/g,"").length>=8&&phone.length<=25;
  function checkoutStep(){
    if(!cartItems().length)return {label:"Agrega productos",empty:true};
    const time=document.getElementById("pickup-time");
    if(time.disabled||!time.value)return {label:"Elegir horario",field:time.disabled?"pickup-date":"pickup-time"};
    if(!validCustomer(document.getElementById("customer-name").value.trim()))return {label:"Completar mis datos",field:"customer-name"};
    if(!validPhone(document.getElementById("customer-phone").value.trim()))return {label:"Completar mis datos",field:"customer-phone"};
    const total=document.getElementById("filler-sticky-total")?.textContent.trim();
    return {label:total?"Confirmar pedido · "+total:"Confirmar pedido"};
  }
  const pickupSummary=document.getElementById("filler-sticky-pickup");
  function syncAction(){
    if(pickupSummary){
      const day=document.getElementById("pickup-date").value;
      const time=document.getElementById("pickup-time");
      // Formato de las opciones válidas del selector: AAAA-MM-DD HH:mm.
      const hour=!time.disabled&&time.value.match(/^\d{4}-\d{2}-\d{2} (\d{2}:\d{2})$/)?.[1];
      const summary=hour&&cartItems().length?"Recoges "+(day==="tomorrow"?"mañana":"hoy")+" a las "+hour:"";
      if(pickupSummary.textContent!==summary)pickupSummary.textContent=summary;
    }
    const attempt=readAttempt(),ready=enabled&&!working&&!attempt;
    const step=ready?checkoutStep():null;
    const text=working?"Enviando a cocina…":attempt?"Pedido sin confirmar":step?step.label:"Pedidos en línea aún no disponibles";
    button.disabled=!ready||Boolean(step?.empty);
    if(button.textContent!==text)button.textContent=text;
  }
  function syncCheckout(){
    const a=readAttempt(), waiting=Boolean(a&&!working);
    const resolve=canResolve(a);
    clearTimeout(syncTimer);
    if(waiting&&!resolve)syncTimer=setTimeout(syncCheckout,Math.max(1,a.sentAt+24000-Date.now()));
    syncAction();
    pendingPanel.hidden=!waiting;
    pendingHome.hidden=!waiting;
    pendingPanel.querySelector("[data-fiiller-attempt-text]").textContent=waiting?
      (resolve?"No recibimos el folio del pedido para recoger el "+pickupLabel(a.pickup)+". Puede que cocina ya tenga tu pedido. Verifica con Fiiller antes de intentar enviarlo de nuevo. Si pediste como invitado, consulta directamente al equipo.":
      "Hay un envío en curso para el pedido que quieres recoger el "+pickupLabel(a.pickup)+". Espera la confirmación antes de hacer otro pedido."):"";
    pendingPanel.querySelector(".fiiller-pending-actions").hidden=!resolve;
    const locked=working||Boolean(a);
    const selectors=["#checkout-pickup","#checkout-contact","#checkout-notes","#checkout-suggestions"];
    document.querySelectorAll("#cart-lines [data-qty]").forEach(el=>el.disabled=locked);
    for(const target of selectors){
      const el=typeof target==="string"?document.querySelector(target):target;
      if(el)el.inert=locked;
    }
  }
  window.FiillerOrderEditingLocked=()=>working||Boolean(readAttempt());
  function resolveAttempt(found){
    const a=readAttempt();
    if(!canResolve(a))return;
    const now=readAttempt();
    if(now?.id!==a.id)return;
    // La confirmación manual no crea folio ni vuelve a enviar. Evita volver a comprar esa cesta.
    if(found){
      writeAttempt({id:a.id,tab:a.tab,resolved:true});
      if(a.tab===cartTab)clearReviewedCart();
    }else writeAttempt(null);
    syncCheckout();
    if(!found&&!button.disabled)button.focus();
    else document.querySelector(".filler-cart-back")?.focus();
    toast(found?"Pedido revisado. No enviamos otro.":"Puedes revisar tu carrito y volver a confirmar.");
  }
  pendingPanel.querySelector("[data-fiiller-found]").addEventListener("click",()=>resolveAttempt(true));
  pendingPanel.querySelector("[data-fiiller-not-found]").addEventListener("click",()=>resolveAttempt(false));
  function clearReviewedCart(){
    state.cart={};state.extraSelections={};render();
  }
  window.addEventListener("storage",e=>{
    if(e.key!==attemptKey)return;
    try{
      const a=JSON.parse(e.newValue||"null");
      if(a?.resolved&&a.tab===cartTab)clearReviewedCart();
    }catch{}
    syncCheckout();
  });
  window.addEventListener("pageshow",syncCheckout);
  const status=(message,error=false)=>{
    banner.textContent=message;
    banner.hidden=!error;
    banner.style.background=error?"#fff0eb":"#e8f4ea";
    banner.style.color=error?"#953b2c":"#07583d";
    if(error&&loader)loader.hidden=true;
  };
  function block(message){
    enabled=false;window.FillerOnlineActive=false;syncCheckout();
    document.body.classList.remove("fiiller-catalog-pending");
    document.body.classList.add("fiiller-catalog-error");
    if(catalogLoader)catalogLoader.hidden=true;
    if(catalogError)catalogError.hidden=false;
    status(message,true);
  }

  const DRAFT_KEY="filler_pending_cart_v1";
  let draftProcessed=false;
  function consumePendingDraft(){
    if(draftProcessed)return null;
    let raw;
    try{raw=sessionStorage.getItem(DRAFT_KEY);}catch{}
    if(!raw){draftProcessed=true;return null;}
    draftProcessed=true;
    try{sessionStorage.removeItem(DRAFT_KEY);}catch{}
    let draft;
    try{draft=JSON.parse(raw);}catch{return null;}
    if(!draft||!Array.isArray(draft.lines)||!Number.isFinite(Number(draft.createdAt))||
      Date.now()-Number(draft.createdAt)>20*60*1000||Number(draft.createdAt)>Date.now()+60000)return null;
    let added=0,adjusted=0,extrasRemoved=0,unavailable=0;
    for(const line of draft.lines.slice(0,80)){
      const id=String(line?.id||"");
      const item=state.menu.find(product=>product.id===id);
      if(!item||!fiillerMenuPermitido(item)||!Number.isFinite(Number(item.stock))||Number(item.stock)<=0){unavailable++;continue;}
      const count=Number(line.qty);
      if(!Number.isSafeInteger(count)||count<1||count>100){adjusted++;continue;}
      const allowed=window.FillerAllowedExtrasForProduct?.(id)||[];
      const byId=new Map(allowed.map(extra=>[String(extra.id),extra]));
      const wanted=Array.isArray(line.extras)?[...new Set(line.extras.map(String))].slice(0,15):[];
      const picked=wanted.map(extraId=>byId.get(extraId)).filter(Boolean).sort((a,b)=>a.id.localeCompare(b.id));
      extrasRemoved+=wanted.length-picked.length;
      const coffee=/^fiiller-cafe-(8|12|16)$/.test(id);
      const extras=coffee?picked.slice(0,1):picked;
      if(coffee&&picked.length>1)extrasRemoved+=picked.length-1;
      const key=extras.length?id+"::"+extras.map(extra=>extra.id).join(","):id;
      const reserved=Object.entries(state.cart).filter(([cartKey])=>cartKey.split("::")[0]===id)
        .reduce((sum,[,qty])=>sum+Number(qty||0),0);
      const available=Math.max(0,Math.floor(Number(item.stock))-reserved);
      const qty=Math.min(count,available);
      if(qty<count)adjusted++;
      if(qty<1){unavailable++;continue;}
      state.cart[key]=Number(state.cart[key]||0)+qty;
      state.extraSelections[key]=extras.map(extra=>({id:extra.id,name:extra.name,price:Number(extra.price)}));
      added+=qty;
    }
    if(!added)return {added:0,message:"No se pudieron agregar productos: todos están agotados o fuera del menú. Elige otros del catálogo."};
    const limitations=(unavailable||adjusted||extrasRemoved)?" Algunos productos, cantidades o extras ya no están disponibles y se ajustaron al menú vigente.":"";
    return {added,message:"Se preparó tu pedido con "+added+" producto"+(added===1?"":"s")+
      ". Verifica los precios, extras y horario de recolección antes de confirmar."+limitations};
  }
  function showDraftNotice(info){
    if(!info)return;
    const cart=document.getElementById("filler-cart");
    if(!cart)return;
    let note=document.getElementById("filler-draft-notice");
    if(!note){
      note=document.createElement("div");note.id="filler-draft-notice";note.setAttribute("role","status");
      note.style.cssText="padding:13px 14px;background:#fff4e7;color:#7a431c;border:1px solid #f1d2ab;border-radius:13px;font-size:13px;font-weight:750;line-height:1.55";
      const lines=document.getElementById("cart-lines");
      lines?.parentNode?.insertBefore(note,lines);
    }
    note.textContent=info.message;
    if(info.added){toast("Tu pedido está preparado. Abre «Ver pedido» cuando quieras confirmarlo.");}
    else toast("Revisa los productos disponibles del menú.");
  }
  let catalogInFlight=null,catalogRevision=null;
  // El orden de la respuesta no convierte una lectura en un cambio de inventario.
  const orderedRows=rows=>[...rows].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  function refresh(){
    if(catalogInFlight)return catalogInFlight;
    catalogInFlight=refreshFromCloud().finally(()=>{catalogInFlight=null;});
    return catalogInFlight;
  }
  async function refreshFromCloud(){
    try {
      const [products,extras]=await Promise.all([FillerCloud.catalog(),FillerCloud.extras()]);
      if(!products.length) {block("El menú de la nube aún no está configurado. Estamos preparando los pedidos entre dispositivos.");return;}
      const established=window.FillerOnlineActive===true;
      const wasEnabled=enabled;
      const revision=JSON.stringify([orderedRows(products),orderedRows(extras)]);
      const changed=!established||revision!==catalogRevision;
      if(changed){
        window.FillerCloudExtras=extras;
        if(state.category!=="Todos"&&state.category!=="Los más vendidos"&&!products.some(p=>p.cat===state.category))state.category="Todos";
        // El menú público usa la ficha compartida, no fotografías antiguas de este navegador.
        state.menu=products;
      }
      let cartChanged=false;
      if(!window.FiillerOrderEditingLocked())for(const key of Object.keys(state.cart)){
        const id=key.split("::")[0],before=state.cart[key];
        const product=state.menu.find(x=>x.id===id);
        if(!product){delete state.cart[key];cartChanged=true;continue;}
        const wanted=Object.entries(state.cart).filter(([k])=>k.split("::")[0]===id).reduce((n,[,qty])=>n+Number(qty),0);
        if(wanted>product.stock)state.cart[key]=Math.max(0,Number(before)-(wanted-product.stock));
        if(!state.cart[key])delete state.cart[key];
        if(state.cart[key]!==before)cartChanged=true;
      }
      const draftInfo=window.FiillerOrderEditingLocked()?null:consumePendingDraft();
      window.FillerOnlineActive=true;
      enabled=true;
      if(!wasEnabled){
        status("✓ Menú actualizado · Elige tus favoritos y recógelos en Fiiller Café");
        if(loader)loader.hidden=true;
        if(catalogLoader)catalogLoader.hidden=true;
        if(catalogError)catalogError.hidden=true;
        document.body.classList.remove("fiiller-catalog-pending","fiiller-catalog-error");
      }
      if(changed||cartChanged||draftInfo?.added){
        render({backgroundRefresh:established});
        catalogRevision=revision;
        window.dispatchEvent(new CustomEvent("fiiller:catalog-ready"));
        syncCheckout();
      }else if(!wasEnabled)syncCheckout();
      if(draftInfo)showDraftNotice(draftInfo);
    }catch(error){
      if(window.FillerOnlineActive&&catalogRevision!==null){
        // La última carta validada sigue visible, pero no se confirman pedidos sin conexión.
        if(enabled){
          enabled=false;syncCheckout();
          status("No pudimos verificar las existencias. Puedes seguir viendo el menú. Reintentaremos la conexión antes de confirmar tu pedido.",true);
        }
      }else block("No se puede comprobar la recepción de pedidos. "+error.message);
    }
  }
  async function loadCustomerAccount(){
    const panel=document.getElementById("customer-account");
    const fields=document.getElementById("customer-fields");
    const name=document.getElementById("customer-name");
    const phone=document.getElementById("customer-phone");
    if(!panel||!fields||!name||!phone)return;
    const guest=()=>{
      // Datos solo del dispositivo del cliente; nunca se transfieren por estar guardados.
      let restored=false;
      try{
        const cached=JSON.parse(localStorage.getItem("fiiller_guest_checkout_v1")||"null");
        if(cached&&Date.now()-Number(cached.savedAt)<90*24*3600*1000&&Date.now()>=Number(cached.savedAt)){
          if(!name.value&&typeof cached.name==="string"){name.value=cached.name;restored=Boolean(name.value);}
          if(!phone.value&&typeof cached.phone==="string"){phone.value=cached.phone;restored=restored||Boolean(phone.value);}
        }
      }catch{}
      panel.textContent="Pide como invitado o ";
      const link=document.createElement("a");
      link.href="./mi-filler.html?modo=ingresar";link.textContent="entra a Mi Fiiller";
      panel.append(link,".");
      if(restored){
        const forget=document.createElement("button");
        forget.type="button";forget.className="secondary fiiller-checkout-inline-action";
        forget.textContent="Olvidar datos de este dispositivo";
        forget.addEventListener("click",()=>{
          try{localStorage.removeItem("fiiller_guest_checkout_v1");}catch{}
          name.value="";phone.value="";forget.remove();name.focus();syncAction();
        });
        panel.append(forget);
      }
      fields.hidden=false;
      syncAction();
    };
    let session;
    try{session=JSON.parse(localStorage.getItem("filler_customer_session_v1")||
      sessionStorage.getItem("filler_customer_session_v1")||"null");}catch{}
    if(!session?.access_token||!session?.user?.id){guest();return;}
    try{
      // Restaurar y renovar sesión guardada antes de comprobarla con Supabase Auth.
      if(session.expires_at&&session.expires_at<=Math.floor(Date.now()/1000)+90){
        if(!session.refresh_token){guest();return;}
        const refresh=await fetch("https://qwxydjotwhniahaovrff.supabase.co/auth/v1/token?grant_type=refresh_token",{
          method:"POST",headers:{apikey:"sb_publishable_17NekbDHp_ssL_Pf-CnqPg_v0acxqn3","Content-Type":"application/json"},
          body:JSON.stringify({refresh_token:session.refresh_token}),cache:"no-store"
        });
        if(!refresh.ok){guest();return;}
        const updated=await refresh.json();
        session={...session,...updated,user:updated.user||session.user};
        const serialized=JSON.stringify(session);
        localStorage.setItem("filler_customer_session_v1",serialized);
        sessionStorage.setItem("filler_customer_session_v1",serialized);
      }
      // Los datos de cuenta se muestran solo después de verificar el token con Auth.
      const headers={apikey:"sb_publishable_17NekbDHp_ssL_Pf-CnqPg_v0acxqn3",Authorization:"Bearer "+session.access_token};
      const who=await fetch("https://qwxydjotwhniahaovrff.supabase.co/auth/v1/user",{headers,cache:"no-store"});
      if(!who.ok){guest();return;}
      const user=await who.json();
      if(user.id!==session.user.id){guest();return;}
      const res=await fetch("https://qwxydjotwhniahaovrff.supabase.co/rest/v1/filler_customers?select=full_name,phone&user_id=eq."+encodeURIComponent(user.id),{headers,cache:"no-store"});
      if(!res.ok){guest();return;}
      const rows=await res.json();
      const customer=rows?.[0]||null;
      const displayName=String(customer?.full_name||user.user_metadata?.filler_display_name||"").trim();
      const displayPhone=String(customer?.phone||"").trim();
      if(displayName)name.value=displayName;
      if(displayPhone)phone.value=displayPhone;
      panel.textContent=displayName?"Sesión iniciada como "+displayName.split(" ")[0]+".":"Sesión iniciada.";
      const edit=document.createElement("button");
      edit.type="button";edit.className="secondary fiiller-checkout-inline-action";edit.textContent="Editar mis datos";
      edit.addEventListener("click",()=>{fields.hidden=false;name.focus();});
      panel.append(" ",edit);
      fields.hidden=Boolean(displayName&&displayPhone);
      syncAction();
    }catch(error){guest();}
  }
  const errorPanel=document.getElementById("filler-checkout-error");
  function clearCheckoutError(){
    if(errorPanel){errorPanel.textContent="";errorPanel.hidden=true;}
    document.querySelectorAll("#filler-cart [aria-invalid='true']").forEach(el=>el.removeAttribute("aria-invalid"));
  }
  function showCheckoutError(message,inputId){
    if(errorPanel){errorPanel.textContent=message;errorPanel.hidden=false;}
    const input=inputId?document.getElementById(inputId):null;
    if(input){
      const fields=document.getElementById("customer-fields");
      if(fields?.hidden)fields.hidden=false;
      input.setAttribute("aria-invalid","true");
      input.scrollIntoView({behavior:"smooth",block:"center"});
      input.focus({preventScroll:true});
    }else if(errorPanel){errorPanel.scrollIntoView({behavior:"smooth",block:"center"});}
    toast(message);
  }
  ["customer-name","customer-phone","pickup-time","pickup-date","notes"].forEach(id=>{
    const field=document.getElementById(id);
    const update=()=>{clearCheckoutError();syncAction();};
    field?.addEventListener("input",update);
    field?.addEventListener("change",update);
  });
  window.addEventListener("fiiller:pickup-options-updated",syncAction);
  window.addEventListener("fiiller:cart-updated",syncAction);
  async function checkout(){
    if(!enabled||working||readAttempt()){syncCheckout();return;}
    clearCheckoutError();
    const customer=document.getElementById("customer-name").value.trim();
    const phone=document.getElementById("customer-phone").value.trim();
    const items=cartItems();
    if(!items.length)return showCheckoutError("Agrega al menos un producto para continuar.");
    if(!validCustomer(customer))return showCheckoutError("Escribe tu nombre completo (máximo 90 caracteres).","customer-name");
    if(!validPhone(phone))return showCheckoutError("Escribe un teléfono válido.","customer-phone");
    renderPickupTimes();
    const pickupSelect=document.getElementById("pickup-time");
    if(pickupSelect.disabled || !pickupSelect.value)return showCheckoutError("Selecciona mañana para programar tu pedido, o elige un horario disponible.","pickup-time");
    const notes=document.getElementById("notes").value.trim();
    if(notes.length>500)return showCheckoutError("Las notas deben tener máximo 500 caracteres.","notes");
    const pickup=pickupSelect.value;
    const submittedTomorrow=document.getElementById("pickup-date")?.value==="tomorrow";
    const attempt={id:newId(),tab:cartTab,pickup,sentAt:Date.now(),uncertain:false};
    let data;
    working=true;
    writeAttempt(attempt);
    syncCheckout();
    try{
      data=await FillerCloud.placeOrder({
        p_customer:customer,p_phone:phone,p_pickup:pickup,
        p_notes:notes,
        p_lines:items.map(i=>({id:i.id,qty:i.qty,extras:(i.extras||[]).map(x=>x.id)}))
      });
    }catch(error){
      if(readAttempt()?.id===attempt.id){
        writeAttempt(error?.orderOutcome==="rejected"?null:{...attempt,uncertain:true});
      }
      working=false;
      syncCheckout();
      if(error?.orderOutcome==="rejected"){
        showCheckoutError("El pedido fue rechazado: "+(error?.message||"Revisa tu carrito e inténtalo de nuevo."));
      }else{
        pendingPanel.scrollIntoView({block:"nearest"});
        pendingPanel.focus({preventScroll:true});
        toast("Pedido sin confirmar. Revisa con Fiiller antes de reenviar.");
      }
      return;
    }
    if(readAttempt()?.id===attempt.id)writeAttempt(null);
    try{
      // Guardar los datos de invitado SOLAMENTE después de que Supabase confirme el pedido.
      try{
        const customerSession=JSON.parse(localStorage.getItem("filler_customer_session_v1")||sessionStorage.getItem("filler_customer_session_v1")||"null");
        if(!customerSession?.access_token)localStorage.setItem("fiiller_guest_checkout_v1",JSON.stringify({
          name:customer,phone,savedAt:Date.now()
        }));
      }catch{}
      state.cart={};state.extraSelections={};
      render();
      const notice=document.getElementById("client-status");
      const totalConfirmed=data.total!==null&&data.total!==""&&Number.isFinite(Number(data.total));
      const orderTotal=totalConfirmed?" · Total confirmado $"+Number(data.total).toLocaleString("es-MX"):"";
      notice.textContent="✓ Pedido "+data.code+" registrado para recoger el "+pickupLabel(pickup)+orderTotal+". ";
      if(data.tracking_token && /^[0-9a-f-]{36}$/i.test(data.tracking_token)){
        try{localStorage.setItem("filler_last_tracking_v1",JSON.stringify({token:data.tracking_token,code:data.code}));}catch{}
        const link=document.createElement("a");
        link.href="./pedido.html#token="+encodeURIComponent(data.tracking_token);
        link.textContent="🔔 Seguir mi pedido y saber cuándo está listo";
        link.style.cssText="display:block;margin-top:11px;padding:13px;border-radius:12px;background:#006241;color:white;font-size:15px;font-weight:850;text-decoration:none;text-align:center";
        notice.appendChild(link);
      }else{
        notice.appendChild(document.createTextNode("Solicita a cocina información sobre su preparación."));
      }
      notice.dataset.confirmed="true";
      notice.classList.add("show");
      const cartPanel=document.getElementById("filler-cart");
      if(document.body.classList.contains("fiiller-drawer-open"))cartPanel.scrollTo({top:0,behavior:"smooth"});
      else notice.scrollIntoView({behavior:"smooth",block:"center"});
      notice.focus({preventScroll:true});
      refreshAlerts();
      toast(submittedTomorrow?"¡Pedido programado para mañana!":"¡Pedido enviado a cocina!");
      // Pedido confirmado: una recarga fallida del catálogo no cambia su recepción.
      refresh().catch(error=>console.warn("No se pudo actualizar la vista después del pedido:",error));
    }finally{working=false;syncCheckout();}
  }
  button.addEventListener("click",()=>{
    if(!enabled||working||readAttempt()){syncCheckout();return;}
    renderPickupTimes();
    const step=checkoutStep();
    if(step.empty){syncAction();return;}
    if(step.field){
      const field=document.getElementById(step.field);
      const fields=document.getElementById("customer-fields");
      if(fields?.contains(field))fields.hidden=false;
      field?.scrollIntoView({behavior:"instant",block:"center"});
      field?.focus({preventScroll:true});
      syncAction();
      return;
    }
    // La exclusión entre pestañas está disponible en navegadores con Web Locks.
    if(navigator.locks?.request){
      let didStartHere=false;
      navigator.locks.request("fiiller-checkout-submit",{ifAvailable:true},lock=>{
        if(!lock){syncCheckout();return;}
        didStartHere=true;
        return checkout();
      }).catch(()=>{if(!didStartHere)void checkout();});
    }else void checkout();
  });
  enabled=false;window.FillerOnlineActive=false;syncCheckout();banner.hidden=true;
  if(loader)loader.hidden=false;
  window.FillerCloudModeReady=true;
  // Centro de avisos: solo muestra el estado obtenido del enlace privado del pedido.
  const bell=document.getElementById("filler-bell");
  const alertPanel=document.getElementById("filler-alert-panel");
  const alertContent=document.getElementById("filler-alert-content");
  const alertDot=document.getElementById("filler-bell-dot");
  const trackingTokenPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  function lastTracking(){
    try{
      const item=JSON.parse(localStorage.getItem("filler_last_tracking_v1")||"null");
      return trackingTokenPattern.test(item?.token||"")?item:null;
    }catch{return null;}
  }
  // La campanita incluye novedades públicas sin revelar datos de otros clientes.
  let promoCache=[],promoCacheTime=0;
  async function fetchPromoAlerts(){
    if(Date.now()-promoCacheTime<60000)return promoCache;
    const base="https://qwxydjotwhniahaovrff.supabase.co";
    const endpoint=base+"/rest/v1/filler_storefront_features?select=id,title,description,image_url,product_id,created_at&kind=eq.promotion&is_published=eq.true&order=created_at.desc&limit=3";
    try{
      const response=await fetch(endpoint,{headers:{apikey:"sb_publishable_17NekbDHp_ssL_Pf-CnqPg_v0acxqn3",Accept:"application/json"},cache:"no-store"});
      if(!response.ok)throw Error("No hay novedades disponibles.");
      const rows=await response.json();
      promoCache=Array.isArray(rows)?rows:[];
      promoCacheTime=Date.now();
    }catch{
      // No ocultar los avisos de pedidos cuando falla una consulta promocional.
    }
    return promoCache;
  }
  const safeGet=key=>{try{return localStorage.getItem(key)}catch{return null}};
  const safeSet=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
  async function refreshAlerts(){
    const item=lastTracking();
    alertContent.replaceChildren();
    const waiting=document.createElement("div");
    waiting.className="fiiller-order-skeleton";
    waiting.setAttribute("aria-label","Actualizando avisos");
    waiting.innerHTML='<div class="fiiller-skeleton-line"></div><div class="fiiller-skeleton-line short"></div>';
    alertContent.append(waiting);
    let orderUnread=false,promoUnread=false,hasOrder=false;
    if(item){
      try{
        const order=await FillerCloud.orderStatus(item.token);
        hasOrder=true;
        const section=document.createElement("div");
        section.style.cssText="padding:12px 0;border-bottom:1px solid #e8e2d9";
        const headline=document.createElement("strong");
        headline.textContent=(order.status==="Listo"?"🎉 ¡Tu pedido está listo!":order.status==="Preparando"?"🍳 Estamos preparando tu pedido":order.status==="Entregado"?"✓ Pedido entregado":order.status==="Cancelado"?"Pedido cancelado":"☕ Recibimos tu pedido");
        const detail=document.createElement("p");
        detail.textContent="Pedido "+String(order.code||item.code||"")+" · "+(order.status==="Listo"?"Ya puedes pasar a recogerlo.":"Estado actual: "+String(order.status||"En proceso"));
        const link=document.createElement("a");
        link.href="./pedido.html#token="+encodeURIComponent(item.token);
        link.textContent="Ver seguimiento del pedido";
        const notes=Array.isArray(order.messages)?order.messages:[];
        const latest=notes.length?notes[notes.length-1]:null;
        section.append(headline,detail);
        if(latest?.message){
          const note=document.createElement("p");
          note.style.cssText="white-space:pre-wrap;background:#eaf5ec;color:#174b34;padding:11px;border-radius:11px;font-weight:750;overflow-wrap:anywhere";
          note.textContent="✉ Cocina: "+String(latest.message);
          section.appendChild(note);
        }
        section.appendChild(link);alertContent.appendChild(section);
        const seenKey="filler_seen_status_"+item.token;
        const revision=String(order.status||"")+":"+String(order.status_updated_at||"")+":"+String(latest?.id||"");
        if(!alertPanel.hidden)safeSet(seenKey,revision);
        orderUnread=safeGet(seenKey)!==revision;
      }catch{
        const message=document.createElement("p");
        message.textContent="No pudimos actualizar el estado de tu pedido. Intenta nuevamente.";
        const link=document.createElement("a");
        link.href="./pedido.html#token="+encodeURIComponent(item.token);
        link.textContent="Abrir seguimiento";
        alertContent.append(message,link);
        hasOrder=true;
      }
    }
    const promos=await fetchPromoAlerts();
    let visiblePromoCount=0;
    for(const promo of promos){
      if(typeof promo.id!=="string"||typeof promo.title!=="string")continue;
      const item=state.menu.find(product=>product.id===promo.product_id);
      // La campanita sigue la misma disponibilidad que el menú, sin campañas caducadas.
      if(!window.FillerOnlineActive||!item||Number(item.stock)<=0||!fiillerMenuPermitido(item))continue;
      visiblePromoCount++;
      const card=document.createElement("article");
      card.style.cssText="display:grid;gap:6px;padding:14px 0;border-bottom:1px solid #e8e2d9";
      const tag=document.createElement("small");
      tag.textContent="🔔 Fiiller Promos";tag.style.cssText="color:#a84617;font-weight:900;letter-spacing:.03em";
      const title=document.createElement("strong");title.textContent=promo.title;
      card.append(tag,title);
      if(typeof promo.image_url==="string" && /^https:\/\/qwxydjotwhniahaovrff\.supabase\.co\/storage\/v1\/object\/public\/filler-product-images\//.test(promo.image_url)){
        const photo=document.createElement("img");
        photo.src=promo.image_url;photo.alt="Fotografía del producto";
        photo.loading="lazy";photo.style.cssText="width:100%;max-height:165px;object-fit:cover;border-radius:12px";
        card.appendChild(photo);
      }
      const copy=document.createElement("p");
      copy.textContent=String(promo.description||"").slice(0,180);
      copy.style.margin="0";card.appendChild(copy);
      const link=document.createElement("a");
      link.href=promo.product_id==="chilaquiles-rojos-sencillos"?"./promo-chilaquiles-rojos.html":"./index.html#promociones";
      link.textContent="Ver anuncio y pedir →";
      card.appendChild(link);
      alertContent.appendChild(card);
      const key="filler_seen_promo_"+promo.id;
      if(!alertPanel.hidden)safeSet(key,"1");
      if(safeGet(key)!=="1")promoUnread=true;
    }
    waiting.remove();
    if(!hasOrder&&!visiblePromoCount){
      const message=document.createElement("p");
      message.textContent="Todavía no tienes avisos. Las novedades y tus pedidos aparecerán aquí.";
      alertContent.appendChild(message);
    }
    alertDot.hidden=!alertPanel.hidden?!(orderUnread||promoUnread):true;
  }
  function closeAlerts(){alertPanel.hidden=true;bell.setAttribute("aria-expanded","false");}
  bell.addEventListener("click",()=>{
    const opening=alertPanel.hidden;
    alertPanel.hidden=!opening;
    bell.setAttribute("aria-expanded",String(opening));
    if(opening)refreshAlerts();
  });
  document.getElementById("filler-alert-close").addEventListener("click",closeAlerts);
  document.addEventListener("keydown",event=>{if(event.key==="Escape")closeAlerts();});
  document.addEventListener("click",event=>{
    if(!alertPanel.hidden&&!alertPanel.contains(event.target)&&!bell.contains(event.target))closeAlerts();
  });
  refreshAlerts();
  setInterval(()=>{if(!document.hidden)refreshAlerts();},30000);
  const prev=document.getElementById("client-status");
  if(prev?.textContent?.includes("guardado en este navegador")){prev.textContent="Los pedidos locales anteriores no fueron enviados a cocina. La recepción compartida está en configuración.";}
  loadCustomerAccount();
  window.addEventListener("pageshow",loadCustomerAccount);
  refresh();
  retryCatalog?.addEventListener("click",async()=>{
    if(working)return;
    retryCatalog.disabled=true;
    try{await refresh();}finally{retryCatalog.disabled=false;}
  });
  window.addEventListener("online",()=>{if(!working)refresh();});
  setInterval(()=>{if(!working&&!document.hidden)refresh();},15000);
})();
