/* Imágenes del escaparate por SKU confirmado. No modifica el catálogo operativo. */
(() => {
  "use strict";
  const plain = value => String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const breadIds = new Set(["club-sandwich","tpv013","tpv016","sandwich-atun","sandwich-pollo",
    "tpv018","tpv017","tpv020","tpv021","tpvs065","molletes-con-tocino-1792010418029-535",
    "croque-madame-1792010869308-203","avocado-toast","pan-dulce"]);
  window.FiillerBreadPhotoTone = item => breadIds.has(String(item?.id||"")) ||
    plain(item?.cat||item?.category)==="panaderia" ||
    /\b(?:sandwich(?:es)?|tortas?|lonches?|cuernitos?|croissants?|molletes?|croque|tostadas?|toast|baguettes?|paninis?|chapatas?|pan(?:es)?)\b/.test(plain(item?.name))
      ? "madera" : "";
  const artwork = Object.freeze({
    "avocado-toast": ["avocado-toast-recorte-v1","madera"],
    "croque-madame-1792010869308-203": ["croque-madame-recorte-v1","madera"],
    "sandwich-pollo": ["sandwich-pollo-recorte-v1","madera"],
    "tpv017": ["torta-de-milanesa-recorte-v1","madera"],
    "pan-dulce": ["pan-dulce-recorte-v1","madera"],
    "club-sandwich": ["club-sandwich-oroweat-recorte-v1","crema"],
    "verdes-sencillos": ["chilaquiles-verdes-sencillos-recorte-v1","crema"],
    "mini-pizza-hawaiana": ["pizzeta-hawaiana","crema"],
    "mini-pizza-pepperoni": ["pizzeta-pepperoni","crema"],
    "fiiller-cafe-12": ["cafe-fiiller-recorte-v1","cafe"],
    "tpv033": ["frappe-cafe-recorte-v1","cafe"],
    "tpv036": ["frappe-vainilla-recorte-v1","salvia"],
    "frappe-oreo": ["frappe-oreo-recorte-v1","salvia"],
    "tpv029": ["smoothie-manzana-recorte-v1","salvia"],
    "tpv031": ["smoothie-pina-colada-recorte-v1","salvia"],
    "smoothie-mango": ["smoothie-mango-recorte-v1","salvia"],
    "jugo-naranja": ["jugo-naranja-recorte-v1","salvia"],
    "jugo-verde-1792010789028-489": ["jugo-verde-recorte-v1","salvia"],
    "vaso-de-fruta-1792010561706-701": ["vaso-fruta-recorte-v1","salvia"],
    "crudite-1792010318907-147": ["crudites-recorte-v1","crema"],
    "fiiller-cafe-8": ["cafe-fiiller-recorte-v1","cafe"],
    "fiiller-cafe-16": ["cafe-fiiller-recorte-v1","cafe"],
    "tpv035": ["frappe-fresa-recorte-v1","salvia"],
    "tpv034": ["frappe-cajeta-recorte-v1","salvia"],
    "licuado-de-platano-1792010641761-563": ["licuado-platano-recorte-v1","salvia"],
    "licuado-de-lecho-con-chocolate-1792010613542-188": ["licuado-chocolate-recorte-v1","salvia"],
    "rojos-con-huevo": ["chilaquiles-rojos-huevo-recorte-v1","crema"],
    "verdes-con-huevo": ["chilaquiles-verdes-huevo-recorte-v1","crema"],
    "verdes-con-pollo": ["chilaquiles-verdes-pollo-recorte-v2","crema"],
    "coctel-fruta": ["coctel-fruta-recorte-v1","salvia"],
    "parfait": ["parfait-recorte-v1","crema"],
    "chilaquiles-rojos-sencillos": ["chilaquiles-rojos-sencillos-recorte-v1","crema"],
    "ensalada-pollo": ["ensalada-de-pollo-recorte-v1","crema"],
    "ensalada-de-atun-75939": ["ensalada-de-atun-recorte-v1","crema"],
    "tpv010": ["sincronizada-jamon-manchego-recorte-v1","crema"],
    "tpv013": ["sandwich-jamon-recorte-v1","crema"],
    "tpv016": ["sandwich-salchicha-recorte-v1","crema"],
    "sandwich-atun": ["sandwich-atun-recorte-v1","crema"],
    "rojos-con-pollo": ["chilaquiles-rojos-pollo-recorte-v1","crema"],
    "tpv021": ["cuernito-jamon-queso-recorte-v1","crema"],
  });
  window.FiillerVintagePhoto = id => {
    if (!Object.hasOwn(artwork, id)) return null;
    const [file, tone] = artwork[id];
    return { url: "assets/catalogo-vintage/"+file+".webp", tone };
  };
})();
