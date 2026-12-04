const {chromium}=require("playwright");
const assert=require("node:assert/strict"),fs=require("node:fs"),http=require("node:http"),path=require("node:path");
const {products,promotions}=require("./fiiller-vintage-preview-data.cjs");
const root=path.resolve(__dirname,"..");
const types={".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".png":"image/png", ".jpg":"image/jpeg", ".webp":"image/webp"};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,"."+new URL(req.url,"http://127.0.0.1").pathname);
 if(!file.startsWith(root+path.sep)){res.writeHead(404).end();return;}
 fs.readFile(file,(err,data)=>{res.writeHead(err?404:200,{"content-type":types[path.extname(file)]||"application/octet-stream"});res.end(err?"Not found":data);});
});
async function main(){
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const origin="http://127.0.0.1:"+server.address().port;
 let browser;
 try {
  browser=await chromium.launch(process.env.FIILLER_CHROMIUM?{executablePath:process.env.FIILLER_CHROMIUM}:{});
  for(const width of [320,390,1440]){
   const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await ctx.newPage(),orders=[],errors=[],blockedWrites=[];
   page.setDefaultTimeout(7000);
   page.on("pageerror",error=>errors.push(error.message));
   await page.route("**/*",async route=>{
     const req=route.request(),u=new URL(req.url());
     if(u.origin===origin)return route.continue();
     if(u.host!=="qwxydjotwhniahaovrff.supabase.co")return route.abort();
     let data=[];
     if(req.method()==="POST"&&u.pathname.endsWith("/rpc/filler_place_order")){
       orders.push(req.postDataJSON());data={code:"PRUEBA-37",total:37,tracking_token:null};
     }else if(!["GET","OPTIONS"].includes(req.method())){
       blockedWrites.push(u.pathname);return route.abort();
     }else if(u.pathname.endsWith("/filler_products"))data=products.filter(p=>p.active);
     else if(u.pathname.endsWith("/filler_storefront_features"))data=promotions;
     return route.fulfill({json:data,headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,OPTIONS"}});
   });
   await page.goto(origin+"/index.html");
   const hero=page.locator("#inicio");
   assert.match(await hero.locator("h2").innerText(),/Tu café,\s+a tu hora/);
   assert.match(await hero.locator(".hero-visual img").getAttribute("src"),/pizzeta-hawaiana/);
   const [copy,art]=await Promise.all([hero.locator(".hero-copy").boundingBox(),hero.locator(".hero-visual").boundingBox()]);
   if(width<741)assert(art.y>=copy.y+copy.height-1,"portada apilada en celular");
   else assert(art.x>=copy.x+copy.width-1,"portada dividida en escritorio");
   const pickup=page.locator("#fiiller-pickup-strip");
   await pickup.getByRole("button",{name:"Mañana"}).click();
   await pickup.getByLabel("Hora de recogida").selectOption({label:"12:30 h"});
   assert.equal(await page.locator("#pickup-date").inputValue(),"tomorrow");
   assert.match(await page.locator("#pickup-time").inputValue(),/12:30$/);
   const input=page.locator("#filler-product-search");
   await input.fill("pizzeta");
   const menu=page.locator("#menu-list");
   const item=name=>menu.locator(".item").filter({has:page.getByRole("heading",{name})});
   const card=item(/hawaiana/i),out=item(/salchicha/i);
   await card.waitFor();await page.locator("#fiiller-catalog-skeleton").waitFor({state:"hidden"});
   assert.equal(await card.locator(".price").innerText(),"$37");
   assert.equal(await out.getByRole("button",{name:/Agotado/}).isDisabled(),true);
   const visual=await card.locator(".item-photo").evaluate(el=>({image:getComputedStyle(el).backgroundImage,size:getComputedStyle(el).backgroundSize,tone:el.dataset.vintageTone}));
   assert.match(visual.image,/catalogo-vintage\/pizzeta-hawaiana\.webp/);
   assert.equal(visual.size,"contain");assert.equal(visual.tone,"crema");
   const btn=card.getByRole("button",{name:"Pedir Pizzeta Hawaiana"});
   const [b,p,h,img]=await Promise.all([btn.boundingBox(),card.locator(".price").boundingBox(),card.boundingBox(),card.locator(".item-media").boundingBox()]);
   assert(b.height>=44&&p.x<b.x&&b.x+b.width<=h.x+h.width+1&&img.y+img.height<=p.y,"foto, precio y botón deben caber");
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const news=page.locator("#fiiller-news-track");
   await news.getByRole("heading",{name:"Pizzeta Hawaiana"}).waitFor();
   assert.match(await news.locator('img').first().getAttribute("src"),/catalogo-vintage/);
   await input.fill("pausado");assert.equal(await menu.locator(".item").count(),0);
   await input.fill("café fiiller");
   const coffee=item(/café fiiller/i),size=coffee.getByRole("combobox");
   assert.equal(await coffee.locator(".price").innerText(),"$31");
   await size.selectOption("fiiller-cafe-16");
   assert.equal(await coffee.locator(".price").innerText(),"$38");
   await input.fill("jugo de naranja");
   assert.equal(await item(/jugo de naranja/i).locator(".item-photo").getAttribute("data-vintage-tone"),"salvia");
   await input.fill("pizzeta");
   if(process.env.FIILLER_PREVIEW_DIR&&width!==320){
     fs.mkdirSync(process.env.FIILLER_PREVIEW_DIR,{recursive:true});
     await menu.screenshot({path:path.join(process.env.FIILLER_PREVIEW_DIR,"fiiller-menu-"+width+".png")});
   }
   await btn.click();
   assert.equal(await page.locator("#cart-total").textContent(),"$37");
   const summary=page.locator(".fiiller-vintage-summary");
   if(width>=1100){
      assert.equal(await summary.isVisible(),true);
      assert.equal(await summary.locator("#fiiller-vintage-summary-total").innerText(),"$37");
      await summary.getByRole("button",{name:"Elegir horario"}).click();
   }else{
      assert.equal(await summary.isVisible(),false);
      await page.locator("#order-bubble").click();
   }
   await page.locator("#customer-name").fill("Pedido de prueba");
   await page.locator("#customer-phone").fill("0000000000");
   assert.equal(await page.locator("#pickup-date").inputValue(),"tomorrow");
   assert.match(await page.locator("#pickup-time").inputValue(),/12:30$/);
   await page.locator("#send-order").click();
   await page.waitForFunction(()=>document.querySelector("#client-status")?.textContent.includes("PRUEBA-37"));
   assert.equal(orders.length,1);
   assert.deepEqual(orders[0].p_lines,[{id:"mini-pizza-hawaiana",qty:1,extras:[]}]);
   assert.match(orders[0].p_pickup,/12:30/);
   assert.deepEqual(blockedWrites,[]);assert.deepEqual(errors,[]);
   console.log("PASS",width,"px · menú, buscador, existencias simuladas y pedido mock $37");
   await ctx.close();
  }
 }finally {if(browser)await browser.close();server.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;server.close();});
