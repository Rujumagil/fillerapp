(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const form=$("stock-adjust"), fields=$("stock-fields"), action=$("stock-action"), amount=$("stock-amount"), reason=$("stock-reason");
  const draftKey="fiiller_cashier_inventory_pending_v1";
  const captions={add:"Entrada",remove:"Salida",pause:"Pausa de venta",resume:"Reactivación"};
  const fmt=new Intl.NumberFormat("es-MX",{maximumFractionDigits:3});
  const when=new Intl.DateTimeFormat("es-MX",{dateStyle:"short",timeStyle:"short",timeZone:"America/Mexico_City"});
  const clean=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
  let data={products:[],ingredients:[],history:[]}, mode="product", selected=null, busy=false, loading=false;
  let draft=null;
  try{const raw=JSON.parse(sessionStorage.getItem(draftKey)||"null");if(raw?.payload?.p_request)draft=raw;}catch{}
  function saveDraft(value){
    draft=value;
    try{if(value)sessionStorage.setItem(draftKey,JSON.stringify(value));else sessionStorage.removeItem(draftKey);}catch{}
  }
  function message(text,error=false){const p=$("stock-status");p.textContent=text;p.classList.toggle("error",error);}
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
  function render(){
    const query=clean($("stock-search").value.trim());
    const products=mode==="product";
    $("stock-products").setAttribute("aria-pressed",String(products));
    $("stock-ingredients").setAttribute("aria-pressed",String(!products));
    const title=products?"Platillos y productos":"Insumos de almacén";
    $("stock-list-label").textContent=title;
    $("stock-help").textContent=products?"Las piezas se descuentan con los pedidos. Pausar detiene la venta sin borrar las existencias.":"Ajusta la unidad indicada. Si falta un insumo, pausa el platillo afectado en Productos.";
    const items=(products?data.products:data.ingredients).filter(x=>clean(x.name+" "+x.category).includes(query));
    const rows=items.map(item=>{
      const state=products?(item.paused?"Pausado":Number(item.quantity)>0?"Disponible":"Agotado"):"";
      const copy=el("div");copy.append(el("strong",item.name),el("div",[item.category,state].filter(Boolean).join(" · "),state==="Pausado"?"status paused":state==="Agotado"?"status zero":"status"));
      const b=el("button","Ajustar","secondary");b.type="button";b.disabled=busy||Boolean(draft);
      b.setAttribute("aria-label","Ajustar "+item.name);b.addEventListener("click",()=>edit(item));
      const row=el("li");row.append(copy,el("strong",fmt.format(item.quantity)+" "+item.unit,"qty"),b);return row;
    });
    $("stock-list").replaceChildren(...(rows.length?rows:[el("li","No hay resultados.")]));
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
    try{
      const r=await bounded(signal=>FillerCloud.cashierInventory(signal));
      if(!Array.isArray(r?.products)||!Array.isArray(r?.ingredients)||!Array.isArray(r?.history))throw Error("No se recibió el inventario.");
      data=r;
      if(show)message("Existencias actualizadas.");
    }catch(e){
      message(e?.status===404?"El control de Caja aún no está habilitado. No se hizo ningún cambio.":e.message,true);
    }finally{loading=false;$("stock-refresh").disabled=false;render();}
  }
  function preview(){
    if(!selected)return;
    const adjusting=action.value==="add"||action.value==="remove";
    amount.disabled=!adjusting;$("stock-amount-label").hidden=!adjusting;
    const value=Number(amount.value),before=Number(selected.quantity);
    const after=before+(action.value==="add"?value:-value);
    $("stock-preview").textContent=adjusting?
      ("Existencia consultada: "+fmt.format(before)+" "+selected.unit+". Estimada: "+fmt.format(after)+" "+selected.unit+"."):
      action.value==="pause"?"Se detiene la venta; no cambia la existencia ni los pedidos ya recibidos.":"La venta se reabre si hay existencias; no se suman unidades.";
  }
  function edit(item){
    if(busy||draft)return;
    selected=item;form.reset();form.hidden=false;
    const products=mode==="product";
    [...action.options].forEach(o=>{o.hidden=o.disabled= !products ? ["pause","resume"].includes(o.value) :
      (o.value==="pause"&&item.paused)||(o.value==="resume"&&!item.paused);});
    amount.min=products?"1":"0.001";amount.step=products?"1":"0.001";
    $("stock-selected").textContent=item.name;preview();form.scrollIntoView({block:"nearest"});action.focus();
  }
  function close(){form.hidden=true;selected=null;}
  async function send(){
    if(!draft||busy)return;busy=true;fields.disabled=true;$("stock-save").disabled=true;$("stock-cancel").disabled=true;
    render();message("Registrando el ajuste…");
    let completed=false;
    try{
      const result=await bounded(signal=>FillerCloud.cashierInventoryAdjust(draft.payload,signal));
      if(result?.quantity===null||result?.quantity===undefined||!Number.isFinite(Number(result.quantity)))throw Error("No llegó el resultado del ajuste.");
      message((result.repeated?"Ajuste confirmado (no se repitió). ":"Ajuste registrado. ")+"Existencia: "+fmt.format(result.quantity)+" "+draft.unit+".");
      saveDraft(null);close();completed=true;
    }catch(e){
      if([400,401,403,404,409,422].includes(e?.status)){
        saveDraft(null);message(e.message,true);if(e.status===401||e.status===403)close();
      }else{
        close();message("Ajuste sin confirmar. Verifica el mismo movimiento antes de intentar otro.",true);
      }
    }finally{
      busy=false;fields.disabled=false;$("stock-save").disabled=false;$("stock-cancel").disabled=false;render();
    }
    if(completed)await refresh(false);
  }
  form.addEventListener("submit",e=>{
    e.preventDefault();if(!selected||draft||busy||!form.reportValidity())return;
    const adjusting=!amount.disabled,value=adjusting?Number(amount.value):null;
    if(reason.value.trim().length<3){message("Escribe un motivo de al menos tres caracteres.",true);reason.focus();return;}
    if(adjusting&&(!Number.isFinite(value)||value<=0||(mode==="product"&&!Number.isInteger(value)))){message("Revisa la cantidad.",true);return;}
    if(!window.crypto?.randomUUID){message("Abre esta pantalla en una conexión segura para registrar el ajuste.",true);return;}
    saveDraft({name:selected.name,unit:selected.unit,payload:{p_request:crypto.randomUUID(),p_kind:mode,p_id:selected.id,p_action:action.value,p_amount:value,p_reason:reason.value.trim()}});
    void send();
  });
  $("stock-retry").addEventListener("click",()=>void send());
  $("stock-cancel").addEventListener("click",close);
  $("stock-search").addEventListener("input",render);
  $("stock-refresh").addEventListener("click",()=>void refresh());
  $("stock-products").addEventListener("click",()=>{if(busy)return;mode="product";close();render();});
  $("stock-ingredients").addEventListener("click",()=>{if(busy)return;mode="ingredient";close();render();});
  for(const input of [action,amount])input.addEventListener("input",preview);
  async function start(){
    const role=await FillerCloud.staffRole();
    $("stock-access-message").textContent="Inicia sesión en Caja con tu cuenta autorizada.";
    if(!["cajera","admin"].includes(role))return;
    $("stock-access").hidden=true;$("stock-panel").hidden=false;
    render();await refresh();
  }
  void start();
})();
