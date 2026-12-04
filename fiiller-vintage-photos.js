/* Imágenes del escaparate por SKU confirmado. No modifica el catálogo operativo. */
(() => {
  "use strict";
  const artwork = Object.freeze({
    "mini-pizza-hawaiana": ["pizzeta-hawaiana","crema"],
    "mini-pizza-pepperoni": ["pizzeta-pepperoni","crema"],
    "fiiller-cafe-12": ["cafe-fiiller","cafe"],
    "tpv033": ["frappe-cafe","cafe"],
    "tpv036": ["frappe-vainilla","salvia"],
    "frappe-oreo": ["frappe-oreo","salvia"],
    "tpv029": ["smoothie-manzana","salvia"],
    "tpv031": ["smoothie-pina-colada","salvia"],
    "smoothie-mango": ["smoothie-mango","salvia"],
    "jugo-naranja": ["jugo-naranja","salvia"],
    "jugo-verde-1792010789028-489": ["jugo-verde","salvia"],
    "vaso-de-fruta-1792010561706-701": ["vaso-fruta","salvia"],
    "crudite-1792010318907-147": ["crudites","crema"],
  });
  window.FiillerVintagePhoto = id => {
    if (!Object.hasOwn(artwork, id)) return null;
    const [file, tone] = artwork[id];
    return { url: "assets/catalogo-vintage/"+file+".webp", tone };
  };
})();
