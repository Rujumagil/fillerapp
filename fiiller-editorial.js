/* La portada lee la misma carta que el menú y usa el flujo de pedido existente. */
(()=>{
  "use strict";
  const $=id=>document.getElementById(id);
  const home=$("inicio"),buy=$("fe-buy"),image=$("fe-product-art"),favorite=$("fe-favorite");
  if(!home||!buy||!image||!favorite)return;
  const priority=["smoothie-mango","jugo-naranja","tpv029","frappe-oreo"];
  const price=new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:2,minimumFractionDigits:0});
  let selectedId="",products=[],signature="";
  const visibleProducts=()=>Array.isArray(state?.menu)?state.menu:[];
  function available(p){
    const reserved=Object.entries(state.cart||{}).reduce((sum,[key,qty])=>sum+(key.split("::")[0]===p.id?Number(qty)||0:0),0);
    return p.active!==false&&Number(p.stock)>reserved&&p.price!==""&&p.price!=null&&Number.isFinite(Number(p.price))&&Number(p.price)>=0
      &&(typeof fiillerMenuPermitido!=="function"||fiillerMenuPermitido(p));
  }
  function refresh(){
    const menu=visibleProducts();
    products=window.FillerOnlineActive?priority.map(id=>menu.find(p=>p.id===id)).filter(p=>p&&available(p)&&window.FiillerVintagePhoto?.(p.id)): [];
    const p=products.find(x=>x.id===selectedId)||products[0];
    selectedId=p?.id||"";
    const next=JSON.stringify([p?.id,p?.name,p?.price,p?.description,products.length,window.FiillerFavoriteIds?.get().has(selectedId)]);
    if(next===signature)return;
    signature=next;
    $("fe-title").textContent=p?.name||"Tu café, a tu hora";
    $("fe-description").textContent=String(p?.description||"").trim()||(p?"Elige algo fresco para tu próxima recogida.":"Explora el menú y elige cuándo recoger.");
    const visual=p&&window.FiillerVintagePhoto?.(p.id);
    const src=visual?.url||"assets/hero-cafe-croissant.webp";
    if(image.getAttribute("src")!==src)image.src=src;
    image.alt=p?String(p.name):"Café caliente con croissant de jamón";
    image.classList.toggle("fe-breakfast-fallback",!p);
    buy.hidden=!p;
    $("fe-fallback").hidden=Boolean(p);
    if(p)buy.textContent="Lo quiero · "+price.format(p.price);
    favorite.hidden=!p;
    const liked=Boolean(p&&window.FiillerFavoriteIds?.get().has(p.id));
    favorite.setAttribute("aria-pressed",String(liked));
    favorite.setAttribute("aria-label",liked?"Quitar de Favoritos":"Guardar en Favoritos");
    home.querySelector(".fe-switcher").hidden=products.length<2;
    $("fe-counter").textContent=p?(products.indexOf(p)+1)+" de "+products.length:"";
  }
  function step(delta){
    if(products.length<2)return;
    const i=products.findIndex(p=>p.id===selectedId);
    selectedId=products[(i+delta+products.length)%products.length].id;
    refresh();
  }
  buy.addEventListener("click",()=>{
    const before=selectedId;refresh();
    if(!before||before!==selectedId){if(typeof toast==="function")toast("La recomendación cambió. Revisa antes de pedir.");return;}
    document.dispatchEvent(new CustomEvent("fiiller:promo-product",{detail:{productId:before}}));
  });
  favorite.addEventListener("click",()=>{if(selectedId)window.FiillerFavoriteIds?.toggle(selectedId,favorite);});
  $("fe-prev").addEventListener("click",()=>step(-1));
  $("fe-next").addEventListener("click",()=>step(1));
  document.querySelectorAll("[data-fiiller-edition]").forEach(b=>b.addEventListener("click",()=>{
    const input=$("filler-product-search");if(!input)return;
    input.value="";
    input.dispatchEvent(new Event("input",{bubbles:true}));
    if(b.dataset.fiillerEdition==="drinks"){
      state.category="Bebidas frías";
      window.FiillerAppExperience?.setView("category");
    }else{
      window.FiillerAppExperience?.setView("menu");
      input.value="pizz";
      input.dispatchEvent(new Event("input",{bubbles:true}));
    }
  }));
  const more=$("fe-more-dialog");
  $("fe-more").addEventListener("click",()=>more.showModal());
  $("fe-more-pickup").addEventListener("click",()=>{
    more.close();
    const target=$("fiiller-pickup-preview-time");
    if(!target?.disabled)target?.focus();else $("fiiller-pickup-strip")?.querySelector("[data-fiiller-pickup-day=tomorrow]")?.focus();
  });
  for(const event of ["fiiller:catalog-ready","fiiller:menu-rendered","fiiller:favorites-updated","pageshow"])window.addEventListener(event,refresh);
  refresh();
})();
