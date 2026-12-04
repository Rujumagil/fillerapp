/* Verifica ambas vistas desde el HTML real; nunca usa una cuenta ni pedidos reales. */
const assert=require("node:assert/strict"),fs=require("node:fs"),http=require("node:http"),path=require("node:path");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,"..");
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".webp":"image/webp",".json":"application/json"};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,"."+new URL(req.url,"http://127.0.0.1").pathname);
 if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
 fs.readFile(file,(err,data)=>{res.writeHead(err?404:200,{"content-type":types[path.extname(file)]||"application/octet-stream"});res.end(err?"Not found":data);});
});
const user={id:"fixture-fiiller-12",email:"ana@example.test",app_metadata:{},user_metadata:{filler_display_name:"Ana Prueba"}};
const token="fixture-only-token",tracking="a1c1f4f8-05ad-4b3d-b198-ad12470ba95c";
const product={id:"jugo-naranja",name:"Jugo de naranja",price:40,stock:4,active:true,category:"Bebidas frías"};
async function main(){
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const origin="http://127.0.0.1:"+server.address().port;
 const browser=await chromium.launch();
 try{
 for(const width of [320,390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await ctx.newPage(),unexpected=[],errors=[],seen=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.route("**/*",async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===origin)return route.continue();
   if(url.hostname!=="qwxydjotwhniahaovrff.supabase.co")return route.abort();
   const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,OPTIONS"};
   if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
   seen.push(url.pathname);
   let data=[];
   if(req.method()==="POST"&&url.pathname.endsWith("/token")){
    data={user,access_token:token,refresh_token:"fixture-refresh",expires_in:3600};
   }else if(req.method()==="POST"&&url.pathname.endsWith("/logout")){
    data={};
   }else if(req.method()!=="GET"){
    unexpected.push(url.pathname);return route.abort();
   }else if(url.pathname.endsWith("/auth/v1/user"))data=user;
   else if(url.pathname.endsWith("/filler_customers"))data=[{user_id:user.id,full_name:"Ana Prueba",phone:"",promotions_opt_in:false}];
   else if(url.pathname.endsWith("/filler_products"))data=[product];
   else if(url.pathname.endsWith("/filler_customer_favorites"))data=[{product_id:product.id}];
   else if(url.pathname.endsWith("/filler_orders"))data=[{id:"order-fixture",public_code:"FF-DEMO",tracking_token:tracking,created_at:new Date().toISOString(),pickup:"2026-12-05 12:00",status:"Nuevo",total:40,filler_order_items:[{product_id:product.id,name:product.name,qty:1,price:40}]}];
   return route.fulfill({json:data,headers});
  });
  await page.goto(origin+"/mi-filler.html");
  await page.locator("#login").waitFor();
  assert.equal(await page.locator("#register").isVisible(),false);
  assert.equal(await page.locator("#fiiller-message-alerts").isVisible(),false);
  assert(!seen.some(path=>/support|filler_orders/.test(path)));
  assert.equal(await page.getByRole("link",{name:"Pedir sin cuenta"}).getAttribute("href"),"./index.html#menu");
  const bottom=page.getByRole("navigation",{name:"Navegación principal"});
  assert.equal(await bottom.isVisible(),width<=760);
  if(width<=760){
    assert.deepEqual(await bottom.locator("a,button").allTextContents(),["Inicio","Favoritos","Menú","Cuenta","Más"]);
    assert.equal(await bottom.getByRole("link",{name:"Cuenta"}).getAttribute("aria-current"),"page");
    for(const [label,href] of [["Inicio","./index.html#inicio"],["Favoritos","./index.html#favoritos"],["Menú","./index.html#menu"]])
      assert.equal(await bottom.getByRole("link",{name:label,exact:true}).getAttribute("href"),href);
    await bottom.getByRole("button",{name:"Más",exact:true}).click();
    const more=page.getByRole("dialog",{name:"Más de Fiiller"});
    await more.waitFor();
    assert.equal(await more.getByRole("link",{name:"Cambiar horario de recolección"}).getAttribute("href"),"./index.html#carrito");
    await more.getByRole("button",{name:"Cerrar Más"}).click();
    await page.locator("#login input[name=email]").focus();
    assert.equal(await bottom.isVisible(),false);
    await page.locator("#login input[name=email]").blur();
    await bottom.waitFor();
  }

  assert.equal(await page.locator("main img[alt='Fiiller Café']:visible").count(),0);
  await page.locator("#tab-register").click();
  assert.equal(await page.locator("#tab-register").getAttribute("aria-pressed"),"true");
  assert.equal(await page.locator("#register input[name=promotions]").isChecked(),false);
  assert.equal(await page.locator("#register input[name=privacy]").getAttribute("required"),"");
  await page.locator("#tab-login").click();
  await page.locator("#forgot-link").click();
  await page.getByRole("heading",{name:"Recuperar contraseña"}).waitFor();
  await page.locator("#back-login").click();
  if(process.env.FIILLER_ACCOUNT_SCREENSHOTS&&width===390)await page.screenshot({path:"/tmp/mi-fiiller-invitado.png"});
  await page.locator("#login input[name=email]").fill(user.email);
  await page.locator("#login input[name=password]").fill("UnicamentePrueba1");
  await page.locator("#login button[type=submit]").click();
  await page.locator("#member").waitFor();
  if(width<=760){
    await bottom.waitFor();
    assert.equal(await page.locator("#mi-v2-nav").evaluate(el=>getComputedStyle(el).position),"static");
  }

  assert.equal(await page.locator("#visitor").isVisible(),false);
  assert.equal(await page.locator("#fiiller-message-alerts").isVisible(),false);
  const primary=page.locator("#mi-v2-home .quick-grid button");
  assert.equal(await primary.count(),2);
  assert.match(await primary.nth(0).innerText(),/^Mis pedidos/);
  assert.match(await primary.nth(1).innerText(),/^Mis favoritos/);
  assert.equal(await page.locator("#mi-v2-home").getByRole("link",{name:/Mensajes/}).getAttribute("href"),"./atencion.html");
  if(process.env.FIILLER_ACCOUNT_SCREENSHOTS&&width===390)await page.screenshot({path:"/tmp/mi-fiiller-cuenta.png"});
  await primary.nth(0).click();
  assert.equal(await page.getByRole("link",{name:/Seguir mi último pedido/}).getAttribute("href"),"./pedido.html#token="+tracking);
  await page.locator("#mi-v2-nav [data-mi-view=favoritos]").click();
  await page.locator("#member-favorites-list").getByText(product.name,{exact:true}).waitFor();
  await page.locator("#mi-v2-nav [data-mi-view=cuenta]").click();
  await page.getByRole("heading",{name:"Preferencias",exact:true}).waitFor();
  assert(await page.getByRole("heading",{name:"Avisos de mis pedidos",exact:true}).isVisible());
  await page.getByRole("button",{name:"Recibir avisos de mensajes",exact:true}).waitFor();
  assert.equal(await page.getByText("Push con app cerrada",{exact:false}).count(),0);
  assert.equal(await page.locator("#mi-support-settings #fiiller-message-alerts").count(),1);
  await page.getByRole("button",{name:"Cerrar sesión"}).click();
  await page.locator("#login").waitFor();
  assert.equal(await page.locator("#fiiller-message-alerts").isVisible(),false);
  await page.goto(origin+"/mi-filler.html?modo=registro");
  await page.locator("#register").waitFor();
  assert.equal(await page.locator("#login").isVisible(),false);
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  console.log("PASS",width,"px · invitado, registro, recuperación, cuenta, pedidos, favoritos y preferencias");
  await ctx.close();
 }
 }finally{await browser.close();server.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1});
