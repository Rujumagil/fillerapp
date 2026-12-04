const {chromium}=require("playwright");
const assert=require("node:assert/strict"),fs=require("node:fs"),http=require("node:http"),path=require("node:path");
const {products,promotions}=require("./fiiller-vintage-preview-data.cjs");
const root=path.resolve(__dirname,"..");
const approvedPhoto="assets/catalogo-vintage/ensalada-de-atun-recorte-v1.webp";
const oldPhoto="assets/mini-pizza-salchicha.webp";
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
   const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",hasTouch:width<761,reducedMotion:width===320?"reduce":"no-preference"});
   const page=await ctx.newPage(),orders=[],errors=[],blockedWrites=[];
   page.setDefaultTimeout(7000);
   let featuredStock=10, juiceStock=10, clubStock=null, catalogTimeout=false;
   page.on("pageerror",error=>errors.push(error.message));
   await page.route("**/*",async route=>{
     const req=route.request(),u=new URL(req.url());
     if(u.origin===origin)return route.continue();
     if(u.host!=="qwxydjotwhniahaovrff.supabase.co")return route.abort();
     let data=[];
     if(catalogTimeout&&req.method()==="GET"&&u.pathname.endsWith("/filler_products"))
       return route.fulfill({status:503,json:{message:"offline fixture"},headers:{"access-control-allow-origin":"*"}});
     if(req.method()==="POST"&&u.pathname.endsWith("/rpc/filler_place_order")){
       orders.push(req.postDataJSON());data={code:"PRUEBA-37",total:37,tracking_token:null};
     }else if(!["GET","OPTIONS"].includes(req.method())){
       blockedWrites.push(u.pathname);return route.abort();
     }else if(u.pathname.endsWith("/filler_products"))data=[...products.filter(p=>p.active).map(p=>p.id==="tpv033"?{...p,image_url:approvedPhoto}:p.id==="jugo-naranja"?{...p,stock:juiceStock}:p),
        ...[["tpv013","Sándwich de jamón"],["tpv016","Sándwich de salchicha"],["sandwich-atun","Sandwich de atun"]].map(([id,name])=>({id,name,price:50,stock:10,category:"Sándwiches y más",active:true,image_url:""})),
        {id:"qa-foto-actual",name:"Ensalada foto vigente",price:50,stock:10,category:"Ensaladas",active:true,image_url:approvedPhoto},
        {id:"qa-sin-foto",name:"Ensalada foto pendiente",price:50,stock:10,category:"Ensaladas",active:true,image_url:""},
        {id:"jugo-verde-1792010789028-489",name:"Jugo Verde agotado",price:55,stock:0,category:"Bebidas frías",active:true},
        ...(clubStock===null?[]:[{id:"club-sandwich",name:"Club sandwich Oroweat",price:57,stock:clubStock,category:"Sándwiches y más",active:true}]),
        {id:"tpv010",name:"Sincronizada de jamón y queso manchego",price:57,stock:featuredStock,category:"Sándwiches y más",active:true,image_url:"assets/filler-vitrina-hero-hd.webp"}];
     else if(u.pathname.endsWith("/auth/v1/user")&&req.headers().authorization==="Bearer fixture-favorite-token")data={id:"fixture-favorite-user",app_metadata:{}};
     else if(u.pathname.endsWith("/filler_customer_favorites")&&req.headers().authorization==="Bearer fixture-favorite-token")data=[{product_id:"club-sandwich"}];
     else if(u.pathname.endsWith("/filler_storefront_features"))data=[
       ...promotions,{kind:"promotion",product_id:"qa-sin-foto",title:"Promoción con ilustración",image_url:oldPhoto},
       {kind:"promotion",product_id:"smoothie-mango",title:"Nuevo smoothie",eyebrow:"Nuevo",image_url:"assets/catalogo-vintage/smoothie-mango.webp"},
       {kind:"upcoming",product_id:null,title:"Pastel próximo",image_url:"assets/filler-vitrina-hero-hd.webp"}
     ];
     return route.fulfill({json:data,headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,OPTIONS"}});
   });
   await page.goto(origin+"/index.html");
   const hero=page.locator("#inicio");
   await hero.getByRole("button",{name:"Lo quiero · $57"}).waitFor();
   assert.equal(await hero.locator("h2").innerText(),"Fiiller Café");
   assert.equal(await hero.locator("#fe-product-art").getAttribute("src"),"assets/filler-vitrina-hero-hd.webp");
   assert.equal(await hero.locator("#fe-title").innerText(),"Sincronizada de jamón y queso manchego");
   const stage=hero.locator("#fe-stage");
   const cdp=width<761?await ctx.newCDPSession(page):null;
   async function swipe(direction,vertical=false){
     await stage.scrollIntoViewIfNeeded();
     const b=await stage.boundingBox(), y=Math.min(700,Math.max(145,b.y+b.height/2));
     const sx=b.x+b.width*(vertical?.5:direction===1?.78:.22), dist=b.width*.56;
     const steps=Array.from({length:5},(_,i)=>({
       x:Math.round(sx+(vertical?3:-direction*dist)*(i+1)/5),
       y:Math.round(y-(vertical?100:3)*(i+1)/5)
     }));
     if(cdp){
       await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:Math.round(sx),y:Math.round(y)}]});
       for(const pt of steps)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[pt]});
       await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
     }else{
       await page.mouse.move(sx,y);await page.mouse.down();
       for(const pt of steps)await page.mouse.move(pt.x,pt.y);
       await page.mouse.up();
     }
   }
   for(const old of ["#fe-counter","#fe-prev","#fe-next"])assert.equal(await hero.locator(old).count(),0);
   await swipe(1,true);
   assert.equal(await hero.locator("#fe-title").innerText(),"Sincronizada de jamón y queso manchego");
   await swipe(1);
   assert.equal(await hero.locator("#fe-title").innerText(),"Jugo de naranja");
   const animating=await hero.locator("#fe-product-art").evaluate(el=>el.getAnimations().length);
   assert.equal(animating,width===320?0:1);
   await swipe(-1);
   assert.equal(await hero.locator("#fe-title").innerText(),"Sincronizada de jamón y queso manchego");
   await stage.focus();await stage.press("ArrowLeft");
   assert.equal(await hero.locator("#fe-title").innerText(),"Jugo de naranja");
   await hero.getByRole("button",{name:"Ver el siguiente favorito"}).click();
   assert.equal(await hero.locator("#fe-title").innerText(),"Sincronizada de jamón y queso manchego");
   const expected=["Sincronizada de jamón y queso manchego","Jugo de naranja","Sincronizada de jamón y queso manchego","Jugo de naranja"];
   for(const name of expected){
     assert.equal(await hero.locator("#fe-title").innerText(),name);
     assert.equal(await hero.locator("#fe-buy").isVisible(),true);
     await stage.press("ArrowRight");
   }
   assert.equal(await page.locator("#fiiller-pickup-strip").count(),0);
   assert.equal(await hero.locator(".fe-doodle").count(),4);
   const news=page.locator("#fiiller-news-track");
   await news.getByRole("heading",{name:"Pizzeta Hawaiana"}).waitFor();
   for(const label of ["Nuevo","En promoción","Próximamente"])assert(await news.getByText(label,{exact:true}).first().isVisible());
   assert.match(await news.locator("img").first().getAttribute("src"),/catalogo-vintage/);
   assert.equal(await page.locator("#menu-list").isVisible(),false);
   assert.equal(await page.locator("#filler-product-search").isVisible(),false);
   assert.equal(await news.getByRole("article").filter({hasText:"Pastel próximo"}).getByRole("button").count(),0);
   await page.getByRole("button",{name:"Siguiente novedad"}).click();
   await page.waitForFunction(()=>document.getElementById("fiiller-news-track").scrollLeft>5);
   const newsSection=page.locator("#novedades");
   assert.equal(await newsSection.getByText("En Fiiller Café",{exact:true}).count(),0);
   assert.equal(await newsSection.getByRole("link",{name:/Ver próximos/i}).count(),0);
   assert(await newsSection.getByRole("heading",{name:"Novedades de Fiiller"}).isVisible());
   await page.goto(origin+"/index.html#proximos");
   await page.locator("#proximos").getByRole("heading",{name:"Pastel próximo"}).waitFor();
   if(width<761){
     assert.equal(await page.locator(".fe-bottom-nav :is(a,button)").count(),5);
     await page.locator("#fe-more").click();
     assert.equal(await page.getByRole("dialog",{name:"Más de Fiiller"}).isVisible(),true);
     await page.getByRole("button",{name:"Cerrar Más"}).click();
   }
   await page.locator(".filler-nav-actions a[data-fiiller-view=menu]:visible, .fe-bottom-nav a[data-fiiller-view=menu]:visible").first().click();
   const input=page.locator("#filler-product-search");
   assert(await input.isVisible());
   assert.equal(await hero.isVisible(),false);
   assert.equal(await news.isVisible(),false);
   await page.reload();
   await input.waitFor();
   assert.equal(await hero.isVisible(),false);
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
   const checkoutPanel=page.locator("#filler-cart");
   assert.equal(await checkoutPanel.locator(".filler-checkout-steps").count(),0);
   assert.deepEqual(await checkoutPanel.locator(":scope > :is(#cart-lines,#checkout-pickup,#checkout-contact,#checkout-suggestions)").evaluateAll(nodes=>nodes.map(n=>n.id)),["cart-lines","checkout-pickup","checkout-contact","checkout-suggestions"]);
   const suggestions=checkoutPanel.locator("#checkout-suggestions");
   assert.equal(await suggestions.evaluate(el=>el.open),false);
   assert(await checkoutPanel.getByRole("link",{name:"entra a Mi Fiiller",exact:true}).isVisible());
   const action=checkoutPanel.locator("#send-order");
   const pickupSummary=checkoutPanel.locator("#filler-sticky-pickup");
   const pickupDay=checkoutPanel.getByLabel("Día",{exact:true});
   const pickupTime=checkoutPanel.getByLabel("Hora",{exact:true});
   assert.equal(await pickupSummary.textContent(),"");
   await page.clock.setFixedTime(new Date("2026-12-04T21:00:00Z")); // 15:00 en Guadalajara
   await pickupDay.selectOption("tomorrow");
   await pickupDay.selectOption("today");
   await pickupTime.selectOption({label:"15:30 h"});
   assert.equal(await pickupSummary.textContent(),"Recoges hoy a las 15:30");
   await page.clock.setFixedTime(new Date("2026-12-04T21:26:00Z"));
   await page.evaluate(()=>renderPickupTimes());
   assert.equal(await pickupSummary.textContent(),"","Una hora vencida no puede quedar en el resumen");
   assert.equal(await action.textContent(),"Elegir horario");
   await action.click();
   assert.equal(orders.length,0,"El botón de elegir horario no puede enviar el pedido");
   assert(await page.evaluate(()=>["pickup-date","pickup-time"].includes(document.activeElement.id)));
   await page.locator("#pickup-date").selectOption("tomorrow");
   assert.match(await page.locator("#pickup-help").textContent(),/Recolección de 8:00 a 16:30 h/);
   assert.equal(await page.locator("#pickup-time").inputValue(),"");
   assert.equal(await pickupSummary.textContent(),"");
   await pickupTime.selectOption({label:"12:30 h"});
   assert.equal(await pickupSummary.textContent(),"Recoges mañana a las 12:30");
   assert.equal(await checkoutPanel.locator("#filler-sticky-total").textContent(),"$37");
   const [pickupBox,totalBox]=await Promise.all([pickupSummary.boundingBox(),checkoutPanel.locator("#filler-sticky-total").boundingBox()]);
   assert(pickupBox.x+pickupBox.width<=totalBox.x,"Horario y total no deben encimarse");
   assert.equal(await action.textContent(),"Completar mis datos");
   await action.click();
   assert.equal(orders.length,0,"Completar datos tampoco puede enviar el pedido");
   assert.equal(await page.evaluate(()=>document.activeElement.id),"customer-name");
   await page.locator("#customer-name").fill("Pedido de prueba");
   await page.locator("#customer-phone").fill("0000000000");
   assert.equal(await action.textContent(),"Confirmar pedido · $37");
   if(await suggestions.isVisible()){
     await suggestions.locator("summary").click();
     assert.equal(await suggestions.evaluate(el=>el.open),true);
     assert(await suggestions.locator("button").first().isVisible());
     await suggestions.locator("summary").click();
   }
   if(process.env.FIILLER_PREVIEW_DIR&&width===390)
     await checkoutPanel.screenshot({path:path.join(process.env.FIILLER_PREVIEW_DIR,"checkout-recoleccion-390.png")});
   assert.equal(await page.locator("#pickup-date").inputValue(),"tomorrow");
   assert.match(await page.locator("#pickup-time").inputValue(),/12:30$/);
   await page.locator("#send-order").click();
   await page.waitForFunction(()=>document.querySelector("#client-status")?.textContent.includes("PRUEBA-37"));
   assert.equal(orders.length,1);
   assert.deepEqual(orders[0].p_lines,[{id:"mini-pizza-hawaiana",qty:1,extras:[]}]);
   assert.match(orders[0].p_pickup,/12:30/);
   await page.getByRole("button",{name:"Regresar al menú"}).click();
   await page.waitForFunction(()=>document.querySelector("#filler-cart")?.getAttribute("aria-hidden")==="true");
   await page.goto(origin+"/index.html#inicio");
   await hero.getByRole("button",{name:"Lo quiero · $57"}).click();
   assert.equal(await page.locator("#cart-total").textContent(),"$57");
   assert.equal(orders.length,1);
   await page.locator(".fiiller-header-bag").click();
   assert(await page.getByRole("dialog",{name:"Tu pedido"}).isVisible());
   await page.getByRole("button",{name:"Regresar al menú"}).click();
   await page.waitForFunction(()=>document.querySelector("#filler-cart")?.getAttribute("aria-hidden")==="true");
   async function refreshCatalog(){
     const got=page.waitForResponse(r=>r.url().includes("/filler_products?")&&r.request().method()==="GET");
     await page.evaluate(()=>window.dispatchEvent(new Event("online")));
     await got;
   }
   featuredStock=0;await refreshCatalog();
   await hero.getByRole("button",{name:"Lo quiero · $40"}).waitFor();
   assert.match(await hero.locator("#fe-product-art").getAttribute("src"),/jugo-naranja/);
   assert.equal(await hero.locator("#fe-swipe-hint").isVisible(),false);
   juiceStock=0;await refreshCatalog();
   await hero.getByRole("heading",{name:"Tu café, a tu hora"}).waitFor();
   assert.equal(await hero.locator("#fe-buy").isVisible(),false);
   assert.equal(await hero.locator("#fe-favorite").isVisible(),false);
   assert(await hero.getByRole("link",{name:"Ver menú",exact:true}).isVisible());
   clubStock=3;await refreshCatalog();
   await hero.getByRole("heading",{name:"Club sandwich Oroweat"}).waitFor();
   const restocked=hero.locator("#fe-product-art");
   assert.match(await restocked.getAttribute("src"),/club-sandwich-oroweat-recorte-v1/);
   assert(await restocked.evaluate(el=>el.classList.contains("fe-photo-cutout")&&!el.classList.contains("fe-photo-standard")));
   assert(await hero.locator("#fe-buy").isVisible());
   await page.evaluate(async old=>{
     const blob=await (await fetch(old)).blob();
     await window.FillerPhotos.putFile("qa-foto-actual",new File([blob],"antigua.webp",{type:"image/webp"}));
     localStorage.setItem("fillerMenu",JSON.stringify([
       {id:"qa-foto-actual",name:"Foto antigua",price:50,stock:10,cat:"Ensaladas",imageKey:"qa-foto-actual"},
       {id:"qa-sin-foto",name:"Foto antigua sin ficha",price:50,stock:10,cat:"Ensaladas",image:old}
     ]));
   },oldPhoto);
   await page.goto(origin+"/index.html#menu");await page.reload();
   await page.locator("#fiiller-catalog-skeleton").waitFor({state:"hidden"});
   const imageFor=async(name)=>{
     await page.locator("#filler-product-search").fill(name);
     const photo=page.locator("#menu-list .item-photo").first();await photo.waitFor();
     return photo.evaluate(el=>getComputedStyle(el).backgroundImage);
   };
   assert((await imageFor("Ensalada foto vigente")).includes(approvedPhoto),"la foto de catálogo debe ganar frente a IndexedDB");
   assert(!(await imageFor("Ensalada foto pendiente")).includes(oldPhoto),"un producto sin foto no debe heredar promoción ni foto local");
   assert((await imageFor("Frappé de café")).includes(approvedPhoto),"la foto de catálogo debe ganar frente a una imagen local fija");
   await page.locator("#filler-product-search").fill("Jugo de naranja");
   const juice=page.locator("#menu-list .item-photo").first();
   assert.equal(await juice.getAttribute("data-vintage-tone"),"salvia");
   assert.equal(await juice.evaluate(el=>getComputedStyle(el.parentElement).backgroundImage),"none");
   await page.locator("#filler-product-search").fill("sandwich");
   const photo=page.locator("#menu-list .item-photo[data-vintage-tone=madera]").first();
   await photo.waitFor();
   assert.match(await photo.evaluate(el=>getComputedStyle(el.parentElement).backgroundImage),/repeating-linear-gradient/);
   assert.equal(await photo.evaluate(el=>getComputedStyle(el).backgroundColor),"rgba(0, 0, 0, 0)");
   await page.getByRole("button",{name:"Elegir Sándwiches"}).click();
   const picker=page.getByRole("dialog",{name:"Elige tu sándwich"});
   for(const [name,slug] of [["De jamón","sandwich-jamon"],["De salchicha","sandwich-salchicha"],["De atún","sandwich-atun"]]){
     const thumbnail=picker.getByRole("button",{name:new RegExp(name,"i")}).locator("img");
     assert.match(await thumbnail.getAttribute("src"),new RegExp(slug+"-recorte-v1"));
     assert.equal(await thumbnail.getAttribute("data-vintage-tone"),"madera");
   }
   await picker.getByRole("button",{name:"Cancelar"}).click();
   if(width===390){
     await page.locator("#filler-product-search").fill("Café Fiiller");
     const size=page.locator("#menu-list [data-coffee-size]").first();
     await size.selectOption("fiiller-cafe-16");
     await size.evaluate(el=>{el.dataset.qaOriginal="yes";});
     const initialY=await page.evaluate(()=>window.scrollY);
     async function finishRefresh(){
       const pending=["/filler_products?","/filler_extras?"].map(path=>page.waitForResponse(r=>r.url().includes(path)&&r.request().method()==="GET"));
       await page.evaluate(()=>window.dispatchEvent(new Event("online")));
       await Promise.all((await Promise.all(pending)).map(r=>r.finished()));
       await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     }
     await finishRefresh();
     assert.equal(await size.getAttribute("data-qa-original"),"yes","Un inventario idéntico no debe reconstruir la tarjeta");
     assert.equal(await size.inputValue(),"fiiller-cafe-16","El tamaño elegido no debe saltar durante la actualización");
     assert.equal(await page.evaluate(()=>window.scrollY),initialY);
     catalogTimeout=true;await finishRefresh();
     await page.waitForFunction(()=>{
       const banner=document.querySelector("#filler-online-status");
       return !banner.hidden&&banner.textContent.includes("No pudimos verificar");
     });
     assert.equal(await page.locator("#send-order").isDisabled(),true);
     assert(await size.isVisible(),"Una falla breve no debe ocultar el menú ya cargado");
     assert.equal(await size.getAttribute("data-qa-original"),"yes");
     catalogTimeout=false;
     featuredStock=2;await finishRefresh();
     await page.waitForFunction(()=>document.querySelector("#filler-online-status").hidden);
     assert.equal(await size.inputValue(),"fiiller-cafe-16","Un cambio de existencias no debe reiniciar el tamaño elegido");
     assert.equal(await page.locator("#menu-list").evaluate(el=>el.classList.contains("fiiller-background-refresh")),true);
     assert(Math.abs((await page.evaluate(()=>window.scrollY))-initialY)<=1);
     assert.equal(orders.length,1,"Refrescar no puede enviar pedidos");
   }
   // La ruta de Favoritos es propia aun si venimos de una búsqueda activa.
   await page.goto(origin+"/index.html#favoritos");
   await page.getByRole("heading",{name:"Mis favoritos",exact:true}).waitFor();
   await page.getByRole("heading",{name:"Tus antojos, a la mano"}).waitFor();
   assert.equal(await page.getByRole("link",{name:"Entrar a Mi Fiiller"}).getAttribute("href"),"./mi-filler.html?modo=ingresar");
   for(const clutter of ["#comprar-rapido",".fiiller-highlights",".fiiller-install-footer",".fiiller-contact-footer","#inicio"])
     assert.equal(await page.locator(clutter).isVisible(),false);
   await page.getByRole("link",{name:"Explorar el menú"}).click();
   await page.locator("#filler-product-search").waitFor();
   const menuHeading=page.getByRole("heading",{name:"Menú de Fiiller",exact:true});
   await menuHeading.waitFor();
   const searchBox=page.locator("#filler-product-search");
   assert((await menuHeading.boundingBox()).y<(await searchBox.boundingBox()).y);
   assert.equal(await page.getByRole("heading",{name:"Preparados para ti",exact:true}).count(),0);
   const strip=page.locator("#fiiller-quick-categories");
   const all=strip.getByRole("button",{name:"Mostrar Todos",exact:true});
   assert.equal(await all.getAttribute("aria-pressed"),"true");
   assert.equal(await all.locator("svg").count(),1);
   const coffeeChip=strip.getByRole("button",{name:"Mostrar Café",exact:true});
   await coffeeChip.click();
   await page.getByRole("heading",{name:"Café",exact:true}).waitFor();
   assert.equal(await coffeeChip.getAttribute("aria-pressed"),"true");
   await all.click();
   await menuHeading.waitFor();
   assert.equal(await page.locator("body").getAttribute("data-fiiller-screen"),"menu");
   const outline=page.locator("#menu-list .filler-favorite-toggle[aria-pressed=false]").first();
   assert.equal(await outline.locator("svg").evaluate(el=>getComputedStyle(el).fill),"none");
   assert.equal(await outline.evaluate(el=>el.getBoundingClientRect().width),44);
   assert.equal(await outline.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(255, 248, 233)");

   if(width===390){
     await page.evaluate(()=>localStorage.setItem("filler_customer_session_v1",JSON.stringify({
       access_token:"fixture-favorite-token",user:{id:"fixture-favorite-user"}
     })));
     await page.goto(origin+"/index.html#favoritos");await page.reload();
     const card=page.locator("#menu-list .item").filter({has:page.getByRole("heading",{name:"Club sandwich Oroweat",exact:true})});
     await card.waitFor();
     await card.getByRole("button",{name:/Quitar de mis favoritos/i}).waitFor();
     assert.notEqual(await card.locator(".filler-favorite-mark").evaluate(el=>getComputedStyle(el).fill),"none");
     assert(await card.locator("[data-add]").isEnabled());
     assert.equal(await page.getByRole("link",{name:"Entrar a Mi Fiiller"}).count(),0);
     assert.equal(await page.locator("#menu-list article.item").count(),1);
   }
   assert.deepEqual(blockedWrites,[]);assert.deepEqual(errors,[]);
   console.log("PASS",width,"px · menú, buscador, existencias simuladas y pedido mock $37");
   await ctx.close();
  }
 }finally {if(browser)await browser.close();server.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;server.close();});
