import { assertInternalTransition } from './internalOrderState';
import { BusinessError } from './checkoutRules';
import { expandRecipeToIngredients } from '../services/recipeComposition.service';

export const processOrderCompletion = async (conn: any, orderId: number, userId: number) => {
    // Busca pedido com lock FOR UPDATE para evitar race condition
    const [orders] = await conn.execute(
        'SELECT status, stock_applied_at FROM orders WHERE id = ? AND user_id = ? FOR UPDATE',
        [orderId, userId]
    );

    if (orders.length === 0) {
        throw new BusinessError('Pedido não encontrado ou sem permissão.', 404);
    }

    const order = orders[0];

    assertInternalTransition(order, 'completed');
    if (order.status === 'completed' && !order.stock_applied_at) {
        throw new BusinessError('Encomenda concluída sem registro de estoque; exige reconciliação explícita.', 409);
    }

    // Se o estoque já foi baixado, não fazemos nada (idempotência)
    if (order.stock_applied_at) {
        return { had_production: true, stock_applied: false };
    }

    // Busca os itens do pedido
    const [items] = await conn.execute(
        'SELECT recipe_id, SUM(quantity) AS quantity FROM order_items WHERE order_id = ? GROUP BY recipe_id', [orderId]
    ) as any;

    let totalStockDeducted = 0;

    for (const item of items) {
        // Verifica a quantidade já produzida em lotes concluídos
        const [batches] = await conn.execute(
            `SELECT SUM(quantity) as total_produced FROM production_batches WHERE order_id = ? AND recipe_id = ? AND status = 'concluido'`,
            [orderId, item.recipe_id]
        ) as any;

        const producedQuantity = Number(batches[0].total_produced) || 0;
        const requestedQuantity = Number(item.quantity);
        const pendingQuantity = Math.max(0, requestedQuantity - producedQuantity);

        // Baixa de estoque apenas para a quantidade do item que NÃO passou pela produção
        if (pendingQuantity > 0) {
            const composition = await expandRecipeToIngredients(conn, item.recipe_id, userId, pendingQuantity);

            const totalCost = composition.ingredients.reduce((sum, ing) => sum + ing.quantity * ing.price_unit, 0) + composition.labor_cost + composition.overhead_cost;
            const [recipes] = await conn.execute('SELECT name FROM recipes WHERE id = ? AND user_id = ?', [item.recipe_id, userId]);
            await conn.execute(
                "INSERT INTO transactions (user_id, order_id, type, amount, description, transaction_date, notes) VALUES (?, ?, 'despesa', ?, ?, CURRENT_DATE(), ?)",
                [userId, orderId, totalCost.toFixed(2), `Custo de Produção Direta: ${recipes[0].name}`, `Pedido #${orderId} - conclusão sem lote`]
            );

            for (const ri of composition.ingredients) {
                await conn.execute(
                    'UPDATE ingredients SET stock_quantity = stock_quantity - ? WHERE id = ? AND user_id = ?',
                    [ri.quantity, ri.ingredient_id, userId]
                );
                await conn.execute(
                    'INSERT INTO stock_movements (user_id, order_id, ingredient_id, type, quantity, notes) VALUES (?, ?, ?, ?, ?, ?)',
                    [userId, orderId, ri.ingredient_id, 'OUT', ri.quantity, `Pedido #${orderId} (conclusão direta)`]
                );
                totalStockDeducted++;
            }
        }
    }

    // O lock da order serializa conclusão direta e produção. Lotes abertos não podem ser reaproveitados.
    await conn.execute("UPDATE production_batches SET status = 'cancelado' WHERE order_id = ? AND user_id = ? AND status IN ('planejado', 'em_producao')", [orderId, userId]);

    // Marca o estoque como aplicado e atualiza status para completed
    // NÃO altera o status de pagamento, apenas o status de fulfillment
    await conn.execute(
        'UPDATE orders SET status = ?, stock_applied_at = NOW() WHERE id = ? AND user_id = ?',
        ['completed', orderId, userId]
    );

    return { had_production: totalStockDeducted === 0, stock_applied: true };
};
