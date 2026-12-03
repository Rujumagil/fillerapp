const {PGlite}=require("@electric-sql/pglite");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {randomUUID}=require("node:crypto");
const cashier="11111111-1111-4111-8111-111111111111",kitchen="22222222-2222-4222-8222-222222222222",
 guest="33333333-3333-4333-8333-333333333333",admin="44444444-4444-4444-8444-444444444444";
const ingredient="99999999-9999-4999-8999-999999999999";
const dir=path.join(__dirname,"../supabase/migrations");
const migration=fs.readdirSync(dir).find(x=>x.endsWith("_fiiller_cashier_inventory.sql"));
const sql=fs.readFileSync(path.join(dir,migration),"utf8");
async function main(){
 const db=new PGlite();
 try{
  await db.exec(`
   create role anon;create role authenticated;create schema auth;
   create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   create table public.filler_staff(user_id uuid primary key,role text not null);
   create table public.filler_products(id text primary key,name text,category text,price numeric,stock integer check(stock>=0),active boolean,updated_at timestamptz default now());
   create table public.filler_inventory_items(id uuid primary key,name text,category text,unit text,quantity numeric check(quantity>=0),unit_cost numeric,updated_at timestamptz default now());
   create table public.filler_inventory_movements(item_id uuid,type text,quantity_change numeric,previous_quantity numeric,new_quantity numeric,note text,created_by uuid);
   grant select on public.filler_products to anon,authenticated;
   alter table public.filler_products enable row level security;
   create policy shop on public.filler_products for select to anon,authenticated using (active);
   insert into public.filler_staff values ('${cashier}','cajera'),('${kitchen}','cocina'),('${admin}','admin');
   insert into public.filler_products values ('pizza','Pizza','Pizzas',65,5,true),('retirado','Retirado','Pizzas',50,4,false);
   insert into public.filler_inventory_items values ('${ingredient}','Queso','Lácteos','kg',2.5,100);
  `);
  await db.exec(sql);
  const user=async(role,id="")=>{await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);if(role)await db.exec("set role "+role);};
  const list=async()=>(await db.query("select public.filler_cashier_inventory_list() as data")).rows[0].data;
  const move=async({uuid=randomUUID(),kind="product",id="pizza",action="add",amount=null,reason="Conteo de Caja"}={})=>
   (await db.query("select public.filler_cashier_inventory_adjust($1,$2,$3,$4,$5,$6) as data",[uuid,kind,id,action,amount,reason])).rows[0].data;
  await user("anon");await assert.rejects(list,/permission denied/);await assert.rejects(()=>move({amount:1}),/permission denied/);
  await user("authenticated",guest);await assert.rejects(list,/Acceso exclusivo/);await assert.rejects(()=>move({amount:1}),/Acceso exclusivo/);
  await user("authenticated",kitchen);await assert.rejects(list,/Acceso exclusivo/);
  await user("authenticated",cashier);
  const initial=await list();
  assert.deepEqual(initial.products.map(x=>[x.id,x.quantity]),[["pizza",5]]);
  assert.equal(initial.ingredients[0].unit_cost,undefined);
  await assert.rejects(()=>db.exec("update public.filler_products set price=1"),/permission denied/);
  await assert.rejects(()=>db.exec("select * from fiiller_caja_internal.adjustments"),/permission denied/);
  const idempotent=randomUUID();
  assert.deepEqual(await move({uuid:idempotent,amount:2}),{quantity:7,paused:false,repeated:false});
  assert.deepEqual(await move({uuid:idempotent,amount:2}),{quantity:7,paused:false,repeated:true});
  await assert.rejects(()=>move({uuid:idempotent,amount:1}),/referencia ya está registrada/);
  await assert.rejects(()=>move({amount:1.5}),/Cantidad inválida/);
  await assert.rejects(()=>move({action:"remove",amount:8}),/Cantidad fuera/);
  assert.equal((await move({action:"remove",amount:2})).quantity,5);
  assert.deepEqual(await move({action:"pause"}),{quantity:5,paused:true,repeated:false});
  await user("anon");assert.equal((await db.query("select id from public.filler_products")).rows.length,0);
  await user("");await db.exec("update public.filler_products set active=true where id='pizza'");
  assert.equal((await db.query("select active from public.filler_products where id='pizza'")).rows[0].active,false);
  await user("authenticated",cashier);assert.equal((await list()).products[0].paused,true);
  assert.equal((await move({amount:1})).paused,true);
  assert.deepEqual(await move({action:"resume"}),{quantity:6,paused:false,repeated:false});
  await assert.rejects(()=>move({id:"retirado",action:"resume"}),/retirado/);
  assert.equal((await move({kind:"ingredient",id:ingredient,action:"remove",amount:0.125})).quantity,2.375);
  await assert.rejects(()=>move({kind:"ingredient",id:ingredient,action:"remove",amount:3}),/insuficiente/);
  await assert.rejects(()=>move({kind:"ingredient",id:ingredient,action:"pause"}),/Solo se pueden pausar/);
  assert.equal((await list()).history.length,6);
  await user("authenticated",admin);assert.equal((await list()).history.every(h=>!h.mine),true);
  await assert.rejects(()=>move({uuid:idempotent,amount:2}),/referencia ya está registrada/);
  await user("");
  const ingredientLog=(await db.query("select type,previous_quantity,new_quantity,created_by from public.filler_inventory_movements")).rows;
  assert.equal(ingredientLog.length,1);assert.equal(Number(ingredientLog[0].new_quantity),2.375);assert.equal(ingredientLog[0].created_by,cashier);
  assert.equal(Number((await db.query("select price from public.filler_products where id='pizza'")).rows[0].price),65);
  await user("authenticated",cashier);await move({action:"pause"});
  await user("");await db.exec("update public.filler_products set active=false where id='pizza'");
  await user("authenticated",cashier);await assert.rejects(()=>move({action:"resume"}),/retirado/);
  console.log("PASS: roles, cantidad entera/fraccionaria, rechazo de negativos, reintento, pausa persistente, reactivación, bitácora y precio intacto.");
 }finally{await db.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
