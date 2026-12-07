/* Fiiller Café: funciones de datos compartidos. Solo usa una clave pública. */
(() => {
  "use strict";
  const BASE = "https://qwxydjotwhniahaovrff.supabase.co";
  const PUBLIC_KEY = "sb_publishable_17NekbDHp_ssL_Pf-CnqPg_v0acxqn3";
  const SESSION_KEY = "filler_staff_session_v1";
  let session = null;
  try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch {}
  const publicHeaders = () => ({ apikey: PUBLIC_KEY, Accept: "application/json" });
  const present = () => !!(session?.access_token && session?.user?.id);
  function saveSession(value) {
    session = value;
    if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(SESSION_KEY);
  }
  let refreshInFlight=null;
  async function refresh() {
    if (refreshInFlight) return refreshInFlight;
    if (!session?.refresh_token) return null;
    const originalRefreshToken=session.refresh_token;
    refreshInFlight=(async()=>{
      try {
        const res=await fetch(BASE+"/auth/v1/token?grant_type=refresh_token",{
          method:"POST",headers:{...publicHeaders(),"Content-Type":"application/json"},
          body:JSON.stringify({refresh_token:originalRefreshToken}),cache:"no-store"
        });
        if(!res.ok)throw Error("Sesión caducada");
        const data=await res.json();
        if(!data?.access_token || !data?.user?.id)throw Error("Respuesta de sesión inválida");
        if(session?.refresh_token===originalRefreshToken)saveSession(data);
        return data;
      }catch {
        if(session?.refresh_token===originalRefreshToken)saveSession(null);
        return null;
      }
    })();
    try{return await refreshInFlight;}finally{refreshInFlight=null;}
  }
  async function token() {
    if (!present()) return null;
    if (!session.expires_at || session.expires_at < Math.floor(Date.now()/1000)+60) await refresh();
    return session?.access_token || null;
  }
  async function accessToken({forceRefresh=false}={}) {
    if(forceRefresh){
      if(!present())return null;
      const result=await refresh();
      return result?.access_token||null;
    }
    return token();
  }
  async function request(path,{method="GET",body=null,staff=false,prefer=null,signal}={}) {
    const auth = staff ? await token() : null;
    if (staff && !auth) throw new Error("Inicia sesión como personal autorizado.");
    const headers = { ...publicHeaders() };
    if (auth) headers.Authorization = "Bearer " + auth;
    if (body !== null) headers["Content-Type"] = "application/json";
    if (prefer) headers.Prefer=prefer;
    let response;
    try{
      response = await fetch(BASE+"/rest/v1/"+path,{ method, headers, body:body===null?undefined:JSON.stringify(body),cache:"no-store",signal });
    }catch{ throw new Error("No se puede conectar a Supabase. Comprueba la conexión a internet."); }
    let payload = await response.text();
    try {payload = payload ? JSON.parse(payload):null} catch {}
    if (!response.ok) {
      const error=new Error(payload?.message || payload?.hint || "Error de Supabase ("+response.status+")");
      error.status=response.status;
      throw error;
    }
    return payload;
  }
  // Identificadores internos de Auth: no son contraseñas ni requieren correo al iniciar sesión.
  // Crear estas cuentas de forma privada en Supabase Authentication > Users.
  const USER_ACCOUNTS = Object.freeze({
    admin: "filler.admin@proyectocompas.com",
    cocina: "filler.cocina@proyectocompas.com",
    cajera1: "filler.cajera1@proyectocompas.com",
    cajera2: "filler.cajera2@proyectocompas.com"
  });
  async function login(username,password) {
    const raw=String(username||"").trim().toLowerCase();
    const account=USER_ACCOUNTS[raw]?raw:Object.keys(USER_ACCOUNTS).find(k=>USER_ACCOUNTS[k]===raw);
    const email=raw==="proyectocompas.info@gmail.com"?raw:(account?USER_ACCOUNTS[account]:(raw.includes("@") && raw.includes(".") && !/\s/.test(raw)?raw:null));
    if(!email)throw new Error('Usuario no reconocido. Usa "admin", "cocina" "cajera1" o "cajera2".');
    if(typeof password!=="string" || !password)throw new Error("Escribe tu contraseña de Fiiller Café.");
    let res;
    try {
      res=await fetch(BASE+"/auth/v1/token?grant_type=password",{
        method:"POST",headers:{...publicHeaders(),"Content-Type":"application/json"},
        body:JSON.stringify({email,password})
      });
    } catch(error) {
      throw new Error("No fue posible contactar a Supabase. Comprueba tu conexión y vuelve a intentar.");
    }
    let data;
    try{data=await res.json();}catch{throw new Error("Supabase respondió sin datos válidos. Intenta de nuevo.");}
    if (!res.ok || !data.access_token) {
      const code=String(data.error_code||data.code||data.error||"").toLowerCase();
      if(res.status===429 || code.includes("rate_limit") || code.includes("over_request"))
        throw new Error("Se alcanzó el límite de intentos. Espera unos minutos antes de intentarlo de nuevo.");
      if(code.includes("email_not_confirmed"))
        throw new Error("La cuenta todavía no está confirmada en Supabase.");
      if(code.includes("invalid_credentials") || code.includes("invalid_grant"))
        throw new Error("Supabase rechazó la contraseña. Revísala o actualízala en Authentication > Users de Supabase; la clave es la que asignaste al crear esta cuenta.");
      if(res.status===401 || res.status===403)
        throw new Error("Acceso rechazado por Supabase ("+res.status+"). Revisa que la cuenta esté activa y la conexión sea correcta.");
      throw new Error("Error de autenticación en Supabase ("+res.status+"): "+String(data.error_description||data.msg||data.message||data.error||"Intenta nuevamente.").slice(0,160));
    }
    saveSession(data);
    try {
      const staff = await request("filler_staff?select=user_id,role&user_id=eq."+encodeURIComponent(data.user.id),{staff:true});
      if (!staff?.length) throw new Error("Este usuario todavía no está autorizado para operar Fiiller Café.");
      // El perfil Auth y el rol permitido deben coincidir con el nombre de usuario elegido.
      const expectedRole=account==="cocina"?"cocina":((account==="cajera1" || account==="cajera2") || (!account && raw!=="proyectocompas.info@gmail.com"))?"cajera":"admin";
      if(staff[0].role!==expectedRole) throw new Error("Los permisos de este usuario necesitan revisión.");
      return staff[0];
    } catch(error) {saveSession(null);throw error;}
  }
  async function staffRole() {
    if (!present()) return null;
    try{
      const data=await request("filler_staff?select=user_id,role&user_id=eq."+encodeURIComponent(session.user.id),{staff:true});
      return data?.[0]?.role || null;
    } catch {return null;}
  }
  function cashierInventory(signal) {
    return request("rpc/filler_cashier_inventory_list",{method:"POST",body:{},staff:true,signal});
  }
  function cashierInventoryAdjust(change,signal) {
    return request("rpc/filler_cashier_inventory_adjust",{method:"POST",body:change,staff:true,signal});
  }
  async function orders({cashierClaims=false,cashierToday=false}={}) {
    const claimFields=cashierClaims?",filler_order_claims(accepted_label,accepted_at)":"";
    const endpoint="filler_orders?select=id,public_code,customer,phone,pickup,notes,status,total,created_at,status_updated_at,filler_order_items(id,name,price,qty,extras)"+claimFields+"&order=created_at.desc,id.desc&limit=90";
    let page=await request(endpoint,{staff:true});
    const rows=Array.isArray(page)?page.slice():[];
    if(cashierToday){
      const day=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"});
      const today=day.format(new Date());
      while(Array.isArray(page)&&page.length===90){
        const last=page[page.length-1], at=new Date(last.created_at);
        if(!Number.isFinite(at.getTime())||day.format(at)!==today||!last.id)break;
        const cursor="or=(created_at.lt."+encodeURIComponent(last.created_at)+",and(created_at.eq."+encodeURIComponent(last.created_at)+",id.lt."+encodeURIComponent(last.id)+"))";
        page=await request(endpoint+"&"+cursor,{staff:true});
        if(!Array.isArray(page)||!page.length||page[page.length-1]?.id===last.id)break;
        rows.push(...page.filter(o=>{const d=new Date(o.created_at);return Number.isFinite(d.getTime())&&day.format(d)===today;}));
      }
    }
    return (rows||[]).map(o=>({
      id:o.public_code, uuid:o.id, customer:o.customer,phone:o.phone,pickup:o.pickup,notes:o.notes,
      status:o.status,total:Number(o.total), createdTs:new Date(o.created_at).getTime(),
      statusUpdatedAt:new Date(o.status_updated_at).getTime(),
      ...(cashierClaims?{claim:Array.isArray(o.filler_order_claims)?o.filler_order_claims[0]??null:o.filler_order_claims??null}:{}),
      items:(o.filler_order_items||[]).map(i=>({id:i.id,qty:i.qty,name:i.name,price:Number(i.price),extras:i.extras||[]}))
    }));
  }
  async function updateOrder(id,status) {
    if (!["Preparando","Listo","Entregado"].includes(status)) throw new Error("Estado no válido.");
    const role=await staffRole();
    if(!role || (role==="cajera" && !["Preparando","Listo","Entregado"].includes(status)))throw new Error("Tu perfil no puede cambiar ese estado.");
    const expected=role==="cajera"?(status==="Preparando"?"Nuevo":status==="Listo"?"Preparando":"Listo"):null;
    const result=await request("filler_orders?id=eq."+encodeURIComponent(id)+(expected?"&status=eq."+expected:""),{
      method:"PATCH", staff:true, body:{status,status_updated_at:new Date().toISOString()},prefer:"return=representation"
    });
    if(!Array.isArray(result)||!result.length)throw new Error("El pedido ya cambió de estado. Actualiza la lista.");
    return result;
  }
  async function orderMessages(orderId) {
    if (!/^[0-9a-f-]{36}$/i.test(String(orderId||""))) throw new Error("Pedido no válido.");
    const records=await request("filler_order_messages?select=id,kind,message,created_at&order_id=eq."+
      encodeURIComponent(orderId)+"&order=created_at.desc&limit=30",{staff:true});
    return Array.isArray(records)?records.reverse():[];
  }
  async function orderCustomerReplies(orderId){
    if(!/^[0-9a-f-]{36}$/i.test(String(orderId||"")))throw new Error("Pedido no válido.");
    const rows=await request("filler_order_customer_replies?select=id,message,created_at&order_id=eq."+
      encodeURIComponent(orderId)+"&order=created_at.desc&limit=50",{staff:true});
    return (Array.isArray(rows)?rows:[]).map(row=>({...row,kind:"cliente"})).reverse();
  }
  async function sendOrderMessage(orderId,text,kind="observacion") {
    const message=String(text||"").trim();
    if (!/^[0-9a-f-]{36}$/i.test(String(orderId||""))) throw new Error("Pedido no válido.");
    if (!message || message.length>500) throw new Error("El mensaje debe tener entre 1 y 500 caracteres.");
    if (!["observacion","informacion","listo"].includes(kind))throw new Error("Tipo de mensaje no permitido.");
    const rows=await request("filler_order_messages?select=id,kind,message,created_at",{
      method:"POST",staff:true,body:{order_id:orderId,message,kind},prefer:"return=representation"
    });
    if (!Array.isArray(rows)||rows.length!==1)throw new Error("No se pudo confirmar el envío del mensaje.");
    return rows[0];
  }
  // Safe reads only: a temporary disconnect must not leave the catalog blank.
  // Never attach these retries to an order, a payment, or an account mutation.
  async function publicMenuRows(path) {
    for(let attempt=0;attempt<2;attempt++){
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),4000);
      try{
        const rows=await request(path,{signal:controller.signal});
        if(!Array.isArray(rows))throw new Error("El servicio devolvió un catálogo no válido.");
        return rows;
      }catch(error){
        const transient=!error.status||[408,500,502,503,504].includes(error.status);
        if(attempt||!transient)throw error;
      }finally{clearTimeout(timer);}
      await new Promise(resolve=>setTimeout(resolve,250));
    }
  }
  async function catalog() {
    const rows=await publicMenuRows("filler_products?select=id,category,name,price,stock,image_url,active&active=eq.true&order=category.asc,name.asc");
    const products=(rows||[]).map(i=>({id:i.id,cat:i.category,name:i.name,price:Number(i.price),stock:Number(i.stock),image:i.image_url||""}));
    return window.FiillerAvailability?.applyProducts(products)||products;
  }
  async function extras() {
    const rows=await publicMenuRows("filler_extras?select=id,name,price,enabled&enabled=eq.true&order=name.asc");
    const items=(rows||[]).map(i=>({id:i.id,name:i.name,price:Number(i.price),enabled:true}));
    return window.FiillerAvailability?.applyExtras(items)||items;
  }
  function orderResultError(message,outcome){
    const error=new Error(message);
    error.orderOutcome=outcome;
    return error;
  }
  async function postOrderOnce(url,options,limit){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),limit);
    try{
      const response=await fetch(url,{...options,signal:controller.signal});
      const result=await response.json().catch(()=>null);
      return {response,result};
    }finally{clearTimeout(timer);}
  }
  async function placeOrder(data) {
    const lines=Array.isArray(data?.p_lines)?data.p_lines:[];
    if(lines.some(line=>window.FiillerAvailability?.isChickenProduct({id:line.id,name:line.name})))
      throw orderResultError("Los productos con pollo están agotados temporalmente.","rejected");
    if(lines.some(line=>(line.extras||[]).some(extra=>window.FiillerAvailability?.isChickenExtra({id:extra}))))
      throw orderResultError("El extra de pollo está agotado temporalmente.","rejected");
    // Cuando el cliente inició sesión en Mi Fiiller, asociar el pedido a su
    // usuario validado por Supabase; el invitado conserva el flujo habitual.
    let customerAccess=null;
    try{
      const customer=JSON.parse(localStorage.getItem("filler_customer_session_v1")||sessionStorage.getItem("filler_customer_session_v1")||"null");
      if(customer?.user?.id && customer?.access_token){
        if(customer.expires_at && customer.expires_at <= Math.floor(Date.now()/1000)+60 && customer.refresh_token){
          const {response:refreshRes,result:updated}=await postOrderOnce(BASE+"/auth/v1/token?grant_type=refresh_token",{
            method:"POST",headers:{...publicHeaders(),"Content-Type":"application/json"},
            body:JSON.stringify({refresh_token:customer.refresh_token})
          },4500);
          if(refreshRes.ok && updated?.access_token){
            localStorage.setItem("filler_customer_session_v1",JSON.stringify(updated));sessionStorage.setItem("filler_customer_session_v1",JSON.stringify(updated));
            customerAccess=updated.access_token;
          }
        }else if(!customer.expires_at || customer.expires_at > Math.floor(Date.now()/1000)+60){
          customerAccess=customer.access_token;
        }
      }
    }catch(error){console.warn("Historial de cliente sin sesión válida:",error);}
    const orderHeaders={...publicHeaders(),"Content-Type":"application/json"};
    if(customerAccess)orderHeaders.Authorization="Bearer "+customerAccess;
    try{
      const {response,result}=await postOrderOnce(BASE+"/rest/v1/rpc/filler_place_order",{
        method:"POST",headers:orderHeaders,body:JSON.stringify(data),cache:"no-store"
      },15000);
      if(!response.ok){
        const rejected=[400,401,403,404,409,422].includes(response.status)&&
          typeof result?.message==="string"&&result.message.trim();
        throw orderResultError(rejected?result.message:"No llegó la confirmación de cocina.",rejected?"rejected":"uncertain");
      }
      if(typeof result?.code!=="string"||!result.code.trim())throw orderResultError("No llegó el folio del pedido.","uncertain");
      return result;
    }catch(error){
      if(error?.orderOutcome)throw error;
      throw orderResultError("Se perdió la conexión antes de recibir el folio.","uncertain");
    }
  }
  async function orderStatus(token) {
    const safe=String(token||"").trim();
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(safe))
      throw new Error("Este enlace de seguimiento no es válido.");
    const value=await request("rpc/filler_order_status",{method:"POST",body:{p_token:safe}});
    if(!value?.code)throw new Error("No encontramos este pedido. Revisa el enlace.");
    return value;
  }
  async function importCatalog(items) {
    if (!Array.isArray(items)||!items.length) throw new Error("No hay platillos para subir.");
    if ((await staffRole())!=="admin") throw new Error("Solo un administrador puede sincronizar el menú.");
    const records=items.map(i=>({
      id:i.id, category:i.cat, name:i.name, price:Number(i.price),stock:Number(i.stock),
      image_url:i.image?.startsWith("https://")?i.image:null,active:true
    }));
    return request("filler_products?on_conflict=id",{method:"POST",staff:true,body:records,prefer:"resolution=merge-duplicates,return=minimal"});
  }
  async function importExtras(items){
    if ((await staffRole())!=="admin") throw new Error("No tienes permisos de administrador.");
    const safe=(items||[]).filter(i=>i && i.price!==null && Number.isFinite(Number(i.price)) && Number(i.price)>=0)
      .map(i=>({id:i.id,name:i.name,price:Number(i.price),enabled:!!i.enabled}));
    if (safe.length) await request("filler_extras?on_conflict=id",{method:"POST",staff:true,body:safe,prefer:"resolution=merge-duplicates,return=minimal"});
  }
  async function uploadProductPhoto(productId,file) {
    if ((await staffRole()) !== "admin") throw new Error("Solo el administrador puede publicar fotos.");
    if (!/^[a-z0-9][a-z0-9_-]{1,120}$/i.test(String(productId||""))) throw new Error("Producto no válido.");
    if (!(file instanceof Blob) || file.type !== "image/jpeg" || file.size > 3145728) throw new Error("La foto debe ser JPG y pesar menos de 3 MB.");
    const access = await token();
    if (!access) throw new Error("Vuelve a iniciar sesión como administrador.");
    const name = "productos/" + productId + "-" + Date.now() + "-" + Math.random().toString(36).slice(2,8) + ".jpg";
    const upload = await fetch(BASE + "/storage/v1/object/filler-product-images/" + name, {
      method:"POST",headers:{...publicHeaders(),Authorization:"Bearer "+access,"Content-Type":"image/jpeg","x-upsert":"false"},body:file
    });
    if (!upload.ok) {
      const data=await upload.json().catch(()=>({}));
      throw new Error(data.message||data.error||"No se pudo cargar la foto al almacenamiento compartido.");
    }
    const imageUrl=BASE + "/storage/v1/object/public/filler-product-images/" + name;
    const saved=await request("filler_products?id=eq."+encodeURIComponent(productId),{
      method:"PATCH",staff:true,body:{image_url:imageUrl},prefer:"return=representation"
    });
    if (!Array.isArray(saved)||saved.length!==1||saved[0].image_url!==imageUrl)
      throw new Error("La foto se guardó, pero no se pudo vincular al producto. Revisa los permisos del catálogo.");
    return imageUrl;
  }
  function logout(){saveSession(null);}
  async function workspaceTasks(){return request("filler_workspace_tasks?select=id,title,notes,category,priority,status,due_date,created_at,communication_channel,communication_contact,communication_status,communication_received,communication_reference&order=due_date.asc.nullslast,created_at.desc",{staff:true});}
  async function workspaceSave(data,id){const rows=await request("filler_workspace_tasks"+(id?"?id=eq."+encodeURIComponent(id):""),{method:id?"PATCH":"POST",staff:true,body:data,prefer:"return=representation"});if(!Array.isArray(rows)||rows.length!==1)throw new Error("No se guardó la tarea. Verifica tu sesión.");return rows[0];}
  async function workspaceDelete(id){const rows=await request("filler_workspace_tasks?id=eq."+encodeURIComponent(id),{method:"DELETE",staff:true,prefer:"return=representation"});if(!Array.isArray(rows)||rows.length!==1)throw new Error("No se eliminó la tarea.");}
  async function workspaceEvents(){return request("filler_workspace_events?select=*&order=service_date.asc.nullslast,created_at.desc",{staff:true});}
  async function workspaceEventSave(data,id){const rows=await request("filler_workspace_events"+(id?"?id=eq."+encodeURIComponent(id):""),{method:id?"PATCH":"POST",staff:true,body:data,prefer:"return=representation"});if(!Array.isArray(rows)||rows.length!==1)throw new Error("No se guardó el expediente. Verifica tu sesión.");return rows[0];}
    async function workspaceRequisitions(){return request("filler_workspace_requisitions?select=*&order=expected_date.asc.nullslast,created_at.desc",{staff:true});}
  async function workspaceRequisitionSave(data,id){const rows=await request("filler_workspace_requisitions"+(id?"?id=eq."+encodeURIComponent(id):""),{method:id?"PATCH":"POST",staff:true,body:data,prefer:"return=representation"});if(!Array.isArray(rows)||rows.length!==1)throw new Error("No se guardó la requisición. Verifica tu sesión.");return rows[0];}
  
  const documentBucket="filler-event-documents",documentMax=6291456;
  const documentTypes={"application/pdf":"pdf","image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
  const documentCategories=["cotizacion","requisicion","recepcion","evidencia","otro"];
  const documentUUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
  const documentNamePattern=/^(cotizacion|requisicion|recepcion|evidencia|otro)_([a-f0-9-]{36})_([A-Za-z0-9_.-]{1,140})$/;
  function documentSafeName(name,type){const ext=documentTypes[type];if(!ext)throw new Error("Formato de archivo no admitido.");const stem=String(name||"documento").replace(/\.[^.]*$/,"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9_.-]/g,"_").replace(/^\.+/,"").slice(0,125)||"documento";return stem+"."+ext}
  async function documentContext(eventId){const owner=session?.user?.id;if(!documentUUID.test(String(owner||""))||!documentUUID.test(String(eventId||"")))throw new Error("Selecciona un expediente válido e inicia sesión.");const access=await token();if(!access||session?.user?.id!==owner)throw new Error("La sesión cambió. Vuelve a iniciar sesión.");return {owner,access,prefix:owner+"/"+eventId}}
  async function documentRequest(url,context,opts={}){if(session?.user?.id!==context.owner)throw new Error("La sesión cambió.");let response;try{response=await fetch(BASE+"/storage/v1/"+url,{...opts,cache:"no-store",headers:{...publicHeaders(),Authorization:"Bearer "+context.access,...opts.headers}})}catch{throw new Error("No se pudo conectar al almacenamiento.");}if(session?.user?.id!==context.owner)throw new Error("La sesión cambió.");if(!response.ok){const error=await response.json().catch(()=>({}));throw new Error(error.message||error.error||"Error de almacenamiento ("+response.status+")")}return response}
  async function workspaceDocuments(eventId){const ctx=await documentContext(eventId),out=[];for(let offset=0;;offset+=100){const r=await documentRequest("object/list/"+documentBucket,ctx,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prefix:ctx.prefix,limit:100,offset,sortBy:{column:"name",order:"asc"}})});const rows=await r.json();if(!Array.isArray(rows))throw new Error("Respuesta de archivos inválida.");for(const row of rows){const match=documentNamePattern.exec(row.name||"");if(match&&row.id)out.push({name:row.name,category:match[1],filename:match[3],size:row.metadata?.size??null,created_at:row.created_at})}if(rows.length<100)break;if(offset>=9900)throw new Error("Demasiados archivos; consulta a soporte.")}return out.sort((a,b)=>String(b.created_at||"").localeCompare(String(a.created_at||"")))}
  async function workspaceDocumentUpload(eventId,category,file){if(!documentCategories.includes(category))throw new Error("Tipo de documento no válido.");if(!(file instanceof Blob)||!documentTypes[file.type]||!file.size||file.size>documentMax)throw new Error("Selecciona un PDF, JPG, PNG o WebP de máximo 6 MB.");const name=category+"_"+crypto.randomUUID()+"_"+documentSafeName(file.name,file.type);const ctx=await documentContext(eventId);await documentRequest("object/"+documentBucket+"/"+ctx.prefix+"/"+encodeURIComponent(name),ctx,{method:"POST",headers:{"Content-Type":file.type,"x-upsert":"false"},body:file});return name}
  async function workspaceDocumentDownload(eventId,name){if(!documentNamePattern.test(String(name||"")))throw new Error("Archivo no válido.");const ctx=await documentContext(eventId);const r=await documentRequest("object/authenticated/"+documentBucket+"/"+ctx.prefix+"/"+encodeURIComponent(name),ctx);return r.blob()}

    async function workspaceFinance(){return request("filler_workspace_finance?select=*",{staff:true});}
  async function workspaceFinanceSave(data,exists){const id=data.event_id;if(!/^[a-f0-9-]{36}$/.test(String(id||"")))throw new Error("Expediente no válido.");const body={...data};if(exists)delete body.event_id;const rows=await request("filler_workspace_finance"+(exists?"?event_id=eq."+encodeURIComponent(id):""),{method:exists?"PATCH":"POST",staff:true,body,prefer:"return=representation"});if(!Array.isArray(rows)||rows.length!==1)throw new Error("No se guardó el control financiero. Actualiza expedientes.");return rows[0];}
  window.FillerCloud=Object.freeze({workspaceFinance,workspaceFinanceSave,workspaceDocuments,workspaceDocumentUpload,workspaceDocumentDownload,workspaceRequisitions,workspaceRequisitionSave,workspaceEvents,workspaceEventSave,workspaceTasks,workspaceSave,workspaceDelete,login,logout,staffRole,cashierInventory,cashierInventoryAdjust,orders,updateOrder,orderMessages,orderCustomerReplies,sendOrderMessage,catalog,extras,placeOrder,orderStatus,importCatalog,importExtras,uploadProductPhoto,present,accessToken});
})();
