/* Fiiller Café · Compra rápida v1.
 * Aprovecha catálogo, extras, carrito y checkout oficiales. No crea pedidos ni cambia precios.
 */
(()=>{
"use strict";
const $=id=>document.getElementById(id);
const search=$("filler-product-search"),clear=$("filler-clear-search"),categories=$("fiiller-quick-categories");
const status=$("fiiller-shop-search-status");
const menu=$("menu-list"),cart=$("filler-cart"),cartLines=$("cart-lines");
if(!search||!clear||!categories||!menu||!cart||!cartLines)return;
const clean=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es-MX").trim();
const unit=n=>Number(n).toLocaleString("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:2});
let lastCategories="",syncing=false;
const currentProducts=()=>Array.isArray(state?.menu)?state.menu:[];
const allowed=p=>{
 if(!p||!Number.isFinite(Number(p.stock))||Number(p.stock)<=0)return false;
 if(typeof fiillerMenuPermitido==="function"&&!fiillerMenuPermitido(p))return false;
 if(window.FiillerAvailability?.isChickenProduct?.(p))return false;
 // Las recomendaciones no reactivan campañas ni productos temporalmente retirados.
 const name=clean(p.name),cat=clean(p.cat||p.category);
 if(/chilaquiles|\btortas?\b|\blonches?\b/.test(name+" "+cat))return false;
 return Number.isFinite(Number(p.price))&&Number(p.price)>=0;
};
const categoryLabels=[
 {label:"Desayunos",value:"De la plancha"},
 {label:"Sándwiches",value:"Sándwiches y más"},
 {label:"Café",value:"Bebidas calientes"},
 {label:"Bebidas preparadas",value:"Bebidas frías"},
 {label:"Ensaladas",value:"Ensaladas"},
 {label:"Fruta y bowls",value:"Frutas y bowls"},
 {label:"Panadería",value:"Panadería"},
 {label:"Repostería",value:"Galletas y repostería"},
 {label:"Bebidas embotelladas",value:"Bebidas embotelladas"},
 {label:"Botanas y dulces",value:"Botanas y dulces"}
];
function availableCategories(){
 const types=new Set(currentProducts().filter(allowed).map(x=>String(x.cat||"")));
 return [{label:"Todos",value:"Todos"},...categoryLabels.filter(x=>types.has(x.value))];
}
const categoryStrokes={
 "Todos":"M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
 "De la plancha":"M15 15l5 5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM11 10a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0Z",
 "Sándwiches y más":"M3 17l8-11a1 1 0 0 1 1.5-.2L21 12v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Zm0-1h17M8 13h6",
 "Bebidas calientes":"M4 8h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Zm12 1h2a2 2 0 0 1 0 4h-2M3 20h16M8 5V3m4 2V3",
 "Bebidas frías":"M6 7h12l-1.5 13h-9L6 7Zm6 0 2-4h4M7 11h10",
 "Ensaladas":"M3 12h18a8.5 8.5 0 0 1-8.5 8h-1A8.5 8.5 0 0 1 3 12Zm3-1c0-4 5-6 6-2m2 2c-1-4 2-6 5-6 0 3-1 5-3 6",
 "Frutas y bowls":"M5 13h14a6.5 6.5 0 0 1-6.5 7h-1A6.5 6.5 0 0 1 5 13Zm3-2a2 2 0 0 1 4 0m1 0a2 2 0 0 1 4 0m-5-2c0-3 2-5 5-5",
 "Panadería":"M3 12c4-5 8-7 11-6s6 4 7 8l-4 3-3-2-4 1-3-2-4 1Zm7 4-1-5m5 4 1-5",
 "Galletas y repostería":"M19 11a7.5 7.5 0 1 1-8-7.5 3 3 0 0 0 4 3.5 3.4 3.4 0 0 0 4 4ZM8 11h.1M9 15h.1M14 14h.1",
 "Bebidas embotelladas":"M10 3h4v4l2 3v9a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-9l2-3Zm-2 9h8m-8 4h8",
 "Botanas y dulces":"M8 9h8v6H8zM8 10 4 7v10l4-3m8-4 4-3v10l-4-3"
};
function categoryIcon(value){
 const ns="http://www.w3.org/2000/svg",icon=document.createElementNS(ns,"svg"),line=document.createElementNS(ns,"path");
 icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("class","fiiller-cat-icon");
 icon.setAttribute("aria-hidden","true");icon.setAttribute("focusable","false");
 line.setAttribute("d",categoryStrokes[value]||categoryStrokes.Todos);icon.append(line);
 return icon;
}
function drawCategories(){
 const available=availableCategories();
 const signature=available.map(x=>x.value).join("|");
 if(lastCategories!==signature){
  categories.replaceChildren(...available.map(category=>{
   const button=document.createElement("button");
   button.type="button";button.dataset.quickCategory=category.value;
   const symbol=categoryIcon(category.value);
   const text=document.createElement("span");text.className="fiiller-cat-name";text.textContent=category.label;
   button.append(symbol,text);
   button.setAttribute("aria-label","Mostrar "+category.label);
   button.setAttribute("aria-pressed","false");
   return button;
  }));
  lastCategories=signature;
 }
 categories.querySelectorAll("[data-quick-category]").forEach(button=>
  button.setAttribute("aria-pressed",String(state.category===button.dataset.quickCategory))
 );
}
function updateSearchStatus(){
 const query=search.value.trim();
 const count=menu.querySelectorAll(".item").length;
 const loading=!window.FillerOnlineActive;
 status.textContent=loading?"Verificando el menú disponible…":
   query?(count?count+(count===1?" opción":" opciones")+" para «"+query.slice(0,40)+"».":"No encontramos ese producto. Prueba otra palabra o categoría."):
   state.category==="Todos"?"Elige una categoría o busca por nombre para pedir más rápido.":
   "Mostrando "+state.category+". Selecciona un producto para personalizarlo.";
}
function gotoMenu(){
 const section=$("pedido")||menu;
 section.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});
}
categories.addEventListener("click",e=>{
 const chip=e.target.closest("[data-quick-category]");
 if(!chip)return;
 const cat=chip.dataset.quickCategory;
 if(!availableCategories().some(c=>c.value===cat))return;
 if(search.value){
  search.value="";
  search.dispatchEvent(new Event("input",{bubbles:true}));
 }
 state.category=cat;
 window.FiillerAppExperience?.setView(cat==="Todos"?"menu":"category",{scroll:false,renderNow:false});
 render();
});
search.addEventListener("input",()=>{
 // El buscador explora todo el menú, no únicamente la categoría previa.
 if(search.value.trim()){
   state.category="Todos";
   window.FiillerAppExperience?.setView("menu",{scroll:false,renderNow:false});
   renderMenu();
 }
 drawCategories();updateSearchStatus();
});
search.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();gotoMenu();}});
clear.addEventListener("click",()=>{updateSearchStatus();drawCategories();});

