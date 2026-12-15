import type { PoolConnection } from 'mysql2/promise';

// Caller owns the transaction. RESET preserves account, subscription, roles and settings.
export async function clearUserData(conn: PoolConnection, userId: number, deleteAccount = false) {
  const counts: Record<string, number> = {};
  const remove = async (table: string, where: string, params: any[] = [userId]) => {
    const [result] = await conn.execute<any>(`DELETE FROM ${table} WHERE ${where}`, params);
    counts[table] = result.affectedRows;
  };
  const owned = (table: string) => `SELECT id FROM ${table} WHERE user_id = ?`;
  // Include replies to owned comments, even when their authors are other users.
  const [comments] = await conn.query<any[]>(`SELECT id, parent_id FROM community_comments WHERE user_id = ? OR post_id IN (${owned('community_posts')})`, [userId, userId]);
  const commentIds = new Set<number>(comments.map(c => c.id));
  let frontier = [...commentIds];
  while (frontier.length) {
    const [children] = await conn.query<any[]>('SELECT id FROM community_comments WHERE parent_id IN (?)', [frontier]);
    frontier = children.map(c => c.id).filter(id => !commentIds.has(id));
    frontier.forEach(id => commentIds.add(id));
  }
  const ids = [...commentIds];
  const commentFilter = ids.length ? `comment_id IN (${ids.map(() => '?').join(',')})` : 'FALSE';
  await remove('community_comment_likes', `user_id = ? OR ${commentFilter}`, [userId, ...ids]);
  await remove('community_notifications', `user_id = ? OR actor_id = ? OR post_id IN (${owned('community_posts')}) OR ${commentFilter}`, [userId, userId, userId, ...ids]);
  // Detach replies before deleting, to count rows without implicit self cascades.
  if (ids.length) {
    await conn.query('UPDATE community_comments SET parent_id = NULL WHERE id IN (?)', [ids]);
    const [result] = await conn.query<any>('DELETE FROM community_comments WHERE id IN (?)', [ids]);
    counts.community_comments = result.affectedRows;
  } else counts.community_comments = 0;
  await remove('community_post_images', `post_id IN (${owned('community_posts')})`);
  for (const table of ['community_likes', 'community_saved_posts']) await remove(table, `user_id = ? OR post_id IN (${owned('community_posts')})`, [userId, userId]);
  await remove('community_reports', `reporter_id = ? OR post_id IN (${owned('community_posts')})`, [userId, userId]);
  await remove('community_posts', 'user_id = ?');
  await remove('standalone_payment_links', 'user_id = ?');
  await remove('online_order_items', `order_id IN (${owned('online_orders')})`);
  await remove('online_orders', 'user_id = ?');
  await remove('order_items', `order_id IN (${owned('orders')})`);
  await remove('production_batches', 'user_id = ?');
  await remove('orders', 'user_id = ?');
  await remove('clients', 'user_id = ?');
  await remove('menu_items', `section_id IN (SELECT ms.id FROM menu_sections ms JOIN menus m ON ms.menu_id = m.id WHERE m.user_id = ?)`);
  await remove('menu_sections', `menu_id IN (${owned('menus')})`);
  await remove('menus', 'user_id = ?');
  await remove('recipe_availability', `recipe_id IN (${owned('recipes')})`);
  await remove('recipe_ingredients', `recipe_id IN (${owned('recipes')})`);
  await remove('recipes', 'user_id = ?');
  await remove('stock_movements', `user_id = ? OR ingredient_id IN (${owned('ingredients')})`, [userId, userId]);
  await remove('price_history', `ingredient_id IN (${owned('ingredients')})`);
  // v1.15.8 generates shopping lists from stock/recipes; no persisted shopping_list.
  for (const table of ['ingredients', 'categories', 'coupons', 'transactions', 'financial_categories', 'user_fixed_costs', 'user_variable_costs', 'user_labor_config', 'notifications']) await remove(table, 'user_id = ?');
  if (deleteAccount) for (const table of ['store_settings', 'delivery_settings']) await remove(table, 'user_id = ?');
  return counts;
}

export async function resetUserData(conn: PoolConnection, userId: number) {
  await conn.beginTransaction();
  try {
    const counts = await clearUserData(conn, userId);
    await conn.commit();
    return counts;
  } catch (error) {
    await conn.rollback();
    throw error;
  }
}
