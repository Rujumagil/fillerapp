(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const form=$("stock-adjust"), fields=$("stock-fields"), action=$("stock-action"), amount=$("stock-amount"), reason=$("stock-reason");
  const dialog=$("stock-dialog"), search=$("stock-search");
  const tabs=[...document.querySelectorAll("[data-view]")], filters=[...document.querySelectorAll("[data-filter]")];
  const viewLabels={kitchen:"Cocina",retail:"Mostrador",unknown:"Sin clasificar",ingredient:"Insumos de almacén"};
  const draftKey="fiiller_cashier_inventory_pending_v1";
  const captions={add:"Entrada",remove:"Salida",pause:"Pausa de venta",resume:"Reactivación"};
  const fmt=new Intl.NumberFormat("es-MX",{maximumFractionDigits:3});
  const when=new Intl.DateTimeFormat("es-MX",{dateStyle:"short",timeStyle:"short",timeZone:"America/Mexico_City"});
  const clean=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
  let data={products:[],ingredients:[],history:[]}, view="kitchen", filter="all", selected=null, editor="", busy=false, loading=false, ready=false;
  let draft=null;
  try{const raw=JSON.parse(sessionStorage.getItem(draftKey)||"null");if(raw?.payload?.p_request)draft=raw;}catch{}
  function saveDraft(value){
    draft=value;
    try{if(value)sessionStorage.setItem(draftKey,JSON.stringify(value));else sessionStorage.removeItem(draftKey);}catch{}
  }
  function message(text,error=false){
    const p=$("stock-status");p.textContent=text;p.classList.toggle("error",error);
    const mp=$("stock-dialog-message");mp.textContent=dialog.open?text:"";mp.classList.toggle("error",error);
  }
  function showDraft(){
    $("stock-unconfirmed").hidden=!draft;
    $("stock-retry").disabled=busy;
    $("stock-retry-detail").textContent=draft?captions[draft.payload.p_action]+" · "+draft.name+
      ". El servidor pudo recibirlo. Verificar usa la misma referencia y no duplica el movimiento.":"";
  }
  async function bounded(call){
    const c=new AbortController();const t=setTimeout(()=>c.abort(),12000);
    try{return await call(c.signal);}finally{clearTimeout(t);}
  }
  const areaOf=item=>item.product_type==="cocina"?"kitchen":item.product_type==="retail"?"retail":"unknown";
  const isProduct=()=>["kitchen","retail","unknown"].includes(view);
  const statusOf=item=>item.paused?"paused":Number(item.quantity)<=0?"zero":"available";
  const states={paused:"Venta desactivada",zero:"Agotado",available:"Disponible"};
  const quickReasons={pause:["Falta insumo","Agotado por hoy","No disponible hoy"],resume:["Reposición de producto","Insumo disponible","Producto disponible"]};
  function render(){
    const totals={kitchen:0,retail:0,unknown:0};
    for(const item of data.products)totals[areaOf(item)]++;
    for(const tab of tabs){
      const key=tab.dataset.view,count=tab.querySelector(".tab-count");
      tab.setAttribute("aria-pressed",String(view===key));
      if(count)count.textContent=ready?totals[key]:"";
      if(key==="unknown")tab.hidden=!totals.unknown&&view!=="unknown";
    }
    const products=isProduct(), movement=view==="history", query=clean(search.value.trim()).split(/\s+/).filter(Boolean);
    $("stock-filters").hidden=!products;
    $("stock-search-label").hidden=movement;
    search.disabled=movement;
    $("stock-search-label").parentElement.classList.toggle("only-refresh",movement);
    for(const control of filters)control.setAttribute("aria-pressed",String(control.dataset.filter===filter));
    $("stock-list-box").hidden=movement;
    $("stock-history-box").hidden=!movement;
    $("stock-list-label").textContent=viewLabels[view]||"";
    const all=movement?[]:products?data.products.filter(x=>areaOf(x)===view):data.ingredients;
    const items=all.filter(x=>{
      const match=clean(x.name+" "+(x.category||""));
      return query.every(word=>match.includes(word))&&(!products||filter==="all"||statusOf(x)===filter);
    });
    $("stock-count").textContent=ready?(items.length===all.length?String(all.length):items.length+" de "+all.length)+(products?(all.length===1?" producto":" productos"):(all.length===1?" insumo":" insumos")):"";
    $("stock-list").classList.toggle("product-grid",products);
    const rows=items.map(item=>{
      const state=statusOf(item),copy=el("div"),meta=el("div",undefined,"meta");
      copy.append(el("strong",item.name,"item-name"),meta);
      if(item.category)meta.append(el("span",item.category,"status"));
      if(products)meta.append(el("span",states[state],"badge "+state));
      const qty=el("div",undefined,"qty");
      if(products)qty.append(el("span","Existencia","qty-label"));
      qty.append(el("strong",fmt.format(item.quantity)),document.createTextNode(" "),el("small",item.unit));
      const actions=el("div",undefined,"row-actions"), adjust=el("button",products?"Ajustar stock":"Ajustar","secondary");
      adjust.type="button";adjust.disabled=busy||Boolean(draft);adjust.dataset.item=item.id;adjust.dataset.command="adjust";
      adjust.setAttribute("aria-label","Ajustar "+item.name);adjust.addEventListener("click",()=>edit(item,"adjust"));
      actions.append(adjust);
      if(products){
        const command=item.paused?"resume":"pause",label=item.paused?"Activar venta":"Desactivar venta";
        const toggle=el("button",label,command==="resume"?"sale-enable":"sale-disable");
        toggle.type="button";toggle.disabled=busy||Boolean(draft);toggle.dataset.item=item.id;toggle.dataset.command=command;
        toggle.setAttribute("aria-label",label+": "+item.name);toggle.addEventListener("click",()=>edit(item,command));
        actions.append(toggle);
      }
      const row=el("li",undefined,products?"product-card":"stock-row");
      if(products)row.dataset.state=state;
      row.append(copy,qty,actions);return row;
    });
    const empty=!ready?(loading?"Cargando existencias…":"Sin datos de existencias. Pulsa Actualizar para reintentar."):
      view==="unknown"&&!all.length?"No hay productos pendientes de clasificar.":"No hay resultados para este filtro.";
    $("stock-list").replaceChildren(...(rows.length?rows:[el("li",empty,"empty")]));
    const history=data.history.map(x=>{
      const row=el("li");
      const stamp=new Date(x.created_at);
      row.append(el("strong",captions[x.action]+" · "+x.name),
        el("p",fmt.format(x.before)+" → "+fmt.format(x.after)+" "+x.unit+" · "+x.reason),
        el("time",(Number.isNaN(stamp.valueOf())?"":when.format(stamp))+" · "+(x.mine?"Tu ajuste":"Otro miembro del equipo")));
      return row;
    });
    $("stock-history").replaceChildren(...(history.length?history:[el("li","Aún no hay ajustes de Caja.")]));
    showDraft();
  }
  async function refresh(show=true){
    if(loading)return;loading=true;$("stock-refresh").disabled=true;if(show)message("Actualizando existencias…");
    if(!ready)render();
    try{
      const r=await bounded(signal=>FillerCloud.cashierInventory(signal));
      if(!Array.isArray(r?.products)||!Array.isArray(r?.ingredients)||!Array.isArray(r?.history))throw Error("No se recibió el inventario.");
      data=r;ready=true;
      if(show)message("");
    }catch(e){
      message(e?.status===404?"El control de Caja aún no está habilitado. No se hizo ningún cambio.":e.message,true);
    }finally{loading=false;$("stock-refresh").disabled=false;render();}
  }
  function preview(){
    if(!selected)return;
    const adjusting=editor==="adjust";
    amount.disabled=!adjusting;$("stock-amount-label").hidden=!adjusting;
    $("stock-action-label").hidden=!adjusting;
    const value=Number(amount.value),before=Number(selected.quantity);
    const after=before+(action.value==="add"?value:-value);
    $("stock-preview").textContent=adjusting?
      ("Existencia actual: "+fmt.format(before)+" "+selected.unit+" · quedaría en "+fmt.format(after)+" "+selected.unit+"."):
      editor==="pause"?"Sale del menú de venta. No cambia la cantidad ni se cancelan pedidos.":before>0?"Vuelve al menú de venta con la misma cantidad.":"Se activa en el menú, pero seguirá agotado hasta agregar existencias.";
  }
  function edit(item,command){
    if(busy||draft)return;
    const products=isProduct();
    selected={...item,kind:products?"product":"ingredient"};editor=command;
    form.reset();$("stock-dialog-message").textContent="";
    amount.min=products?"1":"0.001";amount.step=products?"1":"0.001";
    action.options[0].textContent=products?"Sumar piezas":"Sumar";
    action.options[1].textContent=products?"Restar piezas":"Restar";
    $("stock-selected").textContent=item.name;
    $("stock-editor-label").textContent=command==="adjust"?"Ajustar existencia":command==="pause"?"Desactivar venta":"Activar venta";
    $("stock-save").textContent=command==="adjust"?"Registrar ajuste":command==="pause"?"Confirmar desactivación":"Confirmar activación";
    const options=$("stock-reason-options");
    options.hidden=!quickReasons[command];
    options.replaceChildren(...(quickReasons[command]||[]).map(text=>{
      const button=el("button",text,"secondary");
      button.type="button";
      button.addEventListener("click",()=>{reason.value=text;reason.focus();});
      return button;
    }));
    preview();dialog.showModal();(command==="adjust"?amount:reason).focus();
  }
  function close(){
    const previous=selected&&{id:selected.id,command:editor};
    if(dialog.open)dialog.close();
    $("stock-dialog-message").textContent="";
    selected=null;editor="";
    return previous;
  }
  function restoreFocus(previous){
    if(!previous)return;
    const buttons=[...$("stock-list").querySelectorAll("[data-item]")].filter(b=>b.dataset.item===previous.id&&!b.disabled);
    (buttons.find(b=>b.dataset.command===previous.command)||buttons[0]||search).focus();
  }
  async function send(){
    if(!draft||busy)return;busy=true;fields.disabled=true;$("stock-save").disabled=true;$("stock-cancel").disabled=true;
    render();message("Registrando el ajuste…");
    let completed=false, focusAfter=null;
    try{
      const result=await bounded(signal=>FillerCloud.cashierInventoryAdjust(draft.payload,signal));
      if(result?.quantity===null||result?.quantity===undefined||!Number.isFinite(Number(result.quantity)))throw Error("No llegó el resultado del ajuste.");
      const applied=draft.payload.p_action;
      const summary=applied==="pause"?"Venta desactivada. ":applied==="resume"?
        (Number(result.quantity)>0?"Venta activada. ":"Venta activada; el producto sigue agotado. "):"Ajuste registrado. ";
      message((result.repeated?"Ajuste confirmado (no se repitió). ":"")+summary+"Existencia: "+fmt.format(result.quantity)+" "+draft.unit+".");
      const item=(draft.payload.p_kind==="product"?data.products:data.ingredients).find(x=>x.id===draft.payload.p_id);
      if(item){item.quantity=result.quantity;if(typeof result.paused==="boolean")item.paused=result.paused;}
      saveDraft(null);focusAfter=close();completed=true;
    }catch(e){
      if([400,401,403,404,409,422].includes(e?.status)){
        saveDraft(null);message(e.message,true);if(e.status===401||e.status===403)focusAfter=close();
      }else{
        focusAfter=close();message("Ajuste sin confirmar. Verifica el mismo movimiento antes de intentar otro.",true);
      }
    }finally{
      busy=false;fields.disabled=false;$("stock-save").disabled=false;$("stock-cancel").disabled=false;render();
    }
    if(completed)await refresh(false);
    restoreFocus(focusAfter);
    if(draft&&!dialog.open)$("stock-retry").focus();
  }
  form.addEventListener("submit",e=>{
    e.preventDefault();if(!selected||draft||busy||!form.reportValidity())return;
    const adjusting=editor==="adjust",value=adjusting?Number(amount.value):null;
    if(reason.value.trim().length<3){message("Escribe un motivo de al menos tres caracteres.",true);reason.focus();return;}
    if(adjusting&&(!Number.isFinite(value)||value<=0||(selected.kind==="product"&&!Number.isInteger(value)))){message("Revisa la cantidad.",true);return;}
    if(adjusting&&action.value==="remove"&&value>Number(selected.quantity)){message("No puedes restar más de la existencia consultada.",true);amount.focus();return;}
    if(!window.crypto?.randomUUID){message("Abre esta pantalla en una conexión segura para registrar el ajuste.",true);return;}
    saveDraft({name:selected.name,unit:selected.unit,payload:{p_request:crypto.randomUUID(),p_kind:selected.kind,p_id:selected.id,p_action:adjusting?action.value:editor,p_amount:value,p_reason:reason.value.trim()}});
    void send();
  });
  $("stock-retry").addEventListener("click",()=>void send());
  $("stock-cancel").addEventListener("click",()=>restoreFocus(close()));
  dialog.addEventListener("cancel",e=>{e.preventDefault();if(!busy)restoreFocus(close());});
  search.addEventListener("input",render);
  $("stock-refresh").addEventListener("click",()=>void refresh());
  for(const tab of tabs)tab.addEventListener("click",()=>{
    if(view===tab.dataset.view)return;
    view=tab.dataset.view;filter="all";search.value="";render();
  });
  for(const control of filters)control.addEventListener("click",()=>{filter=control.dataset.filter;render();});
  for(const input of [action,amount])input.addEventListener("input",preview);
  async function start(){
    let role;
    try{role=await FillerCloud.staffRole();}
    catch{$("stock-access-message").textContent="No se pudo verificar tu acceso. Entra desde Caja y vuelve a intentar.";return;}
    $("stock-access-message").textContent="Inicia sesión en Caja con tu cuenta autorizada.";
    if(!["cajera","admin"].includes(role))return;
    $("stock-access").hidden=true;$("stock-panel").hidden=false;
    render();await refresh();
  }
  void start();
})();
