/**
 * Sistema de Validação de Dados para o Backend
 */

export class ValidationException extends Error {
    errors: any[];
    constructor(errors: any[]) {
        super('Validation failed');
        this.errors = errors;
        this.name = 'ValidationException';
    }
}

/**
 * Valida dados de registro de usuário
 */
export function validateUserRegistration(data: any) {
    const errors: any[] = [];

    // Validar Nome (Não pode parecer email)
    if (!data.name || typeof data.name !== 'string' || data.name.trim().length < 2) {
        errors.push({ field: 'name', message: 'Nome deve ter pelo menos 2 caracteres' });
    } else if (data.name.includes('@') && data.name.includes('.')) {
        errors.push({ field: 'name', message: 'O campo nome não deve conter um endereço de email' });
    }

    // Validar Email
    if (!data.email || typeof data.email !== 'string') {
        errors.push({ field: 'email', message: 'Email é obrigatório' });
    } else {
        const email = data.email.toLowerCase().trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errors.push({ field: 'email', message: 'Email inválido' });
        }
    }

    if (!data.password || typeof data.password !== 'string' || data.password.length < 6) {
        errors.push({ field: 'password', message: 'Senha deve ter pelo menos 6 caracteres' });
    }
    return errors;
}

/**
 * Valida dados de ingrediente
 */
export function validateIngredient(data: any) {
    const errors: any[] = [];
    if (!data.name || typeof data.name !== 'string' || data.name.trim().length < 2) {
        errors.push({ field: 'name', message: 'Nome do ingrediente é obrigatório' });
    }
    if (data.price_unit === undefined || data.price_unit === null || isNaN(Number(data.price_unit))) {
        errors.push({ field: 'price_unit', message: 'Preço unitário deve ser um número' });
    } else if (Number(data.price_unit) < 0) {
        errors.push({ field: 'price_unit', message: 'Preço unitário não pode ser negativo' });
    }
    const validUnits = ['kg', 'g', 'mg', 'L', 'ml', 'un'];
    if (!data.unit || !validUnits.includes(data.unit)) {
        errors.push({ field: 'unit', message: 'Unidade inválida. Use: kg, g, mg, L, ml ou un' });
    }
    if (data.min_stock_alert !== undefined && data.min_stock_alert !== null) {
        if (isNaN(Number(data.min_stock_alert)) || Number(data.min_stock_alert) < 0) {
            errors.push({ field: 'min_stock_alert', message: 'Alerta de estoque mínimo deve ser não-negativo' });
        }
    }
    return errors;
}

/**
 * Valida dados de receita
 */
export function validateRecipe(data: any) {
    const errors: any[] = [];
    if (!data.name || typeof data.name !== 'string' || data.name.trim().length < 2) {
        errors.push({ field: 'name', message: 'Nome da receita é obrigatório' });
    }
    if (data.yield_amount === undefined || data.yield_amount === null || isNaN(Number(data.yield_amount))) {
        errors.push({ field: 'yield_amount', message: 'Rendimento deve ser um número' });
    } else if (Number(data.yield_amount) <= 0) {
        errors.push({ field: 'yield_amount', message: 'Rendimento deve ser maior que zero' });
    }
    if (!data.yield_unit || typeof data.yield_unit !== 'string') {
        errors.push({ field: 'yield_unit', message: 'Unidade de rendimento é obrigatória' });
    }
    if (data.profit_margin_percent !== undefined && data.profit_margin_percent !== null) {
        const margin = Number(data.profit_margin_percent);
        if (isNaN(margin) || margin < 0 || margin > 1000) {
            errors.push({ field: 'profit_margin_percent', message: 'Margem de lucro deve estar entre 0 e 1000%' });
        }
    }
    if (data.tax_percentage !== undefined && data.tax_percentage !== null) {
        const tax = Number(data.tax_percentage);
        if (isNaN(tax) || tax < 0 || tax > 100) {
            errors.push({ field: 'tax_percentage', message: 'Custos invisíveis deve estar entre 0 e 100%' });
        }
    }
    if (!Array.isArray(data.ingredients)) {
        errors.push({ field: 'ingredients', message: 'Lista de ingredientes deve ser um array' });
    } else if (data.ingredients.length === 0) {
        errors.push({ field: 'ingredients', message: 'Receita deve conter pelo menos um ingrediente' });
    } else {
        data.ingredients.forEach((ing: any, idx: number) => {
            const hasIngredientId = ing.ingredient_id && !isNaN(Number(ing.ingredient_id));
            const hasSubRecipeId = ing.sub_recipe_id && !isNaN(Number(ing.sub_recipe_id));
            
            if (hasIngredientId === hasSubRecipeId) {
                errors.push({ field: `ingredients[${idx}]`, message: 'Cada item deve ter EXATAMENTE UM: ingrediente OU sub-receita' });
            }
            if (ing.quantity === undefined || ing.quantity === null || isNaN(Number(ing.quantity)) || Number(ing.quantity) <= 0) {
                errors.push({ field: `ingredients[${idx}].quantity`, message: 'Quantidade deve ser maior que zero' });
            }
            if (ing.unit) {
                const validUnits = ['kg', 'g', 'mg', 'L', 'ml', 'un'];
                if (!validUnits.includes(ing.unit)) {
                    errors.push({ field: `ingredients[${idx}].unit`, message: 'Unidade inválida' });
                }
            }
        });
    }
    return errors;
}

