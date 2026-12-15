import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import express from 'express';
import axios from 'axios';

dotenv.config({path: '.env', quiet: true});
dotenv.config({path: '.env.local', override: true, quiet: true});
const sourceDatabase = process.env.DB_NAME;
const database = `appdella_acceptance_${Date.now()}_test`;
assert.match(database, /^appdella_acceptance_\d+_test$/);
assert.notEqual(database, sourceDatabase);
const config = {host: process.env.DB_HOST || 'localhost', port: Number(process.env.DB_PORT) || 3306, user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || ''};
process.env.NODE_ENV = 'test';
process.env.DB_NAME = database;
process.env.TURNSTILE_SECRET_KEY = 'test-only';
process.env.JWT_SECRET = 'acceptance-test-only-secret';
const results = [];

const names = ['schemaGuard detecta schema antigo', 'migration atualiza schema e registra execução', 'indisponível não pode ser adicionado/comprado', 'delivery_fee -10 retorna 400', 'min_order_value negativo retorna 400', 'horário inválido retorna 400', 'cliente com email inválido retorna 400', 'email comercial válido aceito', 'DELETE com falha causa rollback', 'reset sem dados operacionais órfãos', 'limit=100000 limitado', 'produção não expõe erro interno'];
names.push('MP GET sem segredo', 'MP somente chave pública', 'MP token vazio preserva', 'MP token inválido preserva', 'MP token válido substitui', 'Reset apaga links A', 'Reset preserva links B', 'Cliente de outro usuário retorna 404');
names.push('Frete zero threshold', 'Cupom retira frete gratis', 'Pagamento desabilitado', 'Pickup desabilitado', 'Pagamento manual sincronizado', 'Conclusao sem pagamento automatico', 'Custo direto idempotente', 'Producao parcial sem duplicacao', 'Top produtos somente concluidos');
names.push('Pickup abaixo do minimo', 'Delivery respeita minimo', 'PIX sem MP rejeitado', 'PIX com MP aceito', 'GET entrega', 'PUT entrega');
const test = async (number, fn) => {
  try { await fn(); results.push({number, name: names[number-1], status: 'PASS'}); }
  catch (error) { results.push({number, name: names[number-1], status: 'FAIL', error: error.message}); }
  console.log(`${results.at(-1).status} ${number}. ${names[number-1]}${results.at(-1).error ? ': '+results.at(-1).error : ''}`);
};
let admin, conn, pool, server, created = false;
try {
  admin = await mysql.createConnection(config);
  await admin.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4`);
  created = true;
  conn = await mysql.createConnection({...config, database});
  // Only DDL from the snapshot; never load user data or run its DROP statements.
  const schema = fs.readFileSync('database.sql','utf8');
  const statements = [...schema.matchAll(/CREATE TABLE `\w+` \([\s\S]*?\) ENGINE[^;]+;/g)].map(m => m[0]);
  assert.ok(statements.length > 20);
  await conn.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const sql of statements) await conn.query(sql);
  await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  const {schemaGuard} = await import('../src/services/schemaGuard.ts');
  const migrate = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import','tsx','src/migrate.ts'], {env: process.env, stdio: ['ignore','pipe','pipe']});
    let output=''; child.stdout.on('data',d=>output+=d); child.stderr.on('data',d=>output+=d);
    child.on('error',reject); child.on('close',code=>code===0?resolve(output):reject(new Error(output)));
  });
  await migrate();
  await schemaGuard(conn);
  await test(1, async () => {
    await conn.query('ALTER TABLE online_orders DROP COLUMN payment_status');
    await assert.rejects(schemaGuard(conn), /Banco desatualizado/);
  });
  await test(2, async () => {
    await conn.execute('DELETE FROM schema_migrations WHERE name = ?', ['1.15.6_checkout_integrity.ts']);
    await migrate(); await schemaGuard(conn);
    const [rows] = await conn.query('SELECT * FROM schema_migrations'); assert.equal(rows.length,fs.readdirSync('src/migrations').filter(f=>/\.(ts|js)$/.test(f)).length);
    const second = await migrate(); assert.ok(!second.includes('Executando:')); assert.ok(second.includes('Já aplicada:'));
  });
  ({default:pool} = await import('../db.ts'));
  const clients = await import('../src/controllers/clients.controller.ts');
  const delivery = await import('../src/controllers/deliverySettings.controller.ts');
  const store = await import('../src/controllers/storeSettings.controller.ts');
  await import('../server.ts');
  const online = await import('../src/controllers/onlineOrders.controller.ts');
  const {resetData} = await import('../src/routes/data.routes.ts');
  const {globalErrorHandler} = await import('../src/middlewares/error.middleware.ts');
  const {productAvailable} = await import('../src/utils/availability.ts');
  const {validateUserRegistration} = await import('../src/utils/validation.ts');
  // Build rows using schema-required fields, with explicit FK fixtures below.
  async function insert(table, values={}) {
    const [columns] = await conn.query(`SHOW COLUMNS FROM \`${table}\``);
    const row={...values};
    for (const c of columns) if (!(c.Field in row) && c.Null==='NO' && c.Default===null && !c.Extra.includes('auto_increment')) {
      row[c.Field] = c.Type.startsWith('enum(') ? c.Type.match(/'([^']+)'/)[1] : /date|time/.test(c.Type) ? '2030-01-01' : /int|decimal|float|double/.test(c.Type) ? 1 : 'fixture';
    }
    const [result] = await conn.query(`INSERT INTO \`${table}\` SET ?`,[row]); return result.insertId;
  }
  const user = await insert('users',{email:'fixture@example.com',name:'Fixture',is_pro:1,is_admin:1,pro_expires_at:'2099-01-01',slug:'fixture'});
  const other = await insert('users',{email:'other@example.com'});
  const foreignClient = await insert('clients',{user_id:other,name:'Preservado'});
  const client = await insert('clients',{user_id:user,name:'Cliente'});
  await insert('store_settings',{user_id:user,horario_abertura:'00:00',horario_fechamento:'23:59',dias_funcionamento:'Dom,Seg,Ter,Qua,Qui,Sex,Sab',loja_online:1,aceita_dinheiro:1});
  await insert('delivery_settings',{user_id:user,enable_pickup:1});
  const category = await insert('categories',{user_id:user});
  const ingredient = await insert('ingredients',{user_id:user,category_id:category});
  const recipe = await insert('recipes',{user_id:user,category_id:category});
  await insert('recipe_ingredients',{recipe_id:recipe,ingredient_id:ingredient});
  await insert('recipe_availability',{recipe_id:recipe,is_available:0,unavailable_reason:'Esgotado'});
  const menu = await insert('menus',{user_id:user,slug:'fixture'});
  const section = await insert('menu_sections',{menu_id:menu});
  const menuItem = await insert('menu_items',{section_id:section,recipe_id:recipe,price:10});
  const order = await insert('orders',{user_id:user,client_id:client});
  await insert('order_items',{order_id:order,recipe_id:recipe});
  const onlineId = await insert('online_orders',{user_id:user,internal_order_id:order,order_number:'FIXTURE'});
  await insert('online_order_items',{order_id:onlineId,recipe_id:recipe,menu_item_id:menuItem});
  await insert('production_batches',{user_id:user,recipe_id:recipe,order_id:order});
  await insert('stock_movements',{user_id:user,ingredient_id:ingredient});
  await insert('price_history',{ingredient_id:ingredient});
  const financialCategory = await insert('financial_categories',{user_id:user});
  await insert('transactions',{user_id:user,category_id:financialCategory});
  for (const table of ['user_fixed_costs','user_variable_costs','user_labor_config','coupons','notifications']) await insert(table,{user_id:user});
  const post = await insert('community_posts',{user_id:user,recipe_id:recipe});
  const otherPost = await insert('community_posts',{user_id:other});
  const comment = await insert('community_comments',{user_id:user,post_id:otherPost});
  const reply = await insert('community_comments',{user_id:other,post_id:otherPost,parent_id:comment});
  await insert('community_comment_likes',{user_id:other,comment_id:reply});
  await insert('community_notifications',{user_id:other,actor_id:user,post_id:otherPost,comment_id:reply});
  await insert('community_post_images',{post_id:post});
  await insert('community_reports',{reporter_id:other,post_id:post});
  for (const table of ['community_likes','community_saved_posts']) await insert(table,{user_id:other,post_id:post});
  const linkA = await insert('standalone_payment_links',{user_id:user});
  const linkB = await insert('standalone_payment_links',{user_id:other});
  const processed = await insert('processed_payments');
  const app=express(); app.use(express.json()); app.use((req,_res,next)=>{req.user={id:user};next();});
  const route = fn => (req,res,next) => Promise.resolve(fn(req,res)).catch(next);
  app.post('/clients',route(clients.createClient)); app.put('/clients/:id',route(clients.updateClient));
  app.get('/store',route(store.getStoreSettings)); app.put('/mp',route(store.updateMercadoPagoSettings));
  app.get('/delivery',route(delivery.getDeliverySettings));
  app.put('/delivery',route(delivery.updateDeliverySettings)); app.put('/store',route(store.updateStoreSettings));
  app.post('/checkout',route(online.createOnlineOrder)); app.get('/orders',route(online.listOnlineOrders));
  app.post('/reset',route(resetData)); app.get('/error',()=>{throw new Error('private database password detail');});
  const internalOrders = await import('../src/controllers/orders.controller.ts');
  const production = await import('../src/controllers/production.controller.ts');
  const dashboard = await import('../src/controllers/dashboard.controller.ts');
  app.put('/online/:id/payment',route(online.updateOnlinePaymentStatus));
  app.put('/online/:id/status',route(online.updateOnlineOrderStatus));
  app.put('/internal/:id/status',route(internalOrders.updateOrderStatus));
  app.put('/batch/:id',route(production.updateBatch));
  app.get('/stats',route(dashboard.getStats));
  app.use(globalErrorHandler);
  server = await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  const request = async (url,method='GET',body) => {
    const response=await fetch(`http://127.0.0.1:${server.address().port}${url}`,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
    return {status:response.status,body:await response.json()};
  };
  const {encrypt,decrypt} = await import('../src/utils/crypto.ts');
  const initialToken = encrypt('test-old-token');
  await conn.execute('UPDATE store_settings SET mp_access_token=?, mp_user_id=?, mp_public_key=? WHERE user_id=?',[initialToken,'101','old-public',user]);
  const credentials = async()=>{const [[row]]=await conn.query('SELECT mp_access_token,mp_user_id,mp_public_key FROM store_settings WHERE user_id=?',[user]);return row;};
  await test(13,async()=>{const r=await request('/store');assert.equal(r.status,200);assert.equal(r.body.mp_configured,true);assert.ok(!('mp_access_token' in r.body));});
  await test(14,async()=>{assert.equal((await request('/mp','PUT',{mp_public_key:'new-public'})).status,200);assert.deepEqual(await credentials(),{mp_access_token:initialToken,mp_user_id:'101',mp_public_key:'new-public'});});
  await test(15,async()=>{for(const value of ['',null,'   ']) {const before=await credentials();assert.equal((await request('/mp','PUT',{mp_access_token:value})).status,200);assert.deepEqual(await credentials(),before);}});
  await test(16,async()=>{const original=axios.get;const before=await credentials();axios.get=async()=>{throw new Error('invalid token');};try {assert.equal((await request('/mp','PUT',{mp_access_token:'invalid',mp_public_key:'bad-public'})).status,400);assert.deepEqual(await credentials(),before);}finally{axios.get=original;}});
  await test(17,async()=>{const original=axios.get;axios.get=async(url,config)=>{assert.equal(url,'https://api.mercadopago.com/users/me');assert.equal(config.headers.Authorization,'Bearer test-new-token');return {data:{id:202}};};try {const r=await request('/mp','PUT',{mp_access_token:' test-new-token '});assert.equal(r.status,200);assert.equal(r.body.mp_configured,true);const row=await credentials();assert.notEqual(row.mp_access_token,initialToken);assert.notEqual(row.mp_access_token,'test-new-token');assert.equal(decrypt(row.mp_access_token),'test-new-token');assert.equal(row.mp_user_id,'202');}finally{axios.get=original;}});
  await test(20,async()=>{const [[before]]=await conn.query('SELECT * FROM clients WHERE id=?',[foreignClient]);const r=await request(`/clients/${foreignClient}`,'PUT',{name:'Alterado'});assert.equal(r.status,404);assert.equal(r.body.error,'Cliente não encontrado.');const [[after]]=await conn.query('SELECT * FROM clients WHERE id=?',[foreignClient]);assert.deepEqual(after,before);assert.equal((await request('/clients/2147483647','PUT',{name:'Ausente'})).status,404);});
  await test(3, async()=>{
    assert.equal(productAvailable({is_available:0}),false);
    assert.equal(productAvailable({is_available:false}),false);
    const context = fs.readFileSync('src/context/CartContext.tsx','utf8'); assert.match(context,/if \(!productAvailable\(item\)\) return/);
    const original = axios.post; axios.post=async()=>({data:{success:true}});
    try {
      const response=await request('/checkout','POST',{slug:'fixture',customer_name:'Cliente',customer_phone:'11999999999',delivery_type:'pickup',delivery_date:'2090-01-01',payment_method:'dinheiro',items:[{menu_item_id:menuItem,quantity:1}],turnstileToken:'fixture'});
      assert.equal(response.status,400); assert.match(response.body.error,/item não está disponível/);
      const [[row]]=await conn.query('SELECT COUNT(*) n FROM online_orders'); assert.equal(row.n,1);
    } finally {axios.post=original;}
  });
  const validDelivery={enable_delivery:true,enable_pickup:true,delivery_fee:0,free_delivery_above:0,min_order_value:0};
  await test(4,async()=>{assert.equal((await request('/delivery','PUT',{...validDelivery,delivery_fee:-10})).status,400);const [[row]]=await conn.query('SELECT delivery_fee FROM delivery_settings WHERE user_id=?',[user]);assert.equal(Number(row.delivery_fee),0);});
  await test(5,async()=>{assert.equal((await request('/delivery','PUT',{...validDelivery,min_order_value:-1})).status,400);});
  await test(6,async()=>{assert.equal((await request('/store','PUT',{horario_abertura:'25:99'})).status,400);});
  await test(7,async()=>{for (const [url,method] of [['/clients','POST'],[`/clients/${client}`,'PUT']]) assert.equal((await request(url,method,{name:'Cliente',email:'invalido'})).status,400);});
  await test(8,async()=>{assert.deepEqual(validateUserRegistration({name:'Empresa',email:'contato@empresa.com.br',password:'12345678'}),[]);const response=await request('/clients','POST',{name:' Empresa ',email:' CONTATO@EMPRESA.COM.BR ',phone:''});assert.equal(response.status,200);assert.equal(response.body.name,'Empresa');assert.equal(response.body.email,'contato@empresa.com.br');assert.equal(response.body.phone,null);});
  const snapshot = async()=>{
    const [tables]=await conn.query('SHOW TABLES');const state={};for(const table of tables.map(r=>Object.values(r)[0])) {const [rows]=await conn.query(`SELECT * FROM \`${table}\``);state[table]=JSON.stringify(rows);}return state;
  };
  await test(9,async()=>{
    const before=await snapshot();
    await conn.query("CREATE TRIGGER acceptance_fail BEFORE DELETE ON recipes FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Injected failure'");
    try {const response=await request('/reset','POST',{confirm:'RESETAR TUDO'});assert.equal(response.status,500);assert.equal(response.body.success,undefined);assert.deepEqual(await snapshot(),before);}finally{await conn.query('DROP TRIGGER acceptance_fail');}
  });
  await conn.query("CREATE TRIGGER acceptance_links_fail BEFORE DELETE ON standalone_payment_links FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Injected link failure'");
  try {const before=await snapshot();assert.equal((await request('/reset','POST',{confirm:'RESETAR TUDO'})).status,500);assert.deepEqual(await snapshot(),before);}finally{await conn.query('DROP TRIGGER acceptance_links_fail');}
  await test(10,async()=>{
    const response=await request('/reset','POST',{confirm:'RESETAR TUDO'});assert.equal(response.status,200);assert.equal(response.body.success,true);
    const expected = ['standalone_payment_links','community_comment_likes','community_notifications','community_comments','community_post_images','community_likes','community_saved_posts','community_reports','community_posts','online_order_items','online_orders','order_items','production_batches','orders','clients','menu_items','menu_sections','menus','recipe_availability','recipe_ingredients','recipes','stock_movements','price_history','ingredients','categories','coupons','transactions','financial_categories','user_fixed_costs','user_variable_costs','user_labor_config','notifications'];
    assert.deepEqual(Object.keys(response.body.counts).sort(),expected.sort());
    for(const [table,count] of Object.entries(response.body.counts)) {
      assert.ok(count>0,`${table} fixture missing`);
      const [[row]]=await conn.query(`SELECT COUNT(*) n FROM \`${table}\``);
      assert.equal(row.n,['clients','community_posts','standalone_payment_links'].includes(table)?1:0,table);
    }
    for(const table of ['users','store_settings','delivery_settings']) {const [[row]]=await conn.query(`SELECT COUNT(*) n FROM ${table}`);assert.equal(row.n,table==='users'?2:1);}
    const [[account]]=await conn.query('SELECT is_admin,is_pro FROM users WHERE id=?',[user]);assert.equal(account.is_admin,1);assert.equal(account.is_pro,1);
    const [[preserved]]=await conn.query('SELECT id FROM clients WHERE user_id=?',[other]);assert.equal(preserved.id,foreignClient);
  });
  await test(18,async()=>{const [[row]]=await conn.query('SELECT COUNT(*) n FROM standalone_payment_links WHERE user_id=?',[user]);assert.equal(row.n,0);});
  await test(19,async()=>{const [[row]]=await conn.query('SELECT id FROM standalone_payment_links WHERE user_id=?',[other]);assert.equal(row.id,linkB);const [[payment]]=await conn.query('SELECT COUNT(*) n FROM processed_payments');assert.equal(payment.n,1);});
  await test(11,async()=>{const r=await request('/orders?limit=100000&page=-5');assert.equal(r.status,200);assert.equal(r.body.meta.limit,100);assert.equal(r.body.meta.page,1);});
  await test(12,async()=>{process.env.NODE_ENV='production';try {const r=await request('/error');assert.equal(r.status,500);assert.deepEqual(r.body,{error:'Internal Server Error'});}finally{process.env.NODE_ENV='test';}});
  const {runOperationalTests} = await import('./operational.mjs');
  await runOperationalTests({test,conn,insert,user,other,request});
} catch(error) {
  console.error('Falha na infraestrutura de testes:',error.message);
  for(let n=1;n<=names.length;n++) if(!results.some(r=>r.number===n)) results.push({number:n,name:names[n-1],status:'FAIL',error:'Infraestrutura: '+error.message});
} finally {
  if(server) await new Promise(resolve=>server.close(resolve));
  if(pool) await pool.end();
  if(conn) await conn.end();
  // Drop only the uniquely named database successfully created by this run.
  if(created) await admin.query(`DROP DATABASE \`${database}\``);
  if(admin) await admin.end();
}
results.sort((a,b)=>a.number-b.number);
console.table(results);
process.exitCode=results.length===names.length && results.every(r=>r.status==='PASS')?0:1;
