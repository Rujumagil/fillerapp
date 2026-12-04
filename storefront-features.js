/* Fiiller Café · Promociones y lanzamientos reales.
 * Ningún anuncio genérico se publica sin registro vigente y artículo disponible.
 */
(()=>{
"use strict";
const endpoint="https://qwxydjotwhniahaovrff.supabase.co/rest/v1/filler_storefront_features";
const key="sb_publishable_17NekbDHp_ssL_Pf-CnqPg_v0acxqn3";
const $=id=>document.getElementById(id);
const promoSection=$("promociones"),comingSection=$("proximos"),newsSection=$("novedades");
const newsTrack=$("fiiller-news-track");
const newsControls=$("fiiller-news-controls"),previousNews=$("fiiller-news-prev"),nextNews=$("fiiller-news-next");
function syncNewsControls(){
 if(!newsTrack||!newsControls||!previousNews||!nextNews)return;
 const max=newsTrack.scrollWidth-newsTrack.clientWidth;
 newsControls.hidden=newsTrack.children.length<2||!newsTrack.clientWidth||max<8;
 previousNews.disabled=newsTrack.scrollLeft<5;
 nextNews.disabled=newsTrack.scrollLeft>=max-5;
}
function moveNews(direction){
 const first=newsTrack?.firstElementChild;
 if(!first)return;
 const gap=parseFloat(getComputedStyle(newsTrack).columnGap)||0;
 newsTrack.scrollBy({left:direction*(first.getBoundingClientRect().width+gap),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
}
previousNews?.addEventListener("click",()=>moveNews(-1));
nextNews?.addEventListener("click",()=>moveNews(1));
newsTrack?.addEventListener("scroll",syncNewsControls,{passive:true});
if(newsTrack&&typeof ResizeObserver==="function")new ResizeObserver(syncNewsControls).observe(newsTrack);

if(!promoSection||!comingSection)return;
promoSection.hidden=true;comingSection.hidden=true;
const promoLinks=[...document.querySelectorAll('a[href="#promociones"]')];
const comingLinks=[...document.querySelectorAll('a[href="#proximos"]')];
const newsLinks=[...document.querySelectorAll('a[href="#novedades"]')];
const syncLinks=()=>{
 newsLinks.forEach(link=>link.hidden=!newsSection||newsSection.hidden);
 promoLinks.forEach(link=>link.hidden=promoSection.hidden);
 comingLinks.forEach(link=>link.hidden=comingSection.hidden);
};
syncLinks();
let rows=[],loaded=false,lastSignature="";
const esc=s=>String(s??"").slice(0,200);
const safeImage=url=>typeof url==="string"&&!url.includes("\\")&&(/^(https:\/\/[^\s"'<>]+|assets\/[A-Za-z0-9_./-]+)$/.test(url));
const individualPizzaPhotos=new Map([
 ["mini-pizza-hawaiana","assets/mini-pizza-hawaiana.webp"],
 ["mini-pizza-pepperoni","assets/mini-pizza-pepperoni.webp"],
 ["mini-pizza-salchicha","assets/mini-pizza-salchicha.webp"]
]);
function isSharedPizzaPoster(url){
 if(!safeImage(url))return false;
 return url.split(/[?#]/,1)[0].endsWith("/promo-mini-pizzas-20261203.png");
}
function promoPhoto(r,product){
 const saved=safeImage(r.image_url)?r.image_url:"";
 const catalog=safeImage(product?.image)?product.image:"";
 const curated=window.FiillerVintagePhoto?.(r.product_id);
 if(r.kind==="promotion"&&curated&&(!saved||isSharedPizzaPoster(saved)))return {url:curated.url,illustrative:true};
 if(r.kind==="promotion"&&(!saved||isSharedPizzaPoster(saved))){
  const dedicated=individualPizzaPhotos.get(String(r.product_id));
  if(dedicated){
   if(catalog&&!isSharedPizzaPoster(catalog))return {url:catalog};
   return {url:dedicated,illustrative:true};
  }
 }
 return {url:saved||catalog};
}
let promoPhotos=new Map();
window.FiillerPromotionPhoto=id=>promoPhotos.get(String(id))||"";
function refreshPromoPhotos(){
 const next=new Map();
 for(const r of rows){
  if(r.kind!=="promotion"||!r.product_id)continue;
  const id=String(r.product_id);
  const {url}=promoPhoto(r,currentProducts().find(item=>String(item.id)===id));
  if(url&&!next.has(id))next.set(id,url);
 }
 if(next.size===promoPhotos.size&&[...next].every(([id,url])=>promoPhotos.get(id)===url))return;
 promoPhotos=next;
 window.dispatchEvent(new Event("fiiller:promotion-photos-updated"));
}
function make(tag,cls,content){
 const e=document.createElement(tag);
 if(cls)e.className=cls;
 if(content!==undefined)e.textContent=esc(content);
 return e;
}
const currentProducts=()=>Array.isArray(state?.menu)?state.menu:[];
function productFor(promo){
 const id=String(promo.product_id||"");
 if(!id)return null;
 const p=currentProducts().find(item=>String(item.id)===id);
 if(!p||!Number.isFinite(Number(p.price))||!Number.isFinite(Number(p.stock))||Number(p.stock)<=0)return null;
 if(window.FiillerAvailability?.isDiscontinuedProduct?.(p)||window.FiillerAvailability?.isChilaquiles?.(p))return null;
 if(typeof fiillerMenuPermitido==="function"&&!fiillerMenuPermitido(p))return null;
 return p;
}
const money=n=>new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:2}).format(Number(n));
function image(r,product,{url,illustrative}=promoPhoto(r,product)){
 if(!url)return null;
 const photo=make("img","fiiller-feature-photo");
 photo.src=url;photo.alt=(illustrative?"Imagen ilustrativa de ":"Foto de ")+esc(product?.name||r.title);
 photo.loading="lazy";photo.decoding="async";
 return photo;
}
function promoCard(r,p,featured=false){
 const card=make("article","fiiller-feature-card");
 const media=promoPhoto(r,p);
 const photo=image(r,p,media);
 if(photo){card.append(photo);card.classList.add("has-photo");}
 if(media.illustrative)card.classList.add("fiiller-illustrated-promo");
 const body=make("div","fiiller-feature-text");
 const title=make("h3","",r.title||p.name);
 const desc=make("p","",r.description||p.name);
 if(featured)body.append(make("span","fiiller-feature-tag",isNew(r)?"Nuevo":"En promoción"));
 const price=make("strong","fiiller-promo-price",money(p.price));
 body.append(title,desc);
 if(media.illustrative)body.append(make("small","fiiller-promo-photo-note","Imagen ilustrativa"));
 const add=make("button","fiiller-feature-buy",featured?"Pedir":"+ Agregar");
 add.type="button";add.setAttribute("aria-label",(featured?"Pedir "+p.name+" desde novedades":"Elegir "+p.name+" desde la promoción"));
 add.addEventListener("click",()=>{
  const fresh=productFor(r);
  if(!fresh||!window.FillerOnlineActive){
   if(typeof toast==="function")toast("Este producto ya no está disponible.");
   update();return;
  }
  // La misma ruta de menú valida extras, presentaciones, stock y precio en el checkout.
  document.dispatchEvent(new CustomEvent("fiiller:promo-product",{detail:{productId:fresh.id}}));
 });
 const footer=make("div","fiiller-feature-footer");
 footer.append(price,add);
 card.append(body,footer);
 return card;
}
function comingCard(r){
 const card=make("article","fiiller-feature-card");
 const photo=image(r,null);
 if(!photo)return null; // Fecha sin imagen no está expuesta por el esquema actual.
 card.classList.add("has-photo");
 const body=make("div","fiiller-feature-text");
 body.append(make("span","fiiller-feature-tag","Próximamente"),make("h3","",r.title),make("p","",r.description||"Conoce nuestras novedades próximamente."));
 card.append(photo,body);
 return card;
}
const isNew=r=>/\b(nuevo|nueva|novedad|lanzamiento)\b/i.test(String(r.eyebrow||"")) || /\bya lleg(?:ó|aron)(?:$|[^\p{L}])/iu.test(String(r.title||""));
function renderNews(validPromos,upcomingRows){
 if(!newsSection||!newsTrack)return;
 const cards=[];
 const types=[validPromos.find(x=>isNew(x.r)),validPromos.find(x=>!isNew(x.r))].filter(Boolean);
 for(const item of types)cards.push(promoCard(item.r,item.p,true));
 if(upcomingRows.length)cards.push(comingCard(upcomingRows[0]));
 for(const item of validPromos){
  if(cards.length===8)break;
  if(!types.includes(item))cards.push(promoCard(item.r,item.p,true));
 }
 for(const row of upcomingRows.slice(1)){
  if(cards.length===8)break;
  cards.push(comingCard(row));
 }
 newsTrack.replaceChildren(...cards);
 newsSection.hidden=cards.length===0;
 requestAnimationFrame(syncNewsControls);
}
function update(){
 if(loaded)refreshPromoPhotos();
 if(!loaded||!window.FillerOnlineActive){
  promoSection.hidden=true;comingSection.hidden=true;
  if(newsSection)newsSection.hidden=true;
  lastSignature="";
  syncLinks();return;
 }
 const validPromos=rows.filter(r=>r.kind==="promotion").map(r=>({r,p:productFor(r)})).filter(x=>x.p);
 const upcomingRows=rows.filter(r=>r.kind==="upcoming"&&safeImage(r.image_url));
 const signature=JSON.stringify({
  promos:validPromos.map(x=>[x.r.product_id,x.r.title,x.r.description,x.r.eyebrow,x.r.image_url,x.p.image,x.p.price,x.p.stock]),
  upcoming:upcomingRows.map(r=>[r.title,r.description,r.image_url])
 });
 if(signature===lastSignature)return;
 lastSignature=signature;
 const upcoming=upcomingRows.map(comingCard);
 renderNews(validPromos,upcomingRows);
 const grid=promoSection.querySelector(".fiiller-discovery-grid");
 if(grid)grid.replaceChildren(...validPromos.map(x=>promoCard(x.r,x.p)));
 promoSection.hidden=validPromos.length===0;
 const comingGrid=comingSection.querySelector(".fiiller-discovery-grid");
 const old=comingSection.querySelector(".fiiller-coming");
 if(upcoming.length){
  if(comingGrid)comingGrid.replaceChildren(...upcoming);
  else if(old){const fresh=make("div","fiiller-discovery-grid");fresh.append(...upcoming);old.replaceWith(fresh);}
  comingSection.hidden=false;
 }else comingSection.hidden=true;
 syncLinks();
}
async function load(){
 try{
  const res=await fetch(endpoint+"?select=kind,title,description,eyebrow,image_url,sort_order,product_id&is_published=eq.true&order=sort_order.asc&limit=18",{
   headers:{apikey:key,Accept:"application/json"},cache:"no-store"
  });
  if(!res.ok)throw Error("Anuncios no disponibles");
  const data=await res.json();
  rows=Array.isArray(data)?data.filter(r=>r&&typeof r.title==="string"):[];
  loaded=true;update();
 }catch{loaded=false;update();}
}
window.addEventListener("fiiller:catalog-ready",update);
load();
})();