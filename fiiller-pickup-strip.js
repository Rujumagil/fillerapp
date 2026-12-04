/* Vista anticipada de la misma recogida del carrito, sin reglas ni horas duplicadas. */
(() => {
  "use strict";
  const strip=document.getElementById("fiiller-pickup-strip");
  const day=document.getElementById("pickup-date");
  const time=document.getElementById("pickup-time");
  const timePreview=document.getElementById("fiiller-pickup-preview-time");
  if(!strip||!day||!time||!timePreview)return;
  const buttons=[...strip.querySelectorAll("[data-fiiller-pickup-day]")];
  const hint=document.getElementById("fiiller-pickup-preview-hint");
  const mirror=()=>{
    for(const b of buttons)b.setAttribute("aria-pressed",String(day.value===b.dataset.fiillerPickupDay));
    if(timePreview.dataset.slots!==time.innerHTML){
      timePreview.replaceChildren(...Array.from(time.options,option=>option.cloneNode(true)));
      timePreview.dataset.slots=time.innerHTML;
    }
    timePreview.value=time.value;
    timePreview.disabled=time.disabled||!time.options.length;
    hint.textContent=time.disabled?"Ya no hay horarios hoy. Puedes elegir mañana.":"Puedes cambiar el horario al revisar tu pedido.";
  };
  const notify=el=>{el.dispatchEvent(new Event("change",{bubbles:true}));mirror()};
  for(const b of buttons)b.addEventListener("click",()=>{
    if(b.dataset.fiillerPickupDay===day.value)return;
    day.value=b.dataset.fiillerPickupDay;
    notify(day);
  });
  timePreview.addEventListener("change",()=>{
    if(timePreview.disabled)return;
    if(!Array.from(time.options).some(o=>o.value===timePreview.value&&!o.disabled)){mirror();return}
    time.value=timePreview.value;notify(time);
  });
  day.addEventListener("change",()=>queueMicrotask(mirror));
  time.addEventListener("change",mirror);
  window.addEventListener("fiiller:pickup-options-updated",mirror);
  window.addEventListener("pageshow",mirror);
  mirror();
  strip.hidden=false;
})();
