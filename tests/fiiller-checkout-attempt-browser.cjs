const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises"),http=require("node:http"),path=require("node:path");
const root=path.resolve(__dirname,"..");
const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".webp":"image/webp"};
const server=http.createServer(async(req,res)=>{
 const file=path.resolve(root,"."+new URL(req.url,"http://localhost").pathname);
 if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
 try{const bytes=await fs.readFile(file);res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream"}).end(bytes);}
 catch{res.writeHead(404).end();}
});
const product={id:"qa-pizza",name:"Mini pizza QA",price:65,stock:5,active:true,category:"Pizzas",image_url:""};
const order={code:"F-QA-1",total:65,tracking_token:"778c5bfd-6d43-4167-a6d5-df80f5b80ba3"};
const attemptKey="fiiller_checkout_attempt_v1";
async function run(){
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const base="http://127.0.0.1:"+server.address().port;
 const browser=await chromium.launch();
 try{
  for(const scenario of ["captured","network-lost","found","rejected","503","no-folio","timeout","other-tab"]){
   const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/Mexico_City",serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await ctx.newPage();page.setDefaultTimeout(6500);
   const errors=[],posts=[];
   let release,markStarted;
   const gate=new Promise(r=>{release=r;}),started=new Promise(r=>{markStarted=r;});
   try{
    await page.clock.setFixedTime(new Date("2026-12-03T17:46:00Z"));
    await ctx.route("**/*",async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin===base)return route.continue();
      if(!u.hostname.endsWith(".supabase.co"))return route.abort();
      const send=(json,status=200)=>route.fulfill({status,json,headers:{"access-control-allow-origin":"*"}});
      if(u.pathname.endsWith("/filler_products"))return send([product]);
      if(u.pathname.endsWith("/filler_place_order")&&req.method()==="POST"){
        posts.push(req.postDataJSON());markStarted();
        if(posts.length===1){
          if(scenario==="network-lost"||scenario==="found")return route.abort("connectionreset");
          if(scenario==="503")return send({message:"Servicio sin respuesta"},503);
          if(scenario==="no-folio")return send({total:65});
          if(scenario==="rejected")return send({message:"Existencia insuficiente."},400);
          if(["captured","timeout","other-tab"].includes(scenario))await gate;
          if(scenario==="timeout")return route.abort().catch(()=>{});
        }
        return send(order);
      }
      if(u.pathname.endsWith("/filler_order_status"))return send({code:"F-QA-1",status:"Nuevo"});
      if(!["GET","OPTIONS"].includes(req.method()))return route.abort();
      return send([]);
    });
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(base+"/index.html",{waitUntil:"domcontentloaded"});
    const panel=page.locator("#fiiller-pending-checkout"),submit=page.locator("#send-order"),total=page.locator("#cart-total");
    const notice=page.locator("#client-status"), error=page.locator("#filler-checkout-error");
    const pickup=page.locator("#pickup-time"),date=page.locator("#pickup-date");
    await page.locator("#fiiller-catalog-skeleton").waitFor({state:"hidden"});
    await page.getByRole("searchbox").fill("pizza");
    await page.getByRole("button",{name:"Agregar Mini pizza QA",exact:true}).click();
    await page.getByRole("button",{name:"Abrir mi pedido",exact:true}).click();
    const fill=async()=>{
      await page.locator("#customer-name").fill("Persona QA");
      await page.locator("#customer-phone").fill("3310000000");
      await date.selectOption("tomorrow");
      await pickup.selectOption("2026-12-04 08:30");
    };
    await fill();
    await submit.click();
    await started;
    if(scenario==="captured"||scenario==="other-tab"){
      assert.equal(posts[0].p_pickup,"2026-12-04 08:30");
      assert(await submit.isDisabled());
      assert.equal(await pickup.evaluate(el=>Boolean(el.closest("[inert]"))),true);
      assert(await page.locator('#cart-lines button').first().isDisabled());
      // Una actualización del DOM no puede cambiar el comprobante del pedido ya enviado.
      await page.evaluate(()=>{
        document.querySelector("#pickup-date").value="today";
        document.querySelector("#pickup-time option:checked").value="2026-12-03 12:30";
      });
      if(scenario==="other-tab"){
        const other=await ctx.newPage();
        await other.goto(base+"/index.html#carrito",{waitUntil:"domcontentloaded"});
        await other.locator("#fiiller-pending-checkout").waitFor();
        assert(await other.locator("#send-order").isDisabled());
        assert(await other.locator(".fiiller-pending-actions").isHidden());
        await other.close();
      }
      release();
      await notice.waitFor({state:"visible"});
      assert.match(await notice.textContent(),/2026-12-04 a las 08:30/);
      assert.equal(await notice.getByRole("link").count(),1);
      assert.equal(await total.textContent(),"$0");
      assert.equal(await page.evaluate(k=>localStorage.getItem(k),attemptKey),null);
      assert.equal(posts.length,1);
    }else if(scenario==="rejected"){
      await error.waitFor({state:"visible"});
      assert.match(await error.textContent(),/rechazado.*Existencia insuficiente/);
      assert.equal(await total.textContent(),"$65");
      assert(await panel.isHidden());
      assert(await submit.isEnabled());
      await submit.click();
      await notice.waitFor({state:"visible"});
      assert.equal(posts.length,2);
    }else{
      await panel.waitFor({state:"visible",timeout:scenario==="timeout"?20000:6500});
      assert.match(await panel.textContent(),/Puede que cocina ya tenga tu pedido/);
      assert(await submit.isDisabled());
      assert.equal(await total.textContent(),"$65");
      assert.equal(posts.length,1);
      assert(await error.isHidden());
      const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),attemptKey);
      assert.deepEqual(Object.keys(saved).sort(),["id","pickup","sentAt","tab","uncertain"]);
      assert.equal(saved.uncertain,true);
      if(scenario==="network-lost"||scenario==="found"){
        await page.reload();
        await page.locator("#fiiller-catalog-skeleton").waitFor({state:"hidden"});
        await panel.waitFor({state:"visible"});
        assert(await submit.isDisabled());
        const found=scenario==="found";
        await panel.getByRole("button",{name:found?"Ya encontré mi pedido":"Fiiller confirmó que no lo recibió"}).click();
        assert.equal(posts.length,1);
        assert.equal(await total.textContent(),found?"$0":"$65");
        if(!found){
          await fill();await submit.click();
          await notice.waitFor({state:"visible"});
          assert.equal(posts.length,2);
        }
      }
    }
    assert.deepEqual(errors,[]);
    console.log("PASS",scenario,": fecha enviada o confirmación manejada sin reenvío automático");
   }finally{release();await ctx.close();}
  }
 }finally{await browser.close();server.close();}
}
run().catch(error=>{console.error(error);server.close();process.exitCode=1;});
