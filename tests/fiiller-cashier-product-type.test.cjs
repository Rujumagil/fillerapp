const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"), path=require("node:path");
const root=path.join(__dirname,"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
test("La migración solo agrega product_type al resultado interno de Caja",()=>{
 const dir="supabase/migrations";
 const migration=fs.readdirSync(path.join(root,dir)).find(p=>p.endsWith("_fiiller_cashier_product_type.sql"));
 const expected=read(dir+"/20261203201249_fiiller_cashier_inventory.sql").split("create function public.filler_cashier_inventory_list()")[1].split("create function public.filler_cashier_inventory_adjust(")[0];
 assert.equal(read(dir+"/"+migration).slice(read(dir+"/"+migration).indexOf("create or replace function")).trim(),
   ("create or replace function public.filler_cashier_inventory_list()"+expected.replace("'quantity',p.stock","'product_type',p.product_type,'quantity',p.stock")).trim());
});
test("Caja tiene áreas separadas, control de pausa y un destino para productos no clasificados",()=>{
 const html=read("caja-existencias.html"),js=read("fiiller-caja-existencias.js");
 for(const v of ["kitchen","retail","ingredient","history","unknown"])assert.match(html,new RegExp('data-view="'+v+'"'));
 assert.match(js,/item\.product_type==="cocina"\?"kitchen":item\.product_type==="retail"\?"retail":"unknown"/);
 assert.match(html,/<dialog id="stock-dialog"/);
 assert.match(js,/command==="pause"\?"Confirmar pausa"/);
 assert.match(js,/p_kind:selected\.kind/);
 assert.match(read("caja.html"),/href="\.\/caja-existencias\.html"/);
});
