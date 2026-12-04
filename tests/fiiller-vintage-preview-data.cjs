// Deliberately synthetic catalog: never connect a test to the operational database.
const row = (id,name,price,stock,category="Sándwiches y más",active=true) =>
  ({id,name,price,stock,category,active,image_url:""});
const products=[
 row("mini-pizza-hawaiana","Pizzeta Hawaiana",37,10),
 row("mini-pizza-pepperoni","Pizzeta Pepperoni",37,10),
 row("mini-pizza-salchicha","Pizzeta Salchicha",37,0),
 row("tpv033","Frappé de café",58,10,"Bebidas frías"),
 row("jugo-naranja","Jugo de naranja",40,10,"Bebidas frías"),
 row("smoothie-mango","Smoothie de mango",55,10,"Bebidas frías"),
 row("fiiller-cafe-8","Café Fiiller 8 oz",29,0,"Bebidas calientes"),
 row("fiiller-cafe-12","Café Fiiller 12 oz",31,10,"Bebidas calientes"),
 row("fiiller-cafe-16","Café Fiiller 16 oz",38,10,"Bebidas calientes"),
 row("vaso-de-fruta-1792010561706-701","Vaso de fruta",48,10,"Frutas y bowls"),
 row("crudite-1792010318907-147","Crudités",35,10,"Frutas y bowls"),
 row("sku-pausado-pruebas","Producto pausado QA",80,10,"Sándwiches y más",false)
];
const promotions=products.slice(0,3).map(p=>({kind:"promotion",product_id:p.id,title:p.name,image_url:"assets/promo-mini-pizzas-20261203.png"}));
module.exports={products,promotions};
