import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import {
    Calculator,
    Plus,
    Trash,
    FloppyDisk,
    WarningCircle,
    TrendUp,
    Package,
    CaretDown,
    ShoppingBag,
    ShoppingCart,
    CurrencyDollar,
    ArrowRight,
    Info,
    Gear
} from '@phosphor-icons/react';
import { motion, AnimatePresence } from 'framer-motion';
import { clsx } from 'clsx';
import { formatCurrency } from '../utils/format';
import { convertUnit, normalizeUnit } from '../utils/unitConverter';
import { technicalPrice } from '../utils/technicalPrice';
import PageHeader from '../components/ui/PageHeader';

interface Recipe {
    id: number;
    name: string;
    category_id: number;
    yield_amount: number;
    yield_unit: string;
    preparation_time: number;
    image_url: string | null;
    base_cost?: number;
    total_cost?: number;
    suggested_price: number;
    profit_margin: number;
    fixed_costs: number;
}

interface OrderItem {
    id: string; // ID único para a linha na calculadora
    recipe: Recipe;
    quantity: number;
    customPrice?: number;
}

interface BulkIngredient {
    ingredient_id: string | number;
    name: string;
    unit: string;
    totalQuantity: number;
    totalCost: number;
    currentStock: number;
}

export default function BulkCalculator() {
    const { user } = useAuth();

    // States
    const [recipes, setRecipes] = useState<Recipe[]>([]);
    const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Financial Configuration
    const [globalMargin, setGlobalMargin] = useState<number>(30); // 30% padrão
    const [extraCosts, setExtraCosts] = useState<number>(0); // Embalagens, frete, etc...

    // UI States
    const [activeTab, setActiveTab] = useState<'items' | 'financial' | 'ingredients'>('items');
    const [isAddingItem, setIsAddingItem] = useState(false);
    const [selectedRecipeToAdd, setSelectedRecipeToAdd] = useState<Recipe | null>(null);
    const [addQuantity, setAddQuantity] = useState<string>('1');

    // Recipe details cache (to avoid fetching ingredients multiple times for the same recipe)
    // map: recipe_id -> ingredients[]
    const [recipeIngredientsCache, setRecipeIngredientsCache] = useState<Record<number, any[]>>({});
    const [isCalculatingData, setIsCalculatingData] = useState(false);

    useEffect(() => {
        fetchRecipes();
    }, []);

    const fetchRecipes = async () => {
        try {
            setIsLoading(true);
            const token = localStorage.getItem('token');
            const response = await axios.get('/api/recipes', {
                headers: { Authorization: `Bearer ${token}` }
            });
            // Sort recipes alphabetically
            const sortedRecipes = response.data.sort((a: Recipe, b: Recipe) =>
                a.name.localeCompare(b.name)
            );
            setRecipes(sortedRecipes);
        } catch (err) {
            console.error('Error fetching recipes:', err);
            setError('Falha ao carregar as receitas do catálogo.');
        } finally {
            setIsLoading(false);
        }
    };

    // Fetch ingredients for a specific recipe when it's added to the order
    const fetchRecipeIngredients = async (recipeId: number) => {
        if (recipeIngredientsCache[recipeId]) return recipeIngredientsCache[recipeId];

        try {
            const token = localStorage.getItem('token');
            const response = await axios.get(`/api/recipes/${recipeId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            const ingredients = response.data.ingredients || [];

            setRecipeIngredientsCache(prev => ({
                ...prev,
                [recipeId]: ingredients
            }));

            return ingredients;
        } catch (err) {
            console.error(`Error fetching ingredients for recipe ${recipeId}:`, err);
            return [];
        }
    };

    const handleAddRecipeClick = () => {
        setIsAddingItem(true);
        setSelectedRecipeToAdd(null);
        setAddQuantity('1');
    };

    const confirmAddItem = async () => {
        if (!selectedRecipeToAdd) return;

        const qty = parseFloat(addQuantity);
        if (isNaN(qty) || qty <= 0) return;

        setIsCalculatingData(true);

        // Ensure we have the ingredients for this recipe cached
        await fetchRecipeIngredients(selectedRecipeToAdd.id);

        const newItem: OrderItem = {
            id: Math.random().toString(36).substr(2, 9),
            recipe: selectedRecipeToAdd,
            quantity: qty
        };

        setOrderItems([...orderItems, newItem]);
        setIsAddingItem(false);
        setSelectedRecipeToAdd(null);
        setAddQuantity('1');
        setIsCalculatingData(false);
    };

    const removeOrderItem = (idToRemove: string) => {
        setOrderItems(orderItems.filter(item => item.id !== idToRemove));
    };

    const updateOrderItemQuantity = (id: string, newQtyText: string) => {
        // Only allow numbers and decimal point
        if (!/^\d*\.?\d*$/.test(newQtyText)) return;

        setOrderItems(orderItems.map(item => {
            if (item.id === id) {
                const qty = parseFloat(newQtyText);
                return {
                    ...item,
                    // We keep the raw string in state during typing if needed, 
                    // but for simplicity let's parse it right away.
                    // However, to allow typing "1.", we need special handling. Let's just do parse.
                    quantity: isNaN(qty) ? 0 : qty
                };
            }
            return item;
        }));
    };

    // --- CORE CALCULATION LOGIC ---

    const { consolidatedIngredients, financialSummary } = useMemo(() => {
        let baseCostTotal = 0;
        const ingredientsMap = new Map<string | number, BulkIngredient>();

        orderItems.forEach(item => {
            const recipe = item.recipe;
            const recipeYield = recipe.yield_amount || 1; // Prevent division by zero
            const desiredQuantity = item.quantity;

            // Multiplier indicates how many "batches" of the recipe we need to make
            const multiplier = desiredQuantity / recipeYield;

            const ingredients = recipeIngredientsCache[recipe.id] || [];

            ingredients.forEach(ing => {
                const isSubRecipe = !!ing.sub_recipe_id;
                const itemId = isSubRecipe ? `sub_${ing.sub_recipe_id}` : `ing_${ing.ingredient_id}`;
                const itemName = isSubRecipe ? ing.sub_recipe_name : ing.ingredient_name;
                const targetUnit = (isSubRecipe ? ing.sub_recipe_unit : ing.ingredient_unit) || 'un';
                const recipeLineUnit = ing.unit || targetUnit;

                // Quantidade exigida proporcionalmente na unidade da receita
                const rawRequiredQty = ing.quantity * multiplier;
                const convertedQty = !isSubRecipe
                    ? convertUnit(rawRequiredQty, recipeLineUnit, targetUnit)
                    : rawRequiredQty;

                const finalUnit = convertedQty !== null ? (normalizeUnit(targetUnit) || targetUnit) : recipeLineUnit;
                const requiredQty = convertedQty !== null ? convertedQty : rawRequiredQty;

                // O backend já envia o 'cost' como o custo total processado desta linha para a receita base
                const baseLineCost = ing.cost || 0;
                const requiredCost = baseLineCost * multiplier;

                baseCostTotal += requiredCost;

                const mapKey = `${itemId}__${finalUnit}`;
                if (ingredientsMap.has(mapKey)) {
                    const existing = ingredientsMap.get(mapKey)!;
                    existing.totalQuantity += requiredQty;
                    existing.totalCost += requiredCost;
                } else {
                    ingredientsMap.set(mapKey, {
                        ingredient_id: itemId,
                        name: itemName || 'Item Desconhecido',
                        unit: finalUnit || 'un',
                        totalQuantity: requiredQty,
                        totalCost: requiredCost,
                        currentStock: 0
                    });
                }
            });
        });

        // Converter Map para Array e Ordernar
        const consolidatedList = Array.from(ingredientsMap.values()).sort((a, b) =>
            a.name.localeCompare(b.name)
        );

        // Cálculos Financeiros Finais (fórmula oficial AppDella: margem sobre o preço de venda)
        const totalCost = baseCostTotal + extraCosts;
        const safeMargin = Math.min(Math.max(globalMargin, 0), 99);
        const suggestedPrice = technicalPrice(totalCost, safeMargin, 0);
        const profitAmount = Math.max(0, suggestedPrice - totalCost);

        return {
            consolidatedIngredients: consolidatedList,
            financialSummary: {
                baseCostRaw: baseCostTotal,
                extraCosts: extraCosts,
                totalCost: totalCost,
                profitAmount: profitAmount,
                suggestedPrice: suggestedPrice
            }
        };
    }, [orderItems, recipeIngredientsCache, globalMargin, extraCosts]);


    if (isLoading && recipes.length === 0) {
        return (
            <div className="flex justify-center items-center h-64">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-600"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-20">
            <PageHeader
                title="Calculadora de Eventos"
                subtitle="Simule orçamentos para grandes encomendas, calcule a quantidade exata de ingredientes necessários e precifique no alvo."
            />

            {error && (
                <div className="bg-red-50 text-red-600 p-4 rounded-md flex items-center gap-2 border border-red-200">
                    <WarningCircle size={20} />
                    <p className="text-sm font-medium">{error}</p>
                </div>
            )}

            {/* TABS MOBILE & DESKTOP */}
            <div className="flex overflow-x-auto hide-scrollbar gap-2 sticky top-0 md:static bg-slate-50 py-2 z-10 -mx-4 px-4 md:mx-0 md:px-0">
                {[
                    { id: 'items', label: 'Itens do Pedido', icon: ShoppingBag },
                    { id: 'financial', label: 'Resumo Financeiro', icon: CurrencyDollar },
                    { id: 'ingredients', label: 'Lista de Compras', icon: ShoppingCart }
                ].map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={clsx(
                                "flex-shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-md font-semibold text-sm transition-all duration-300 border",
                                isActive
                                    ? "bg-[var(--ad-primary)] text-white border-[var(--ad-primary)]"
                                    : "bg-[var(--ad-surface)] text-[var(--ad-text-secondary)] border-[var(--ad-border)] hover:bg-[var(--ad-surface-alt)] hover:border-[var(--ad-border-hover)]"
                            )}
                        >
                            <Icon size={18} className={isActive ? "text-white" : ""} />
                            {tab.label}
                            {tab.id === 'items' && orderItems.length > 0 && (
                                <span className={clsx(
                                    "ml-1.5 px-2 py-0.5 rounded-full text-[10px]",
                                    isActive ? "bg-white/20 text-white" : "bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)]"
                                )}>
                                    {orderItems.length}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* CONTENT AREA */}
            <AnimatePresence mode="wait">
                <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                >
                    {/* TAB 1: ITEMS */}
                    {activeTab === 'items' && (
                        <div className="space-y-4">

                            {!isAddingItem ? (
                                <button
                                    onClick={handleAddRecipeClick}
                                    className="w-full bg-[var(--ad-surface)] border-2 border-dashed border-[var(--ad-border)] hover:border-[var(--ad-primary)] hover:bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)] hover:text-[var(--ad-primary)] rounded-lg p-6 flex flex-col items-center justify-center gap-3 transition-colors group"
                                >
                                    <div className="w-12 h-12 bg-[var(--ad-surface-alt)] group-hover:bg-[var(--ad-primary)]/10 rounded-full flex items-center justify-center transition-colors">
                                        <Plus size={24} />
                                    </div>
                                    <span className="font-bold">Adicionar Receita ao Evento</span>
                                </button>
                            ) : (
                                <div className="bg-[var(--ad-surface)] rounded-lg p-6 shadow-sm border border-[var(--ad-border)] animate-in fade-in slide-in-from-top-4">
                                    <div className="flex justify-between items-center mb-4">
                                        <h3 className="text-lg font-bold text-[var(--ad-text)]">Selecionar Receita</h3>
                                        <button onClick={() => setIsAddingItem(false)} className="text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)] font-medium text-sm">
                                            Cancelar
                                        </button>
                                    </div>

                                    <div className="space-y-4">
                                        <div>
                                            <label className="block text-sm font-semibold text-[var(--ad-text)] mb-1.5">Receita</label>
                                            <select
                                                className="w-full bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] text-[var(--ad-text)] text-sm rounded-md focus:border-[var(--ad-primary)] outline-none block p-3 pr-8 transition-colors"
                                                value={selectedRecipeToAdd?.id || ''}
                                                onChange={(e) => {
                                                    const r = recipes.find(rec => rec.id === parseInt(e.target.value));
                                                    setSelectedRecipeToAdd(r || null);
                                                }}
                                            >
                                                <option value="">-- Escolha uma receita --</option>
                                                {recipes.map(r => (
                                                    <option key={r.id} value={r.id}>
                                                        {r.name} (Rende {Number(r.yield_amount)} {r.yield_unit})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        {selectedRecipeToAdd && (
                                            <div className="animate-in fade-in">
                                                <label className="block text-sm font-semibold text-[var(--ad-text)] mb-1.5">
                                                    Quantidade Desejada (em {selectedRecipeToAdd.yield_unit})
                                                </label>
                                                <div className="flex gap-3">
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        step="any"
                                                        value={addQuantity}
                                                        onChange={(e) => setAddQuantity(e.target.value)}
                                                        className="flex-1 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] text-[var(--ad-text)] text-sm rounded-md focus:border-[var(--ad-primary)] outline-none block p-3 transition-colors"
                                                        placeholder="Ex: 100"
                                                    />
                                                    <button
                                                        onClick={confirmAddItem}
                                                        disabled={isCalculatingData}
                                                        className="bg-[var(--ad-primary)] hover:bg-[var(--ad-primary-hover)] text-white px-6 py-3 rounded-md font-bold flex items-center gap-2 transition-colors disabled:opacity-50"
                                                    >
                                                        {isCalculatingData ? 'Carregando...' : 'Adicionar'}
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* LISTA DE ITENS ADICIONADOS */}
                            {orderItems.length > 0 && (
                                <div className="space-y-3 mt-6">
                                    <h3 className="text-sm font-bold text-[var(--ad-text-secondary)] uppercase tracking-wider pl-1">Itens do Orçamento</h3>
                                    {orderItems.map((item, index) => {
                                        const recipe = item.recipe;
                                        const multiplier = item.quantity / (Number(recipe.yield_amount) || 1);
                                        // Approximate cost for display (using recipe's saved total_cost if available, multiplied)
                                        const displayCost = (recipe.total_cost || 0) * multiplier;

                                        return (
                                            <div key={item.id} className="bg-[var(--ad-surface)] rounded-lg p-4 sm:p-5 shadow-sm border border-[var(--ad-border)] flex flex-col sm:flex-row gap-4 items-start sm:items-center group hover:border-[var(--ad-border-hover)] transition-colors">
                                                <div className="flex-1 w-full">
                                                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-1">
                                                        <h4 className="font-bold text-[var(--ad-text)] text-lg">{recipe.name}</h4>
                                                        <span className="bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)] px-2.5 py-1 rounded-md text-xs font-bold w-fit border border-[var(--ad-border)]">
                                                            Rendimento Base: {Number(recipe.yield_amount)} {recipe.yield_unit}
                                                        </span>
                                                    </div>

                                                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 text-sm mt-3 sm:mt-2 bg-[var(--ad-surface-alt)] p-3 sm:p-0 sm:bg-transparent rounded-md border border-[var(--ad-border)] sm:border-none">
                                                        <div className="flex items-center gap-2 flex-1 sm:flex-none">
                                                            <span className="text-[var(--ad-text-secondary)] font-semibold">Qtd:</span>
                                                            <input
                                                                type="number"
                                                                value={item.quantity || ''}
                                                                onChange={(e) => updateOrderItemQuantity(item.id, e.target.value)}
                                                                className="w-20 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text)] text-sm rounded-md focus:border-[var(--ad-primary)] outline-none block p-1.5 text-center font-bold"
                                                            />
                                                        </div>

                                                        <div className="hidden sm:block w-px h-6 bg-[var(--ad-border)]"></div>

                                                        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                                                            <span className="text-xs text-[var(--ad-text-secondary)] font-semibold uppercase">Custo Insumos</span>
                                                            <span className="text-[var(--ad-primary)] font-bold text-base">
                                                                {formatCurrency(displayCost)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>

                                                <button
                                                    onClick={() => removeOrderItem(item.id)}
                                                    className="w-full sm:w-auto mt-2 sm:mt-0 bg-red-50 sm:bg-transparent text-red-500 sm:text-[var(--ad-text-secondary)] hover:text-red-500 sm:hover:bg-red-50 p-3 sm:p-2 rounded-md transition-colors flex justify-center items-center gap-2"
                                                >
                                                    <Trash size={18} />
                                                    <span className="sm:hidden font-bold">Remover Item</span>
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {orderItems.length === 0 && !isAddingItem && (
                                <div className="text-center py-12 px-4 border-2 border-dashed border-[var(--ad-border)] rounded-lg bg-[var(--ad-surface-alt)]">
                                    <Package size={48} className="mx-auto text-[var(--ad-text-secondary)] mb-4" />
                                    <h3 className="text-lg font-bold text-[var(--ad-text)] mb-1">Nenhum item adicionado</h3>
                                    <p className="text-[var(--ad-text-secondary)] text-sm max-w-sm mx-auto">
                                        Comece adicionando receitas para calcular os ingredientes e o preço de venda da sua encomenda.
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* TAB 2: FINANCIAL SUMMARY */}
                    {activeTab === 'financial' && (
                        <div className="space-y-6">
                            {orderItems.length === 0 ? (
                                <div className="bg-orange-50 text-orange-700 p-4 rounded-md border border-orange-200 flex items-start gap-3">
                                    <Info size={24} className="shrink-0 mt-0.5" />
                                    <p className="text-sm font-medium">Adicione itens na aba "Itens do Pedido" primeiro para ver o resumo financeiro.</p>
                                </div>
                            ) : (
                                <>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {/* Configuracoes Globais */}
                                        <div className="bg-[var(--ad-surface)] rounded-lg p-6 shadow-sm border border-[var(--ad-border)] flex flex-col gap-5">
                                            <h3 className="font-bold text-[var(--ad-text)] flex items-center gap-2">
                                                <Gear size={18} className="text-[var(--ad-primary)]" />
                                                Configurações Gerais
                                            </h3>

                                            <div>
                                                <label className="block text-sm font-semibold text-[var(--ad-text)] mb-2">
                                                    Margem de Lucro Global (%)
                                                </label>
                                                <div className="flex items-center gap-3">
                                                    <input
                                                        type="range"
                                                        min="0"
                                                        max="200"
                                                        value={globalMargin}
                                                        onChange={(e) => setGlobalMargin(parseInt(e.target.value))}
                                                        className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[var(--ad-primary)]"
                                                    />
                                                    <div className="w-16 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] rounded-md px-2 py-1.5 text-center font-bold text-[var(--ad-text)] text-sm">
                                                        {globalMargin}%
                                                    </div>
                                                </div>
                                                <p className="text-xs text-[var(--ad-text-secondary)] mt-2">Margem de lucro recomendada: 30% a 50%</p>
                                            </div>

                                            <div className="pt-4 border-t border-[var(--ad-border)]">
                                                <label className="block text-sm font-semibold text-[var(--ad-text)] mb-1">
                                                    Custos Extras (Frete, Embalagem Especial, etc)
                                                </label>
                                                <div className="relative">
                                                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                                        <span className="text-[var(--ad-text-secondary)] sm:text-sm font-bold">R$</span>
                                                    </div>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        value={extraCosts || ''}
                                                        onChange={(e) => setExtraCosts(parseFloat(e.target.value) || 0)}
                                                        className="block w-full pl-12 pr-4 py-3 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] rounded-md text-[var(--ad-text)] font-semibold focus:border-[var(--ad-primary)] outline-none"
                                                        placeholder="0,00"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Resumo Final Card */}
                                        <div className="bg-[#1A1A1A] rounded-lg p-6 shadow-md text-white flex flex-col justify-between relative overflow-hidden">
                                            <div className="absolute top-0 right-0 p-4 opacity-10">
                                                <TrendUp size={100} />
                                            </div>

                                            <div className="relative z-10 space-y-4">
                                                <h3 className="font-bold text-gray-300 flex items-center gap-2">
                                                    <CurrencyDollar size={18} />
                                                    Resultado do Orçamento
                                                </h3>

                                                <div className="space-y-2">
                                                    <div className="flex justify-between items-center text-sm">
                                                        <span className="text-gray-400">Custo Total dos Insumos</span>
                                                        <span className="font-semibold text-gray-100">{formatCurrency(financialSummary.baseCostRaw)}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-sm">
                                                        <span className="text-gray-400">Custos Extras</span>
                                                        <span className="font-semibold text-gray-100">{formatCurrency(financialSummary.extraCosts)}</span>
                                                    </div>
                                                </div>

                                                <div className="w-full h-px bg-white/10 my-2"></div>

                                                <div className="space-y-4">
                                                    <div className="flex justify-between items-center">
                                                        <span className="text-gray-300 font-medium">Lucro Líquido Esperado</span>
                                                        <span className="text-emerald-400 font-bold">{formatCurrency(financialSummary.profitAmount)}</span>
                                                    </div>

                                                    <div className="bg-white/10 p-4 rounded-md backdrop-blur-sm border border-white/5">
                                                        <p className="text-xs text-[var(--ad-primary)] font-bold uppercase tracking-wider mb-1">Preço de Venda Sugerido</p>
                                                        <p className="text-3xl sm:text-4xl font-extrabold text-white">
                                                            {formatCurrency(financialSummary.suggestedPrice)}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    {/* TAB 3: INGREDIENTS LIST */}
                    {activeTab === 'ingredients' && (
                        <div className="space-y-4">
                            {orderItems.length === 0 ? (
                                <div className="bg-orange-50 text-orange-700 p-4 rounded-md border border-orange-200 flex items-start gap-3">
                                    <Info size={24} className="shrink-0 mt-0.5" />
                                    <p className="text-sm font-medium">Os ingredientes consolidados aparecerão aqui após você adicionar itens ao orçamento.</p>
                                </div>
                            ) : (
                                <div className="bg-[var(--ad-surface)] rounded-lg shadow-sm border border-[var(--ad-border)] overflow-hidden">
                                    <div className="p-5 border-b border-[var(--ad-border)] bg-[var(--ad-surface-alt)] flex items-center justify-between">
                                        <div>
                                            <h3 className="font-bold text-[var(--ad-text)] text-lg">Lista de Compras Consolidada</h3>
                                            <p className="text-xs text-[var(--ad-text-secondary)] mt-1">Soma exata dos ingredientes para produzir este pedido.</p>
                                        </div>
                                        <div className="w-10 h-10 bg-[var(--ad-primary)]/10 rounded-full flex items-center justify-center text-[var(--ad-primary)] border border-[var(--ad-primary)]/20">
                                            <ShoppingCart size={20} />
                                        </div>
                                    </div>

                                    <div className="divide-y divide-[var(--ad-border)]">
                                        {consolidatedIngredients.map((ing) => (
                                            <div key={ing.ingredient_id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--ad-surface-alt)] transition-colors">
                                                <div className="flex-1">
                                                    <h4 className="font-bold text-[var(--ad-text)]">{ing.name}</h4>
                                                    <div className="flex items-center gap-3 mt-1.5">
                                                        <span className="bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)] border border-[var(--ad-border)] px-2.5 py-1 rounded-md text-xs font-bold">
                                                            Necessário: {(ing.totalQuantity).toFixed(2).replace(/\.00$/, '')} {ing.unit}
                                                        </span>
                                                        {/* Opcional: Mostrar estoque atual se quisermos ser super proativos */}
                                                        {/* <span className="text-xs text-gray-400">Em estoque: {ing.currentStock} {ing.unit}</span> */}
                                                    </div>
                                                </div>

                                                <div className="text-right flex flex-row sm:flex-col justify-between sm:justify-center items-center sm:items-end">
                                                    <span className="text-[10px] text-[var(--ad-text-secondary)] font-semibold uppercase sm:hidden">Custo Estimado</span>
                                                    <span className="font-bold text-[var(--ad-primary)] text-lg">
                                                        {formatCurrency(ing.totalCost)}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="p-5 bg-[var(--ad-surface-alt)] border-t border-[var(--ad-border)] flex justify-between items-center">
                                        <span className="font-bold text-[var(--ad-text-secondary)] uppercase text-sm">Custo Total Ingredientes:</span>
                                        <span className="font-extrabold text-xl text-[var(--ad-text)]">{formatCurrency(financialSummary.baseCostRaw)}</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </motion.div>
            </AnimatePresence>
        </div>
    );
}