/**
 * Valida movimento de estoque
 */
export function validateStockMovement(data: any) {
    const errors: any[] = [];
    if (!data.ingredient_id || isNaN(Number(data.ingredient_id))) {
        errors.push({ field: 'ingredient_id', message: 'ID do ingrediente é obrigatório' });
    }
    if (!data.type || !['IN', 'OUT'].includes(data.type)) {
        errors.push({ field: 'type', message: 'Tipo deve ser IN ou OUT' });
    }
    if (data.quantity === undefined || data.quantity === null || isNaN(Number(data.quantity))) {
        errors.push({ field: 'quantity', message: 'Quantidade deve ser um número' });
    } else if (Number(data.quantity) <= 0) {
        errors.push({ field: 'quantity', message: 'Quantidade deve ser maior que zero' });
    }
    return errors;
}

/**
 * Valida dados de cliente
 */
export function validateClient(data: any) {
    const errors: any[] = [];
    if (!data.name || typeof data.name !== 'string' || data.name.trim().length < 2) {
        errors.push({ field: 'name', message: 'Nome do cliente é obrigatório' });
    }
    if (data.email != null && (typeof data.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))) {
        errors.push({ field: 'email', message: 'Email inválido' });
    }
    if (data.address != null && typeof data.address !== 'string') errors.push({ field: 'address', message: 'Endereço inválido' });
    if (data.phone != null) {
        if (typeof data.phone !== 'string') {
            errors.push({ field: 'phone', message: 'Telefone inválido' });
        } else {
            let digits = data.phone.replace(/\D/g, '');
            if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
                digits = digits.slice(2);
            }
            if (digits.length > 0 && (digits.length < 10 || digits.length > 11)) {
                errors.push({ field: 'phone', message: 'Telefone deve ter 10 ou 11 dígitos (com DDD, opcionalmente +55)' });
            }
        }
    }
    return errors;
}

/**
 * Valida dados de pedido
 */
export function validateOrder(data: any) {
    const errors: any[] = [];
    if (!data.client_id || isNaN(Number(data.client_id))) {
        errors.push({ field: 'client_id', message: 'ID do cliente é obrigatório' });
    }
    if (!data.delivery_date) {
        errors.push({ field: 'delivery_date', message: 'Data de entrega é obrigatória' });
    } else {
        const deliveryDate = new Date(data.delivery_date);
        if (isNaN(deliveryDate.getTime())) {
            errors.push({ field: 'delivery_date', message: 'Data de entrega inválida' });
        }
    }
    if (!Array.isArray(data.items)) {
        errors.push({ field: 'items', message: 'Lista de itens deve ser um array' });
    } else if (data.items.length === 0) {
        errors.push({ field: 'items', message: 'Pedido deve conter pelo menos um item' });
    } else {
        data.items.forEach((item: any, idx: number) => {
            if (!item.recipe_id || isNaN(Number(item.recipe_id))) {
                errors.push({ field: `items[${idx}].recipe_id`, message: 'ID da receita inválido' });
            }
            if (item.quantity === undefined || item.quantity === null || isNaN(Number(item.quantity)) || Number(item.quantity) <= 0) {
                errors.push({ field: `items[${idx}].quantity`, message: 'Quantidade deve ser maior que zero' });
            }
            if (item.unit_price === undefined || item.unit_price === null || isNaN(Number(item.unit_price)) || Number(item.unit_price) < 0) {
                errors.push({ field: `items[${idx}].unit_price`, message: 'Preço unitário inválido' });
            }
        });
    }
    const validStatuses = ['pending', 'partial', 'paid'];
    if (data.payment_status && !validStatuses.includes(data.payment_status)) {
        errors.push({ field: 'payment_status', message: `Status de pagamento deve ser: ${validStatuses.join(', ')}` });
    }
    return errors;
}

/**
 * Helper para lançar exceção se houver erros
 */
export function throwIfInvalid(errors: any[]) {
    if (errors.length > 0) {
        throw new ValidationException(errors);
    }
}
