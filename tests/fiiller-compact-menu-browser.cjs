const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const promoPhoto = "assets/promo-mini-pizzas-20261203.png";
const catalogPhoto = "assets/filler-vitrina-hero.jpg";
const types = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".png":"image/png", ".jpg":"image/jpeg", ".webp":"image/webp" };
const row = (id,name,price,stock,category="Pizzas",image_url="") => ({id,name,price,stock,category,image_url,active:true});
const menu = [
  row("pizza-hawaiana","Mini pizza hawaiana · 15 cm",65,5),
  row("pizza-pepperoni","Mini pizza de pepperoni · 15 cm",65,5,"Pizzas",catalogPhoto),
  row("pizza-salchicha","Mini pizza de salchicha · 15 cm",65,0),
  row("fiiller-cafe-8","Café Fiiller 8 oz",29,5,"Bebidas calientes",catalogPhoto),
  row("fiiller-cafe-12","Café Fiiller 12 oz",31,5,"Bebidas calientes"),
  row("fiiller-cafe-16","Café Fiiller 16 oz",38,5,"Bebidas calientes")
];
const promo = id => ({kind:"promotion",title:"Promoción "+id,product_id:id,image_url:promoPhoto});
const server = http.createServer((req,res)=>{
  const file=path.resolve(root,"."+new URL(req.url,"http://localhost").pathname);
  if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
  fs.readFile(file,(error,data)=>{
    res.writeHead(error?404:200,{"content-type":types[path.extname(file)]||"application/octet-stream"});
    res.end(error?"Not found":data);
  });
});
async function test(){
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const browser=await chromium.launch();
  try{
    for(const width of [320,390,1440]){
      const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
      const page=await context.newPage();
      page.setDefaultTimeout(7000);
      const errors=[], writes=[];
      page.on("pageerror",error=>errors.push(error.message));
      let release;
      const delay=new Promise(resolve=>{release=resolve;});
      await page.route("https://qwxydjotwhniahaovrff.supabase.co/**",async route=>{
        const req=route.request();
        if(!["GET","OPTIONS"].includes(req.method())){writes.push(req.method());return route.abort();}
        const pathname=new URL(req.url()).pathname;
        let data=[];
        if(pathname.endsWith("/filler_products"))data=menu;
        if(pathname.endsWith("/filler_extras"))data=[{id:"fiiller-leche-entera",name:"Leche entera",price:15,enabled:true}];
        if(pathname.endsWith("/filler_storefront_features")){await delay;data=[promo("pizza-hawaiana"),promo("pizza-pepperoni"),{...promo("pizza-salchicha"),kind:"upcoming"}];}
        return route.fulfill({json:data,headers:{"access-control-allow-origin":"*"}});
      });
      try{
        await page.goto("http://127.0.0.1:"+server.address().port+"/index.html",{waitUntil:"domcontentloaded"});
        const host=page.locator("#menu-list");
        await page.locator("#fiiller-catalog-skeleton").waitFor({state:"hidden"});
        await host.locator("[data-fiiller-slider]").first().waitFor();
        const input=page.locator("#filler-product-search");
        await input.fill("pizza");
        const track=host.locator(".fiiller-compact-list .filler-family-track");
        await track.waitFor({timeout:4000});
        assert.equal(await host.locator("[data-fiiller-slider]").count(),0);
        assert.equal(await track.locator(".item").count(),3);
        const card=name=>track.locator(".item").filter({has:page.getByRole("heading",{name})});
        const hawaii=card(/hawaiana/),pepperoni=card(/pepperoni/),soldOut=card(/salchicha/);
        const hawaiiPhoto=hawaii.locator(".item-photo");
        assert.equal(await hawaiiPhoto.getAttribute("data-has-photo"),"false");
        release();
        await page.waitForFunction(()=>document.querySelector('.item-photo[data-fiiller-promo-photo="pizza-hawaiana"]')?.dataset.hasPhoto==="true");
        assert.match(await hawaiiPhoto.evaluate(el=>getComputedStyle(el).backgroundImage),/promo-mini-pizzas/);
        assert.match(await pepperoni.locator(".item-photo").evaluate(el=>getComputedStyle(el).backgroundImage),/filler-vitrina-hero/);
        assert.equal(await soldOut.locator(".item-photo").getAttribute("data-has-photo"),"false");
        assert(await soldOut.getByRole("button",{name:/Agotado/}).isDisabled());
        assert(await soldOut.getByText("Agotado temporalmente").isVisible());
        const price=await hawaii.locator(".price").boundingBox();
        const button=hawaii.getByRole("button",{name:/Agregar.*hawaiana/});
        const action=await button.boundingBox(), box=await hawaii.boundingBox();
        assert.equal(await hawaii.locator(".price").textContent(),"$65");
        assert(action.height>=44 && price.x<action.x && Math.abs((price.y+price.height/2)-(action.y+action.height/2))<5);
        assert(box.height<152,"La tarjeta de pizza debe ser compacta");
        assert.equal(await track.evaluate(el=>el.scrollWidth>el.clientWidth),false);
        const photoPath = process.env.FIILLER_QA_SHOT;
        if(width===390 && photoPath) await track.screenshot({path:photoPath});
        await button.click();
        const cart=page.locator("#cart-lines");
        assert.match(await cart.textContent(),/hawaiana.*[$]65/s);
        assert.equal(await cart.locator("img").getAttribute("src"),promoPhoto);
        await input.fill("café fiiller");
        const coffee=track.locator(".item");
        const select=coffee.getByRole("combobox",{name:"Tamaño de Café Fiiller"});
        await select.selectOption("fiiller-cafe-16");
        assert.equal(await coffee.locator(".price").textContent(),"$38");
        await coffee.getByRole("button",{name:"Elegir Café Fiiller"}).click();
        const extras=page.locator("#filler-extras-modal");
        await extras.waitFor({state:"visible"});
        await extras.locator("#fx-yes").click();
        await extras.locator('[data-extra="fiiller-leche-entera"]').check();
        await extras.locator("#fx-confirm").click();
        assert.match(await cart.textContent(),/16 oz.*Leche entera.*[$]53/s);
        await input.fill("");
        await page.locator('[data-quick-category="Todos"]').click();
        await page.locator("#fiiller-view-all").click();
        await track.waitFor();
        assert.equal(await page.locator("#fiiller-catalog-heading").textContent(),"Menú de preparados");
        await page.getByRole("button",{name:"Mostrar Café",exact:true}).click();
        assert.equal(await track.locator(".item").count(),1);
        assert.equal(await page.locator("#fiiller-catalog-heading").textContent(),"Café");
        assert.match(await page.locator("#promociones .fiiller-feature-card").first().locator("img").getAttribute("src"),/promo-mini-pizzas/);
        assert.deepEqual(writes,[]);
        assert.deepEqual(errors,[]);
        console.log(`PASS ${width}px: destacados, lista, fotos por SKU, agotados, café con extras y carrito; cero escrituras`);
      }finally{release();await context.close();}
    }
  }finally{await browser.close();server.close();}
}
test().catch(error=>{console.error(error);process.exitCode=1;server.close();});