const note=document.createElement("div");
note.className="fiiller-empty-cart-note";
const title=document.createElement("strong");
title.textContent="Tu próximo antojo empieza en el menú";
const explanation=document.createElement("span");
explanation.textContent="Agrega un producto para elegir la hora de recolección y confirmar tus datos.";
const link=document.createElement("a");
link.href="#comprar-rapido";link.textContent="Explorar el menú";
link.addEventListener("click",event=>{
 event.preventDefault();
 window.closeFillerCart?.(true);
});
note.append(title,explanation,link);
cartLines.after(note);

const upsell=document.createElement("section");
upsell.className="fiiller-cart-upsell";upsell.hidden=true;
upsell.setAttribute("aria-label","Productos para complementar tu pedido");
cartLines.after(upsell);
function currentCart(){
 const lines=typeof cartItems==="function"?cartItems():[];
 return Array.isArray(lines)?lines:[];
}
function suggestions(){
 if(!window.FillerOnlineActive)return [];
 const cartProducts=currentCart();
 if(!cartProducts.length)return [];
 const priority=window.FiillerMenuPriority;
 const isRetail=p=>priority?.isComplementProduct(p)===true;
 const chosen=new Set(cartProducts.map(p=>String(p.id)));
 const preparedInCart=cartProducts.some(p=>!isRetail(p));
 const hasPreparedDrink=cartProducts.some(p=>!isRetail(p)&&
   /bebidas calientes|bebidas frias|frapp|cafe|chocolate|jugo/.test(clean((p.cat||"")+" "+p.name)));
 const preferred=hasPreparedDrink
   ? ["Panadería","De la plancha","Sándwiches y más","Frutas y bowls","Ensaladas","Galletas y repostería"]
   : ["Bebidas calientes","Bebidas frías","De la plancha","Sándwiches y más","Panadería","Frutas y bowls"];
 const available=currentProducts().filter(p=>allowed(p)&&!chosen.has(String(p.id)));
 const prepared=available.filter(p=>!isRetail(p));
 const retail=available.filter(isRetail);
 const compare=(a,b)=>{
  const rank=p=>{const i=preferred.indexOf(p.cat);return i<0?999:i;};
  return rank(a)-rank(b)||String(a.name).localeCompare(String(b.name),"es");
 };
 prepared.sort(compare);
 retail.sort((a,b)=>String(a.name).localeCompare(String(b.name),"es"));
 // Evita dos tamaños del mismo café como sugerencias repetidas.
 const distinctFamilies=(arr,max)=>{
  const seen=new Set(),out=[];
  for(const item of arr){
   const family=clean(item.cat||"otros");
   if(seen.has(family))continue;
   seen.add(family);out.push(item);
   if(out.length===max)break;
  }
  return out;
 };
 // Primero un preparado y después, si aplica, un complemento empaquetado.
 if(preparedInCart){
  const first=distinctFamilies(prepared,1),second=retail.slice(0,1);
  return second.length?[...first,...second].slice(0,2):distinctFamilies(prepared,2);
 }
 // Si solo hay artículos empaquetados, priorizar opciones preparadas distintas.
 return distinctFamilies(prepared,2);
}

