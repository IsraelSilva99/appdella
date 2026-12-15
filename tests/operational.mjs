import assert from 'node:assert/strict';
import axios from 'axios';
import { checkoutDeliveryFee, availablePaymentMethods, availableDeliveryTypes } from '../src/utils/publicCheckout.ts';

export async function runOperationalTests({test,conn,insert,user,other,request}) {
  const delivery={enable_delivery:1,enable_pickup:0,delivery_fee:10,free_delivery_above:0};
  await test(21,async()=>{assert.equal(50+checkoutDeliveryFee(50,0,'delivery',delivery),60);assert.equal(checkoutDeliveryFee(50,0,'pickup',delivery),0);});
  await test(22,async()=>{assert.equal(110-20+checkoutDeliveryFee(110,20,'delivery',{...delivery,free_delivery_above:100}),100);});
  const client=await insert('clients',{user_id:user,name:'Operacional'});
  const ingredient=await insert('ingredients',{user_id:user,name:'Ingrediente',price_unit:2,unit:'un',stock_quantity:1000});
  const recipe=await insert('recipes',{user_id:user,name:'Produto operacional',yield_amount:1,yield_unit:'un',labor_time_minutes:60,labor_cost_per_hour:1,overhead_percentage:0});
  await insert('recipe_ingredients',{recipe_id:recipe,ingredient_id:ingredient,quantity:1,unit:'un'});
  const menu=await insert('menus',{user_id:user,slug:'operational-menu'});
  const section=await insert('menu_sections',{menu_id:menu});
  const item=await insert('menu_items',{section_id:section,recipe_id:recipe,price:50});
  await conn.execute('UPDATE store_settings SET aceita_pix=0, aceita_credito=0, aceita_dinheiro=1 WHERE user_id=?',[user]);
  await conn.execute('UPDATE delivery_settings SET enable_delivery=1, enable_pickup=0, delivery_fee=10, free_delivery_above=0 WHERE user_id=?',[user]);
  const checkout={slug:'operational-menu',customer_name:'Cliente',customer_phone:'11999999999',delivery_type:'delivery',delivery_address:'Rua Teste',delivery_date:'2090-01-01',payment_method:'dinheiro',items:[{menu_item_id:item,quantity:1}],turnstileToken:'fixture'};
  const original=axios.post;axios.post=async()=>({data:{success:true}});
  try {
    await test(23,async()=>{assert.deepEqual(availablePaymentMethods({aceita_pix:1,aceita_dinheiro:1,mp_configured:false}).map(x=>x.id),['dinheiro']);const r=await request('/checkout','POST',{...checkout,payment_method:'pix'});assert.equal(r.status,400);assert.match(r.body.error,/pagamento|PIX/);});
    await test(24,async()=>{assert.deepEqual(availableDeliveryTypes(delivery),['delivery']);const r=await request('/checkout','POST',{...checkout,delivery_type:'pickup'});assert.equal(r.status,400);assert.match(r.body.error,/retirada/);});
  } finally {axios.post=original;}
  async function order(quantity=1,status='pending') {
    const id=await insert('orders',{user_id:user,client_id:client,status,payment_status:'pending'});
    await insert('order_items',{order_id:id,recipe_id:recipe,quantity,unit_price:50});return id;
  }
  await test(25,async()=>{
    const internal=await order();const online=await insert('online_orders',{user_id:user,internal_order_id:internal,order_number:'MANUAL',status:'ready'});
    const [[before]]=await conn.query('SELECT COUNT(*) n FROM transactions');
    for(let i=0;i<2;i++)assert.equal((await request(`/online/${online}/payment`,'PUT',{payment_status:'paid'})).status,200);
    const [[row]]=await conn.query('SELECT payment_status,paid_at,status FROM orders WHERE id=?',[internal]);assert.equal(row.payment_status,'paid');assert.ok(row.paid_at);assert.equal(row.status,'pending');
    const [[onlineRow]]=await conn.query('SELECT payment_status,status FROM online_orders WHERE id=?',[online]);assert.equal(onlineRow.payment_status,'paid');assert.equal(onlineRow.status,'ready');
    const [[after]]=await conn.query('SELECT COUNT(*) n FROM transactions');assert.equal(after.n,before.n);
    const alien=await insert('online_orders',{user_id:other,order_number:'OTHER'});assert.equal((await request(`/online/${alien}/payment`,'PUT',{payment_status:'paid'})).status,404);
    await conn.query("UPDATE online_orders SET payment_status='refunded' WHERE id=?",[online]);assert.equal((await request(`/online/${online}/payment`,'PUT',{payment_status:'paid'})).status,409);
  });
  await test(26,async()=>{const internal=await order();const online=await insert('online_orders',{user_id:user,internal_order_id:internal,order_number:'COMPLETE',status:'ready'});assert.equal((await request(`/online/${online}/status`,'PUT',{status:'completed'})).status,200);const [[row]]=await conn.query('SELECT payment_status FROM online_orders WHERE id=?',[online]);assert.equal(row.payment_status,'pending');assert.equal((await request(`/internal/${internal}/status`,'PUT',{status:'completed'})).status,200);const [[r]]=await conn.query('SELECT payment_status FROM orders WHERE id=?',[internal]);assert.equal(r.payment_status,'pending');});
  await test(27,async()=>{const id=await order(2);for(let i=0;i<2;i++)assert.equal((await request(`/internal/${id}/status`,'PUT',{status:'completed'})).status,200);const [costs]=await conn.query('SELECT amount FROM transactions WHERE notes=?',[`Pedido #${id} - conclusão sem lote`]);assert.equal(costs.length,1);assert.equal(Number(costs[0].amount),6);});
  await test(28,async()=>{
    const id=await order(10);const batch=await insert('production_batches',{user_id:user,order_id:id,recipe_id:recipe,quantity:4,unit:'un',status:'planejado'});
    const payload={recipe_id:recipe,quantity:4,unit:'un',order_id:id,production_date:'2030-01-01',status:'concluido'};
    assert.equal((await request(`/batch/${batch}`,'PUT',payload)).status,200);
    for(let i=0;i<2;i++)assert.equal((await request(`/internal/${id}/status`,'PUT',{status:'completed'})).status,200);
    const [costs]=await conn.query('SELECT amount FROM transactions WHERE notes=? OR notes LIKE ?',[`Pedido #${id} - conclusão sem lote`,`Lote #${batch} - %`]);assert.equal(costs.length,2);assert.equal(costs.reduce((s,c)=>s+Number(c.amount),0),30);
    const [[direct]]=await conn.query('SELECT amount FROM transactions WHERE notes=?',[`Pedido #${id} - conclusão sem lote`]);assert.equal(Number(direct.amount),18);
  });
  await test(29,async()=>{
    const [[expected]]=await conn.query("SELECT SUM(oi.quantity) n FROM order_items oi JOIN orders o ON o.id=oi.order_id WHERE o.user_id=? AND o.status='completed' AND oi.recipe_id=?",[user,recipe]);
    await order(900,'cancelled');await order(800,'orcamento');
    const response=await request('/stats');assert.equal(response.status,200);assert.equal(Number(response.body.topProducts.find(p=>p.name==='Produto operacional').total_qty),Number(expected.n));
  });
  await conn.execute('UPDATE delivery_settings SET min_order_value=50, enable_delivery=1, enable_pickup=1 WHERE user_id=?',[user]);
  await conn.execute("UPDATE store_settings SET aceita_pix=1, aceita_credito=1, mp_access_token=NULL, mp_user_id=NULL WHERE user_id=?",[user]);
  await conn.execute('UPDATE menu_items SET price=20 WHERE id=?',[item]);
  const originalPost=axios.post;axios.post=async()=>({data:{success:true}});
  try {
    await test(30,async()=>{
      const r=await request('/checkout','POST',{...checkout,delivery_type:'pickup'});assert.equal(r.status,200);
      const [[row]]=await conn.query('SELECT total,delivery_fee FROM online_orders WHERE tracking_token=?',[r.body.tracking_token]);assert.equal(Number(row.total),20);assert.equal(Number(row.delivery_fee),0);
      const credit=await request('/checkout','POST',{...checkout,delivery_type:'pickup',payment_method:'credito'});assert.equal(credit.status,200);assert.equal(credit.body.payment_error,null);assert.equal(credit.body.init_point,null);
    });
    await test(31,async()=>{
      const r=await request('/checkout','POST',checkout);assert.equal(r.status,400);assert.match(r.body.error,/mínimo/);
      const accepted=await request('/checkout','POST',{...checkout,items:[{menu_item_id:item,quantity:3}]});assert.equal(accepted.status,200);
      const [[row]]=await conn.query('SELECT subtotal,total FROM online_orders WHERE tracking_token=?',[accepted.body.tracking_token]);assert.equal(Number(row.subtotal),60);assert.equal(Number(row.total),70);
    });
    await test(32,async()=>{
      const [[before]]=await conn.query('SELECT COUNT(*) n FROM online_orders');
      const r=await request('/checkout','POST',{...checkout,delivery_type:'pickup',payment_method:'pix'});assert.equal(r.status,400);assert.equal(r.body.error,'PIX online não está disponível nesta loja.');
      const [[after]]=await conn.query('SELECT COUNT(*) n FROM online_orders');assert.equal(after.n,before.n);
    });
    await test(33,async()=>{
      const {encrypt}=await import('../src/utils/crypto.ts');
      const {Preference}=await import('mercadopago');
      const originalSearch=Preference.prototype.search, originalCreate=Preference.prototype.create;
      const previousUrl=process.env.APP_URL;process.env.APP_URL='https://example.com';
      Preference.prototype.search=async()=>({elements:[]});
      Preference.prototype.create=async({body})=>{assert.equal(body.items[0].unit_price,20);return {id:'fixture-pix',init_point:'https://example.com/pay'};};
      try {
        await conn.execute('UPDATE store_settings SET mp_access_token=?, mp_user_id=? WHERE user_id=?',[encrypt('fixture-token'),'123',user]);
        const r=await request('/checkout','POST',{...checkout,delivery_type:'pickup',payment_method:'pix'});assert.equal(r.status,200);assert.equal(r.body.payment_error,null);assert.equal(r.body.init_point,'https://example.com/pay');assert.ok(!('mp_access_token' in r.body));
      } finally {Preference.prototype.search=originalSearch;Preference.prototype.create=originalCreate;process.env.APP_URL=previousUrl;}
    });
  } finally {axios.post=originalPost;}
  await test(34,async()=>{const r=await request('/delivery');assert.equal(r.status,200);assert.equal(Number(r.body.min_order_value),50);assert.equal(Number(r.body.enable_pickup),1);assert.equal(Number(r.body.enable_delivery),1);});
  await test(35,async()=>{
    const body={enable_delivery:false,enable_pickup:true,delivery_fee:12.5,free_delivery_above:100,min_order_value:55,pickup_instructions:'Retire na recepção',delivery_instructions:'Entregamos à tarde'};
    assert.equal((await request('/delivery','PUT',body)).status,200);
    const r=await request('/delivery');for(const [key,value] of Object.entries(body))assert.equal(typeof value==='string'?r.body[key]:Number(r.body[key]),typeof value==='boolean'?Number(value):value,key);
    assert.equal((await request('/delivery','PUT',{...body,enable_pickup:false})).status,400);
    assert.equal((await request('/delivery','PUT',{...body,delivery_fee:-10})).status,400);
    const final=await request('/delivery');assert.deepEqual(final.body,r.body);
  });

}
