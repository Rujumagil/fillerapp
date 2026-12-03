const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const {readFile}=require("node:fs/promises");
const http=require("node:http");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp"};
const pizzaPhoto="assets/promo-mini-pizzas-20261203.png";
const newsPhoto="assets/filler-vitrina-hero.jpg";
const product=(id,name,stock)=>({id,name,stock,category:"Pizzas",price:65,image_url:"",active:true});
const offer=(product_id,title)=>({kind:"promotion",product_id,title,description:"15 cm para recoger",image_url:pizzaPhoto});
const upcoming=(title,image_url=newsPhoto)=>({kind:"upcoming",title,description:"Pronto en Fiiller",image_url});
const scenarios={
 both:[offer("mini-pizza-hawaiana","Mini pizza hawaiana"),offer("mini-pizza-pepperoni","Pizza pepperoni"),offer("pizza-sold-out","Pizza agotada"),upcoming("Pastel de zanahoria"),upcoming("Lasaña"),upcoming("Sin foto","")],
 none:[offer("pizza-sold-out","Pizza agotada"),offer("missing","Promo sin producto"),upcoming("Sin foto","")],
 upcoming:[upcoming("Pastel de zanahoria")],
 three:[offer("mini-pizza-hawaiana","Mini pizza hawaiana"),offer("mini-pizza-pepperoni","Pizza pepperoni"),offer("mini-pizza-salchicha","Pizza salchicha")],
 custom:[{...offer("mini-pizza-hawaiana","Mini pizza hawaiana"),image_url:newsPhoto}],
 promo:[offer("mini-pizza-hawaiana","Mini pizza hawaiana")]
};
const menu=[product("mini-pizza-hawaiana","Mini pizza hawaiana 15 cm",5),product("mini-pizza-pepperoni","Mini pizza pepperoni 15 cm",5),product("pizza-sold-out","Mini pizza agotada",0),product("mini-pizza-salchicha","Mini pizza salchicha",5)];
const server=http.createServer(async (req,res)=>{
 const file=path.resolve(root,"."+new URL(req.url,"http://127.0.0.1").pathname);
 if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 try{const bytes=await readFile(file);res.writeHead(200,{"content-type":types[path.extname(file)]||"application/octet-stream"}).end(bytes);}
 catch{res.writeHead(404).end();}
});
async function main(){
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const browser=await chromium.launch();
 try{
  for(const [width,scenario] of [[320,"both"],[390,"both"],[1440,"both"],[390,"none"],[390,"promo"],[390,"upcoming"],[390,"three"],[390,"custom"]]){
   const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   const page=await ctx.newPage();page.setDefaultTimeout(7000);
   const errors=[],writes=[];
   page.on("pageerror",error=>errors.push(error.message));
   await page.route("https://qwxydjotwhniahaovrff.supabase.co/**",async route=>{
    const req=route.request();
    if(!["GET","OPTIONS"].includes(req.method())){writes.push(req.method());return route.abort();}
    const endpoint=new URL(req.url()).pathname;
    const payload=endpoint.endsWith("/filler_products")?menu:endpoint.endsWith("/filler_storefront_features")?scenarios[scenario]:[];
    await route.fulfill({json:payload,headers:{"access-control-allow-origin":"*"}});
   });
   try{
    const feed=page.waitForResponse(r=>r.url().includes("/filler_storefront_features")&&r.status()===200);
    await page.goto("http://127.0.0.1:"+server.address().port+"/index.html",{waitUntil:"load"});
    await (await feed).finished();
    await page.locator("#fiiller-catalog-skeleton").waitFor({state:"hidden"});
    const news=page.locator("#novedades"), track=page.locator("#fiiller-news-track");
    const titles=track.getByRole("heading");
    if(scenario==="none"){
     assert(await news.isHidden());
     assert(await page.locator('a[href="#novedades"]').isHidden());
    }else{
     await news.waitFor();
     assert((await news.boundingBox()).y<(await page.locator("#comprar-rapido").boundingBox()).y);
     assert(await page.locator("#comprar-rapido").isVisible());
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    }
    if(scenario==="both"){
     assert.deepEqual(await titles.allTextContents(),["Mini pizza hawaiana","Pastel de zanahoria","Lasaña"]);
     assert.equal(await track.getByText("Próximamente",{exact:true}).count(),2);
     assert.equal(await track.getByRole("button").count(),1);
     assert.match(await track.locator(".fiiller-promo-price").textContent(),/[$]65/);
     assert.deepEqual(await track.locator("img").evaluateAll(imgs=>imgs.map(img=>img.getAttribute("src"))),
      ["assets/mini-pizza-hawaiana.webp",newsPhoto,newsPhoto]);
     const footer=track.locator(".fiiller-feature-footer").first();
     const layout=await footer.evaluate(el=>{
      const p=el.querySelector("strong").getBoundingClientRect(),b=el.querySelector("button").getBoundingClientRect();
      return p.right<=b.left&&Math.abs((p.top+p.height/2)-(b.top+b.height/2))<3&&b.height>=44;
     });
     assert(layout,"El precio y Pedir deben alinearse horizontalmente, con un botón táctil");
     const promos=await page.locator("#promociones .fiiller-feature-footer").evaluateAll(footers=>footers.every(el=>{
      const p=el.querySelector("strong").getBoundingClientRect(),b=el.querySelector("button").getBoundingClientRect();
      return p.right<=b.left&&Math.abs((p.top+p.height/2)-(b.top+b.height/2))<3&&b.height>=44;
     }));
     assert(promos,"La lista Ver promos debe mantener la misma alineación y altura del botón");
     assert.equal(await track.getByText("Imagen ilustrativa").count(),1);
     assert.equal(await page.locator("#promociones .fiiller-feature-card").count(),2);
     assert.equal(await page.locator("#proximos .fiiller-feature-card").count(),2);
     assert(await news.getByRole("link",{name:/Ver promos/}).isVisible());
     assert(await news.getByRole("link",{name:/Ver próximos/}).isVisible());
     assert.equal(await track.evaluate(el=>el.scrollWidth>el.clientWidth),width<=700);
     const xs=await track.locator("article").evaluateAll(cards=>cards.map(c=>c.getBoundingClientRect().x));
     assert(xs[0]<xs[1]&&xs[1]<xs[2],"La promoción debe verse primero de izquierda a derecha");
     if(width===390&&process.env.FIILLER_NEWS_SHOT)await news.screenshot({path:process.env.FIILLER_NEWS_SHOT});
     await track.getByRole("button",{name:/Pedir Mini pizza hawaiana/}).click();
     await page.waitForFunction(()=>document.querySelector("#cart-lines").textContent.includes("Mini pizza hawaiana"));
     assert.equal(await page.locator("#cart-total").textContent(),"$65");
    }
    if(scenario==="three"){
     const variants=["hawaiana","pepperoni","salchicha"];
     await page.waitForFunction(()=>[...document.querySelectorAll("#fiiller-news-track img")].every(i=>i.complete&&i.naturalWidth>0));
     assert.deepEqual(await page.locator("#promociones img").evaluateAll(imgs=>imgs.map(img=>img.getAttribute("src"))),
      variants.map(v=>"assets/mini-pizza-"+v+".webp"));
     await page.getByRole("searchbox").fill("pizza");
     for(const v of variants){
      const photo=page.locator('#menu-list [data-fiiller-promo-photo="mini-pizza-'+v+'"]');
      assert.match(await photo.evaluate(el=>el.style.backgroundImage),new RegExp("mini-pizza-"+v+"[.]webp"));
     }
    }
    if(scenario==="custom"){
     assert.equal(await track.locator("img").getAttribute("src"),newsPhoto);
     assert.equal(await track.getByText("Imagen ilustrativa").count(),0);
    }
    if(scenario==="promo"){
     assert.deepEqual(await titles.allTextContents(),["Mini pizza hawaiana"]);
     assert(await news.locator('a[href="#proximos"]').isHidden());
    }
    if(scenario==="upcoming"){
     assert.deepEqual(await titles.allTextContents(),["Pastel de zanahoria"]);
     assert(await news.locator('a[href="#promociones"]').isHidden());
     assert.equal(await track.getByRole("button").count(),0);
    }
    assert.deepEqual(writes,[]);
    assert.deepEqual(errors,[]);
    console.log(`PASS ${width}px / ${scenario}: escaparate, disponibilidad y enlaces; cero escrituras`);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();server.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;server.close();});
