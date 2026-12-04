/* La portada lee la misma carta que el menú y usa el flujo de pedido existente. */
(()=>{
  "use strict";
  const $=id=>document.getElementById(id);
  const home=$("inicio"),buy=$("fe-buy"),image=$("fe-product-art"),favorite=$("fe-favorite");
  if(!home||!buy||!image||!favorite)return;
  // Orden de unidades entregadas, App Fiiller, corte 5 nov–4 dic de 2026.
  // Solo identificadores públicos; no se publica el número de ventas.
  const priority=["tpv010","jugo-naranja","sandwich-atun","avocado-toast","tpv013","ensalada-pollo","jugo-verde-1792010789028-489","sandwich-pollo","coctel-fruta","huevo-mexicana","tpv016","smoothie-mango","tpv029"];
  const displayPhoto=p=>{
    const curated=window.FiillerVintagePhoto?.(p?.id)?.url;
    if(curated)return curated;
    const src=p?.image;
    return typeof src==="string"&&!src.includes("\\")&&/^(https:\/\/[^\s"'<>]+|(?:\.\/)?assets\/[A-Za-z0-9_./-]+)$/.test(src)?src:"";
  };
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
    products=window.FillerOnlineActive?priority.map(id=>menu.find(p=>p.id===id)).filter(p=>p&&available(p)&&displayPhoto(p)).slice(0,5): [];
    const p=products.find(x=>x.id===selectedId)||products[0];
    selectedId=p?.id||"";
    const next=JSON.stringify([p?.id,p?.name,p?.price,p?.description,products.length,window.FiillerFavoriteIds?.get().has(selectedId)]);
    if(next===signature)return;
    signature=next;
    $("fe-title").textContent=p?.name||"Tu café, a tu hora";
    $("fe-description").textContent=String(p?.description||"").trim()||(p?"Elige algo fresco para tu próxima recogida.":"Explora el menú y elige cuándo recoger.");
    const visual=Boolean(p&&window.FiillerVintagePhoto?.(p.id));
    const src=displayPhoto(p)||"assets/hero-cafe-croissant.webp";
    $("fe-kicker").textContent=p?"Los más vendidos":"Fiiller Café";
    $("fe-ranking-note").hidden=!p;
    if(image.getAttribute("src")!==src)image.src=src;
    image.alt=p?String(p.name):"Café caliente con croissant de jamón";
    image.classList.toggle("fe-breakfast-fallback",!p);
    image.classList.toggle("fe-photo-standard",Boolean(p&&!visual));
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
  const more=$("fe-more-dialog");
  $("fe-more").addEventListener("click",()=>more.showModal());
  $("fe-more-pickup").addEventListener("click",()=>{
    more.close();
    window.openFillerCart?.();
    requestAnimationFrame(()=>$("pickup-date")?.focus());
  });
  for(const event of ["fiiller:catalog-ready","fiiller:menu-rendered","fiiller:favorites-updated","pageshow"])window.addEventListener(event,refresh);
  refresh();
})();
