export const requiredColumns = {
  online_orders: ['internal_order_id', 'payment_status', 'mp_preference_id', 'mp_init_point'],
  online_order_items: ['menu_item_id', 'variation_id']
};

export async function schemaGuard(db: { query: Function }) {
  const [rows] = await db.query('SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.columns WHERE table_schema = DATABASE()');
  const columns = new Set(rows.map((row: any) => `${row.TABLE_NAME}.${row.COLUMN_NAME}`));
  const missing = Object.entries(requiredColumns).flatMap(([table, names]) => names.filter(name => !columns.has(`${table}.${name}`)).map(name => `${table}.${name}`));
  if (missing.length) {
    console.error('Banco desatualizado. Execute npm run migrate.');
    throw new Error(`Banco desatualizado. Execute npm run migrate. Campos ausentes: ${missing.join(', ')}`);
  }
}
