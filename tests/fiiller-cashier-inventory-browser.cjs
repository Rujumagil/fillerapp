const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises"),http=require("node:http"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png"};
const server=http.createServer(async(req,res)=>{
 const file=path.resolve(root,"."+new URL(req.url,"http://localhost").pathname);
 if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
 try{const bytes=await fs.readFile(file);res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream"}).end(bytes);}
 catch{res.writeHead(404).end();}
});
const id="11111111-1111-4111-8111-111111111111";
async function main(){
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const base="http://127.0.0.1:"+server.address().port,browser=await chromium.launch();
 try{
  for(const {role,width} of [{role:"cajera",width:390},{role:"cajera",width:1440},{role:"cocina",width:390},{role:null,width:390}]){
   const ctx=await browser.newContext({viewport:{width,height:850},reducedMotion:"reduce",serviceWorkers:"block"});
   try{
    let listReads=0;
    const events=[],refs=new Map(),errors=[];
    const pizza={id:"qa-pizza",name:"Pizza de prueba",category:"Pizzas",unit:"pza",quantity:5,paused:false};
    const cheese={id:"99999999-9999-4999-8999-999999999999",name:"Queso",category:"Lácteos",unit:"kg",quantity:2.5};
    const history=[];
    if(role)await ctx.addInitScript(account=>{sessionStorage.setItem("filler_staff_session_v1",JSON.stringify({
      access_token:"qa-"+account,user:{id:"11111111-1111-4111-8111-111111111111"},expires_at:9999999999
    }));},role);
    await ctx.route("**/*",async route=>{
     const req=route.request(),u=new URL(req.url());
     if(u.origin===base)return route.continue();
     if(!u.hostname.endsWith(".supabase.co"))return route.abort();
     const send=(json,status=200)=>route.fulfill({status,json,headers:{"access-control-allow-origin":"*"}});
     if(u.pathname.endsWith("/filler_staff"))return send(role?[{user_id:id,role}]:[]);
     if(u.pathname.endsWith("/filler_cashier_inventory_list")){
       listReads++;assert.equal(req.headers().authorization,"Bearer qa-cajera");
       return send({products:[pizza],ingredients:[cheese],history});
     }
     if(u.pathname.endsWith("/filler_cashier_inventory_adjust")){
       assert.equal(req.headers().authorization,"Bearer qa-cajera");
       const x=req.postDataJSON();events.push(x);
       if(refs.has(x.p_request))return send({...refs.get(x.p_request),repeated:true});
       const p=x.p_id===pizza.id?pizza:cheese,before=p.quantity;
       if(x.p_action==="add")p.quantity+=x.p_amount;
       if(x.p_action==="remove")p.quantity-=x.p_amount;
       if(x.p_action==="pause")p.paused=true;
       if(x.p_action==="resume")p.paused=false;
       history.unshift({name:p.name,action:x.p_action,before,after:p.quantity,unit:p.unit,reason:x.p_reason,mine:true,created_at:new Date().toISOString()});
       const result={quantity:p.quantity,paused:p.paused,repeated:false};
       refs.set(x.p_request,result);
       if(events.length===1&&width===390)return route.abort("connectionreset");
       return send(result);
     }
     return send([]);
    });
    const p=await ctx.newPage();p.setDefaultTimeout(6500);p.on("pageerror",e=>errors.push(e.message));
    await p.goto(base+"/caja-existencias.html",{waitUntil:"domcontentloaded"});
    if(role!=="cajera"){
      await p.getByText("Inicia sesión en Caja con tu cuenta autorizada.",{exact:true}).waitFor();
      assert(await p.locator("#stock-panel").isHidden());assert.equal(listReads,0);
      console.log("PASS Caja restringida:",role||"invitado");continue;
    }
    const form=p.locator("#stock-adjust");
    const apply=async(name,action,qty,reason)=>{
      await p.getByRole("button",{name:"Ajustar "+name,exact:true}).click();
      await form.locator("#stock-action").selectOption(action);
      if(qty!==null)await form.locator("#stock-amount").fill(qty);
      await form.locator("#stock-reason").fill(reason);
      await form.getByRole("button",{name:"Registrar ajuste"}).click();
    };
    await p.getByRole("button",{name:"Ajustar Pizza de prueba",exact:true}).waitFor();
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await apply("Pizza de prueba","add","2","Reposición del turno");
    if(width===390){
      await p.getByRole("heading",{name:"Ajuste sin confirmar"}).waitFor();
      await p.reload();
      await p.getByRole("button",{name:"Verificar el mismo ajuste"}).click();
      await p.getByText(/Ajuste confirmado/).waitFor();
      assert.equal(events[0].p_request,events[1].p_request);
      assert.equal(pizza.quantity,7);
    }
    await p.locator("#stock-list").getByText("7 pza",{exact:true}).waitFor();
    await apply("Pizza de prueba","pause",null,"Horno en revisión");
    await p.locator("#stock-list").getByText(/Pausado/).waitFor();
    assert.equal(pizza.quantity,7);
    await apply("Pizza de prueba","resume",null,"Horno disponible");
    await p.locator("#stock-list").getByText(/Disponible/).waitFor();
    await p.getByRole("button",{name:"Insumos",exact:true}).click();
    await p.getByRole("searchbox").fill("lacteos");
    const ingredientRow=p.locator("#stock-list li").filter({hasText:"Queso"});
    await ingredientRow.waitFor();
    await apply("Queso","remove","0.125","Preparación de prueba");
    await ingredientRow.getByText("2.375 kg",{exact:true}).waitFor();
    assert.equal(pizza.quantity,7);
    assert.equal(history.length,4);
    assert.deepEqual(errors,[]);
    console.log("PASS Caja",width,"px: cantidades, pausa, reactivación, insumos y bitácora sin cambiar el precio.");
   }finally{await ctx.close();}
  }
 }finally{await browser.close();server.close();}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1;});