function drawSuggestions(){
 const offers=suggestions();
 upsell.hidden=offers.length===0;
 upsell.replaceChildren();
 if(!offers.length)return;
 const heading=document.createElement("h3");
 heading.textContent=currentCart().some(p=>window.FiillerMenuPriority?.isComplementProduct(p)!==true)
  ? "¿Le agregamos algo para acompañar?" : "¿Qué te preparamos para acompañarlo?";
 const subtitle=document.createElement("p");
 subtitle.textContent="Una opción preparada para acompañar tu pedido.";
 upsell.append(heading,subtitle);
 for(const p of offers){
  const row=document.createElement("div");row.className="fiiller-cart-upsell-item";
  const details=document.createElement("span");
  const label=document.createElement("strong");label.textContent=String(p.name||"Producto");
  const price=document.createElement("small");price.textContent=unit(p.price)+" · "+String(p.cat||"");
  details.append(label,price);
  const add=document.createElement("button");add.type="button";add.textContent="+ Añadir";
  add.setAttribute("aria-label","Añadir "+p.name+" a mi pedido");
  add.addEventListener("click",()=>{
   if(!window.FillerOnlineActive){toast("Estamos comprobando el menú. Intenta nuevamente.");return;}
   const fresh=currentProducts().find(item=>String(item.id)===String(p.id));
   if(!allowed(fresh)){toast("Este producto ya no está disponible.");drawSuggestions();return;}
   // Misma ruta que utiliza el catálogo: respeta extras, tamaño y validación de existencias.
   addToCart(fresh.id);
  });
  row.append(details,add);upsell.append(row);
 }
}
if(typeof renderCart==="function"){
 const original=renderCart;
 renderCart=function(...args){
  const result=original.apply(this,args);
  drawSuggestions();
  return result;
 };
}
if(typeof render==="function"){
 const original=render;
 render=function(...args){
  const result=original.apply(this,args);
  drawCategories();
  updateSearchStatus();
  return result;
 };
}
drawCategories();
updateSearchStatus();
drawSuggestions();
})();
