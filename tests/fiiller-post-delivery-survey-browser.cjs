/* Usa únicamente un seguimiento simulado. Nunca envía encuestas ni pedidos. */
const assert=require("node:assert/strict");
const fs=require("node:fs"),http=require("node:http"),path=require("node:path");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,"..");
const mime={".html":"text/html",".css":"text/css",".js":"text/javascript",".json":"application/json",".webp":"image/webp",".png":"image/png"};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,"."+new URL(req.url,"http://127.0.0.1").pathname);
 if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
 fs.readFile(file,(error,data)=>res.writeHead(error?404:200,{"content-type":mime[path.extname(file)]||"application/octet-stream"}).end(error?"No existe":data));
});
async function main(){
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const origin="http://127.0.0.1:"+server.address().port;
 let browser;
 try{
  browser=await chromium.launch();
  for(const width of [320,390,1440]){
   const ctx=await browser.newContext({viewport:{width,height:860},serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await ctx.newPage(),errors=[],unexpected=[];
   page.setDefaultTimeout(8000);
   page.on("pageerror",e=>errors.push(e.message));
   let status="Nuevo";
   const token="a1c1f4f8-05ad-4b3d-b198-ad12470ba95c";
   await page.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin)return route.continue();
    if(url.hostname!=="qwxydjotwhniahaovrff.supabase.co")return route.abort();
    const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,OPTIONS"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    if(req.method()==="GET")return route.fulfill({json:[],headers});
    if(req.method()==="POST"&&/\/rpc\/filler_(order_status|customer_order_chat)$/.test(url.pathname)){
     assert.deepEqual(req.postDataJSON(),{p_token:token});
     return route.fulfill({json:{code:"PEDIDO-DEMO",status,pickup:"2026-12-05 12:30",status_updated_at:"2026-12-05T18:30:00Z",messages:[]},headers});
    }
    unexpected.push(url.pathname);
    return route.abort();
   });
   await page.clock.install();
   await page.goto(origin+"/pedido.html#token="+token);
   const survey=page.locator("#order-survey");
   const pill=page.locator("#status-pill");
   for(const stage of ["Nuevo","Preparando","Listo","Cancelado","Entregado"]){
    status=stage;
    if(stage!=="Nuevo")await page.clock.fastForward(5100);
    await page.waitForFunction(s=>document.querySelector("#status-pill")?.dataset.state===s,stage);
    assert.equal(await survey.isVisible(),stage==="Entregado");
    assert.equal(await page.locator("#ready-banner").isVisible(),stage==="Listo");
   }
   assert.equal(await pill.textContent(),"Entregado");
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const cta=survey.getByRole("link",{name:"Responder encuesta"});
   assert.equal(await cta.getAttribute("href"),"./encuesta-satisfaccion.html");
   assert.equal(await cta.getAttribute("referrerpolicy"),"no-referrer");
   if(width===390&&process.env.FIILLER_SURVEY_PREVIEW)await page.screenshot({path:"/tmp/fiiller-encuesta-entregado.png"});
   await cta.click();
   await page.waitForURL("**/encuesta-satisfaccion.html");
   assert(await page.locator("#filler-feedback-form").isVisible());
   assert.equal(new URL(page.url()).hash,"");
   assert.equal(await page.evaluate(()=>document.referrer),"");
   await page.goto(origin+"/index.html");
   if(width<=760){
    await page.getByRole("button",{name:"Más",exact:true}).click();
    const toolbar=page.getByRole("dialog",{name:"Más de Fiiller"});
    await toolbar.getByRole("link",{name:"Encuesta de satisfacción"}).click();
    await page.waitForURL("**/encuesta-satisfaccion.html");
    await page.goto(origin+"/mi-filler.html");
    await page.getByRole("button",{name:"Más",exact:true}).click();
    await page.getByRole("dialog",{name:"Más de Fiiller"}).getByRole("link",{name:"Encuesta de satisfacción"}).click();
    await page.waitForURL("**/encuesta-satisfaccion.html");
   }else{
    await page.locator(".fe-desktop-survey a").click();
    await page.waitForURL("**/encuesta-satisfaccion.html");
   }
   await page.goto(origin+"/mi-filler.html#mi-cuenta");
   assert.equal(await page.locator("#mi-v2-account a[href*='encuesta-satisfaccion']").count(),0);
   assert.deepEqual(unexpected,[]);
   assert.deepEqual(errors,[]);
   console.log("PASS",width,"px · encuesta solo tras entrega, accesos alternos y sin enviar datos");
   await ctx.close();
  }
 }finally{await browser?.close();server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
