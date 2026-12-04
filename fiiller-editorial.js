/* La portada lee la misma carta que el menú y usa el flujo de pedido existente. */
(()=>{
  "use strict";
  const $=id=>document.getElementById(id);
  const home=$("inicio"),buy=$("fe-buy"),image=$("fe-product-art"),favorite=$("fe-favorite");
  const carousel=$("fe-carousel"),stage=$("fe-stage"),hint=$("fe-swipe-hint"),announcement=$("fe-carousel-status");
  if(!home||!buy||!image||!favorite||!carousel||!stage||!hint||!announcement)return;
  const reduceMotion=matchMedia("(prefers-reduced-motion: reduce)");
  let gesture=null,photoAnimation;
  // Selección editorial: incluye clásicos pausados, solo para mostrar.
  // Precio, disponibilidad y pedidos siempre vienen del catálogo en vivo.
  const photoBase="https://qwxydjotwhniahaovrff.supabase.co/storage/v1/object/public/filler-product-images/productos/";
  const picks=[
    ["tpv010","Sincronizada de jamón y queso manchego","tpv010-1793118638046-ezc9dg.jpg"],
    ["club-sandwich","Club sandwich Oroweat","club-sandwich-1793118007016-9um1fg.jpg"],
    ["verdes-sencillos","Chilaquiles Verdes sencillos","verdes-sencillos-1793117654439-31wcga.jpg"],
    ["tpv021","Cuernito de jamón y queso","tpv021-1793118058857-1jkn7o.jpg"],
    ["jugo-verde-1792010789028-489","Jugo Verde","jugo-verde-1792010789028-489-1793374076374-nbqact.jpg"],
    ["molletes-con-tocino-1792010418029-535","Molletes con tocino","assets/catalogo-recortes/molletes-con-tocino-v1.webp"],
    ["ensalada-pollo","Ensalada de pollo","ensalada-pollo-1793117794214-wdegco.jpg"],
    ["jugo-naranja","Jugo de naranja","jugo-naranja-1793373978891-wekq11.jpg"]
  ];
  const safePhoto=src=>typeof src==="string"&&!src.includes("\\")&&/^(https:\/\/[^\s"'<>]+|(?:\.\/)?assets\/[A-Za-z0-9_./-]+)$/.test(src)?src:"";
  const displayPhoto=p=>safePhoto(p?.image)||window.FiillerVintagePhoto?.(p?.id)?.url||safePhoto(p?.coverImage);
  const price=new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:2,minimumFractionDigits:0});
  let selectedId="",products=[],signature="";
  const visibleProducts=()=>Array.isArray(state?.menu)?state.menu:[];
  function available(p){
    const reserved=Object.entries(state.cart||{}).reduce((sum,[key,qty])=>sum+(key.split("::")[0]===p.id?Number(qty)||0:0),0);
    return p.active!==false&&!window.FiillerAvailability?.isChickenProduct(p)&&Number(p.stock)>reserved&&p.price!==""&&p.price!=null&&Number.isFinite(Number(p.price))&&Number(p.price)>=0
      &&(typeof fiillerMenuPermitido!=="function"||fiillerMenuPermitido(p));
  }
  function refresh(){
    const menu=new Map(visibleProducts().map(p=>[p.id,p]));
    products=window.FillerOnlineActive?picks.map(([id,name,photo])=>{
      const current=menu.get(id);
      return {id,name,coverImage:photo.startsWith("assets/")?photo:photoBase+photo,...current,canBuy:Boolean(current&&available(current))};
    }):[];
    const p=products.find(x=>x.id===selectedId)||products.find(x=>x.canBuy)||products[0];
    selectedId=p?.id||"";
    const canBuy=Boolean(p?.canBuy);
    const src=displayPhoto(p)||"assets/hero-cafe-croissant.webp";
    const liked=canBuy&&Boolean(window.FiillerFavoriteIds?.get().has(selectedId));
    const multiple=products.length>1;
    const next=JSON.stringify([p?.id,p?.name,p?.price,p?.description,src,canBuy,liked,multiple]);
    if(next===signature)return;
    signature=next;
    $("fe-title").textContent=p?.name||"Tu café, a tu hora";
    $("fe-description").textContent=String(p?.description||"").trim()||(p?"Elige algo fresco para tu próxima recogida.":"Explora el menú y elige cuándo recoger.");
    const visual=Boolean(p&&window.FiillerVintagePhoto?.(p.id));
    $("fe-kicker").textContent=p?"Los más vendidos":"Fiiller Café";
    if(image.getAttribute("src")!==src)image.src=src;
    image.alt=p?String(p.name):"Café caliente con croissant de jamón";
    image.classList.toggle("fe-breakfast-fallback",!p);
    const cutout=/\/assets\/catalogo-recortes\//.test("/"+src)||/-recorte-v\d+\.webp(?:[?#]|$)/.test(src);
    image.classList.toggle("fe-photo-cutout",cutout);
    image.classList.toggle("fe-photo-standard",Boolean(p&&!visual&&!cutout));
    buy.hidden=!canBuy;
    $("fe-unavailable").hidden=!p||canBuy;
    $("fe-fallback").hidden=Boolean(p);
    if(canBuy)buy.textContent="Lo quiero · "+price.format(p.price);
    favorite.hidden=!canBuy;
    favorite.setAttribute("aria-pressed",String(liked));
    favorite.setAttribute("aria-label",liked?"Quitar de Favoritos":"Guardar en Favoritos");
    hint.hidden=!multiple;
    carousel.classList.toggle("fe-can-swipe",multiple);
    if(multiple)stage.setAttribute("tabindex","0");
    else stage.removeAttribute("tabindex");
  }
  function step(delta){
    if(products.length<2)return;
    const i=products.findIndex(p=>p.id===selectedId);
    selectedId=products[(i+delta+products.length)%products.length].id;
    refresh();
    announcement.textContent=products.find(p=>p.id===selectedId)?.name||"";
    photoAnimation?.cancel();
    if(!reduceMotion.matches&&typeof image.animate==="function"){
      photoAnimation=image.animate([
        {opacity:.48,transform:"translateX("+(delta*18)+"px) scale(.97)"},
        {opacity:1,transform:"translateX(0) scale(1)"}
      ],{duration:280,easing:"cubic-bezier(.2,.7,.25,1)"});
    }
  }
  buy.addEventListener("click",()=>{
    const before=selectedId;refresh();
    if(!before||before!==selectedId){if(typeof toast==="function")toast("La recomendación cambió. Revisa antes de pedir.");return;}
    if(!products.find(p=>p.id===before)?.canBuy)return;
    document.dispatchEvent(new CustomEvent("fiiller:promo-product",{detail:{productId:before}}));
  });
  favorite.addEventListener("click",()=>{if(products.find(p=>p.id===selectedId)?.canBuy)window.FiillerFavoriteIds?.toggle(selectedId,favorite);});
  image.addEventListener("error",()=>{
    if(!image.getAttribute("src")?.endsWith("hero-cafe-croissant.webp")){
      image.src="assets/hero-cafe-croissant.webp";
      image.alt="";
      image.classList.remove("fe-photo-cutout","fe-photo-standard");
      image.classList.add("fe-breakfast-fallback");
    }
  });
  hint.addEventListener("click",()=>step(1));
  stage.addEventListener("keydown",event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||products.length<2)return;
    if(!["ArrowLeft","ArrowRight"].includes(event.key))return;
    event.preventDefault();
    step(event.key==="ArrowRight"?1:-1);
  });
  carousel.addEventListener("pointerdown",event=>{
    if(products.length<2||!event.isPrimary||event.button!==0||
        event.target.closest("button,a,input,select,textarea,[contenteditable]"))return;
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY,axis:null};
  });
  carousel.addEventListener("pointermove",event=>{
    if(!gesture||gesture.id!==event.pointerId||gesture.axis)return;
    const dx=Math.abs(event.clientX-gesture.x),dy=Math.abs(event.clientY-gesture.y);
    if(Math.max(dx,dy)<10)return;
    if(dx>dy*1.25){
      gesture.axis="horizontal";
      carousel.setPointerCapture?.(event.pointerId);
    }else if(dy>dx*1.15)gesture.axis="vertical";
  });
  carousel.addEventListener("pointerup",event=>{
    if(!gesture||gesture.id!==event.pointerId)return;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    const threshold=Math.max(40,Math.min(68,carousel.clientWidth*.13));
    const horizontal=gesture.axis!=="vertical"&&Math.abs(dx)>=threshold&&Math.abs(dx)>=1.35*Math.abs(dy);
    gesture=null;
    if(horizontal)step(dx<0?1:-1);
  });
  carousel.addEventListener("pointercancel",event=>{
    if(gesture?.id===event.pointerId)gesture=null;
  });
  carousel.addEventListener("lostpointercapture",event=>{
    // Un dedo puede transferir su captura implícita de la imagen al carrusel.
    if(event.target===carousel&&gesture?.id===event.pointerId)gesture=null;
  });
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
