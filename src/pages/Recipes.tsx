import { technicalPrice } from '../utils/technicalPrice';
import { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Plus,
  Search,
  ChefHat,
  Trash2,
  Package,
  AlertCircle,
  X,
  Pencil,
  Lightbulb,
  FileText,
  DollarSign,
  Star,
  Sparkles
} from 'lucide-react';
import AnimatedLucideIcon from '../components/ui/AnimatedIcon';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import { calculateCost, AVAILABLE_UNITS, UNIT_LABELS } from '../utils/unitConverter';
import { formatCurrency, formatQuantity } from '../utils/format';
import ProUpgradeModal from '../components/ProUpgradeModal';
import Select from '../components/ui/Select';
import PageHeader from '../components/ui/PageHeader';
import { getApiError, isProPlanError } from '../utils/apiError';
import { usePlanUsage } from '../hooks/usePlanUsage';

interface Recipe {
  id: number;
  name: string;
  description: string;
  instructions: string;
  category_id?: number;
  category_name?: string;
  category_color?: string;
  yield_amount: number;
  yield_unit: string;
  labor_time_minutes: number;
  labor_cost_per_hour: number;
  overhead_percentage: number;
  tax_percentage?: number;
  profit_margin_percent: number;
  total_cost: number;
  unit_cost: number;
  em_destaque?: boolean;
}

interface Ingredient {
  id: number;
  name: string;
  price_unit: number;
  unit: string;
  stock_quantity: number;
}

interface Category {
  id: number;
  name: string;
  color: string;
}

interface RecipeIngredientRow {
  ingredient_id?: number;
  sub_recipe_id?: number;
  quantity: number;
  unit: string;
  display_name?: string; // Unified name for Ingredient or Recipe
  ingredient_unit?: string;
  ingredient_price?: number;
  cost?: number;
}

export default function Recipes() {
  const toast = useToast();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProModalOpen, setIsProModalOpen] = useState(false);
  const [proModalMessage, setProModalMessage] = useState<string | undefined>(undefined);
  const { isPro, usage, limits, loaded: usageLoaded, refreshUsage } = usePlanUsage();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);

  // Modal de confirmação de exclusão
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [recipeToDelete, setRecipeToDelete] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  // Modal de criar categoria inline
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [newCategory, setNewCategory] = useState({ name: '', color: '#3B82F6' });
  const [creatingCategory, setCreatingCategory] = useState(false);

  // Costs summary for auto-fill
  const [costsSummary, setCostsSummary] = useState<{ suggested_labor_cost_per_hour: number; suggested_overhead_percentage: number } | null>(null);

  // Modal internal tab
  const [modalTab, setModalTab] = useState<'basic' | 'ingredients' | 'pricing'>('basic');

  // Form state
  const [formData, setFormData] = useState({
    id: null as number | null,
    name: '',
    instructions: '',
    category_id: '',
    yield_amount: '30',
    yield_unit: 'un',
    labor_time_minutes: '60',
    labor_cost_per_hour: '15',
    overhead_percentage: '25',
    tax_percentage: '0',
    profit_margin_percent: '40',
    em_destaque: false,
    ingredientsList: [] as RecipeIngredientRow[]
  });

  // Temporary ingredient selector (Can be Ingredient or Recipe)
  const [newItem, setNewItem] = useState({
    id: '',
    type: 'ingredient' as 'ingredient' | 'recipe',
    quantity: '',
    unit: ''
  });

  const fetchRecipes = async () => {
    const res = await axios.get('/api/recipes');
    setRecipes(res.data);
  };

  const fetchIngredients = async () => {
    const res = await axios.get('/api/ingredients');
    setIngredients(res.data);
  };

  const fetchCategories = async () => {
    const res = await axios.get('/api/categories?type=product');
    setCategories(res.data);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const [, , , costsRes] = await Promise.allSettled([
        fetchRecipes(),
        fetchIngredients(),
        fetchCategories(),
        axios.get('/api/costs/summary')
      ]);
      if (costsRes.status === 'fulfilled' && costsRes.value?.data) {
        setCostsSummary(costsRes.value.data);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Cálculos financeiros
  const calculateIngredientsCost = () => {
    return formData.ingredientsList.reduce((sum, item) => {
      let itemPrice = 0;
      let itemBaseUnit = '';

      if (item.ingredient_id) {
        const ing = ingredients.find(i => i.id === item.ingredient_id);
        if (!ing) return sum;
        itemPrice = Number(ing.price_unit);
        itemBaseUnit = ing.unit;
      } else if (item.sub_recipe_id) {
        const sub = recipes.find(r => r.id === item.sub_recipe_id);
        if (!sub) return sum;
        // Preço por unidade da sub-receita = custo total / rendimento
        itemPrice = Number(sub.total_cost) / Number(sub.yield_amount);
        itemBaseUnit = sub.yield_unit;
      } else {
        return sum;
      }

      const cost = calculateCost(Number(item.quantity), item.unit as any, itemPrice, itemBaseUnit as any);
      return sum + (cost || 0);
    }, 0);
  };

  const ingredientsCost = calculateIngredientsCost();
  const laborCost = (Number(formData.labor_time_minutes) / 60) * Number(formData.labor_cost_per_hour);
  const overheadCost = (ingredientsCost + laborCost) * (Number(formData.overhead_percentage) / 100);
  const totalCost = ingredientsCost + laborCost + overheadCost;

  // Calculo real de Margem de Contribuição e Taxas
  const marginAndTax = Number(formData.profit_margin_percent) + Number(formData.tax_percentage);
  // Travar em 99.99% pra evitar infinito ou negativos
  const safeMarginAndTax = marginAndTax >= 100 ? 99.99 : marginAndTax;

  const suggestedPrice = technicalPrice(totalCost, Number(formData.profit_margin_percent), Number(formData.tax_percentage));
  const profitAmount = suggestedPrice * (Number(formData.profit_margin_percent) / 100);
  const taxAmount = suggestedPrice * (Number(formData.tax_percentage) / 100);

  const pricePerUnit = Number(formData.yield_amount) > 0 ? suggestedPrice / Number(formData.yield_amount) : 0;

  const addIngredientToList = () => {
    if (!newItem.id || !newItem.quantity || !newItem.unit) {
      return toast.warning('Selecione um item, a unidade de medida e a quantidade');
    }

    let itemPrice = 0;
    let itemBaseUnit = '';
    let itemName = '';
    let subRecipeId: number | undefined;
    let ingredientId: number | undefined;

    if (newItem.type === 'ingredient') {
      const ing = ingredients.find(i => i.id === Number(newItem.id));
      if (!ing) return toast.error('Ingrediente não encontrado');
      itemPrice = Number(ing.price_unit);
      itemBaseUnit = ing.unit;
      itemName = ing.name;
      ingredientId = ing.id;
    } else {
      const sub = recipes.find(r => r.id === Number(newItem.id));
      if (!sub) return toast.error('Receita não encontrada');
      itemPrice = Number(sub.total_cost) / Number(sub.yield_amount);
      itemBaseUnit = sub.yield_unit;
      itemName = sub.name;
      subRecipeId = sub.id;
    }

    const cost = calculateCost(Number(newItem.quantity), newItem.unit as any, itemPrice, itemBaseUnit as any);

    if (cost === null) {
      return toast.error('Essas medidas são incompatíveis (ex: não dá pra converter Kg em Litros)');
    }

    setFormData({
      ...formData,
      ingredientsList: [...formData.ingredientsList, {
        ingredient_id: ingredientId,
        sub_recipe_id: subRecipeId,
        quantity: Number(newItem.quantity),
        unit: newItem.unit,
        display_name: itemName,
        ingredient_unit: itemBaseUnit,
        ingredient_price: itemPrice,
        cost: cost
      }]
    });

    setNewItem({ id: '', type: 'ingredient', quantity: '', unit: '' });
    toast.success('Item adicionado!');
  };

  const removeIngredient = (index: number) => {
    setFormData({
      ...formData,
      ingredientsList: formData.ingredientsList.filter((_, i) => i !== index)
    });
  };

  const handleCategorySelect = (value: string) => {
    if (value === '__CREATE_NEW__') {
      setShowCategoryModal(true);
      setNewCategory({ name: '', color: '#3B82F6' });
    } else {
      setFormData({ ...formData, category_id: value });
    }
  };

  const createCategoryInline = async () => {
    if (!newCategory.name.trim()) {
      toast.warning('Digite o nome da categoria');
      return;
    }

    setCreatingCategory(true);
    try {
      const token = localStorage.getItem('token');
      const response = await axios.post('/api/categories', {
        name: newCategory.name.trim(),
        color: newCategory.color,
        type: 'product'
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      // Adicionar à lista de categorias
      const newCat = response.data;
      setCategories([...categories, newCat]);

      // Selecionar automaticamente
      setFormData({ ...formData, category_id: newCat.id.toString() });

      // Fechar modal e limpar
      setShowCategoryModal(false);
      setNewCategory({ name: '', color: '#3B82F6' });

      toast.success('Categoria criada com sucesso!');
    } catch (error) {
      console.error('Erro ao criar categoria:', error);
      toast.error('Erro ao criar categoria');
    } finally {
      setCreatingCategory(false);
    }
  };

  const resetForm = () => {
    // Auto-fill from costs settings if available (only for new recipes)
    const laborCostPerHour = costsSummary?.suggested_labor_cost_per_hour
      ? String(Number(Number(costsSummary.suggested_labor_cost_per_hour).toFixed(2)))
      : '';
    const overheadPct = costsSummary?.suggested_overhead_percentage
      ? String(Number(Number(costsSummary.suggested_overhead_percentage).toFixed(1)))
      : '';

    setFormData({
      id: null,
      name: '',
      instructions: '',
      category_id: '',
      yield_amount: '',
      yield_unit: '',
      labor_time_minutes: '',
      labor_cost_per_hour: laborCostPerHour,
      overhead_percentage: overheadPct,
      tax_percentage: '',
      profit_margin_percent: '',
      em_destaque: false,
      ingredientsList: []
    });
    setNewItem({ id: '', type: 'ingredient', quantity: '', unit: '' });
    setModalTab('basic');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (ingredients.length === 0) {
      return toast.warning('Cadastre pelo menos um insumo antes de criar uma receita');
    }

    if (formData.ingredientsList.length === 0) {
      return toast.warning('Adicione pelo menos um ingrediente à receita');
    }

    try {
      const payload = {
        name: formData.name,
        description: '', // Adicionando campo description vazio
        instructions: formData.instructions || '',
        category_id: formData.category_id || null,
        yield_amount: Number(formData.yield_amount),
        yield_unit: formData.yield_unit,
        labor_time_minutes: Number(formData.labor_time_minutes),
        labor_cost_per_hour: Number(formData.labor_cost_per_hour),
        overhead_percentage: Number(formData.overhead_percentage),
        profit_margin_percent: Number(formData.profit_margin_percent),
        tax_percentage: Number(formData.tax_percentage),
        em_destaque: formData.em_destaque || false,
        ingredients: formData.ingredientsList.map(item => ({
          ingredient_id: item.ingredient_id || null,
          sub_recipe_id: item.sub_recipe_id || null,
          quantity: item.quantity,
          unit: item.unit
        }))
      };

      if (formData.id) {
        await axios.put(`/api/recipes/${formData.id}`, payload);
      } else {
        await axios.post('/api/recipes', payload);
      }

      setIsModalOpen(false);
      resetForm();
      fetchRecipes();
      refreshUsage();
      toast.success('Receita salva com sucesso!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error: any) {
      const msg = getApiError(error, 'Erro ao salvar receita');
      if (isProPlanError(error)) {
        setProModalMessage(msg);
        setIsProModalOpen(true);
      }
      toast.error(msg);
    }
  };

  const openRecipeDetails = async (recipe: Recipe) => {
    try {
      const res = await axios.get(`/api/recipes/${recipe.id}`);
      setSelectedRecipe(res.data);
    } catch (error) {
      toast.error('Erro ao carregar detalhes da receita');
    }
  };

  const handleEdit = async (recipe: Recipe) => {
    try {
      // Buscar os detalhes completos da receita incluindo ingredientes
      const res = await axios.get(`/api/recipes/${recipe.id}`);
      const recipeData = res.data;

      // Preencher o formulário com os dados da receita
      setFormData({
        id: recipe.id,
        name: recipe.name,
        instructions: recipe.instructions || '',
        category_id: recipe.category_id?.toString() || '',
        yield_amount: Number(recipe.yield_amount).toString(),
        yield_unit: recipe.yield_unit,
        labor_time_minutes: Number(recipe.labor_time_minutes).toString(),
        labor_cost_per_hour: Number(recipe.labor_cost_per_hour).toString(),
        overhead_percentage: Number(recipe.overhead_percentage).toString(),
        profit_margin_percent: Number(recipe.profit_margin_percent).toString(),
        tax_percentage: recipe.tax_percentage ? Number(recipe.tax_percentage).toString() : '0',
        em_destaque: recipe.em_destaque || false,
        ingredientsList: recipeData.ingredients.map((ing: any) => ({
          ingredient_id: ing.ingredient_id,
          sub_recipe_id: ing.sub_recipe_id,
          quantity: Number(ing.quantity).toString(),
          unit: ing.unit || ing.ri_unit,
          display_name: ing.ingredient_name || ing.sub_recipe_name || ing.name,
          ingredient_unit: ing.ingredient_unit || ing.sub_recipe_unit || ing.unit,
          ingredient_price: ing.ingredient_price || (ing.total_cost / ing.yield_amount) || ing.price_unit,
          cost: ing.cost
        }))
      });

      setIsModalOpen(true);
    } catch (error) {
      toast.error('Erro ao carregar receita para edição');
      console.error(error);
    }
  };

  const openDeleteModal = (id: number) => {
    setRecipeToDelete(id);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!recipeToDelete) return;
    try {
      await axios.delete(`/api/recipes/${recipeToDelete}`);
      fetchRecipes();
      refreshUsage();
      toast.success('Receita excluída com sucesso!');
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao excluir receita');
    } finally {
      setDeleteModalOpen(false);
      setRecipeToDelete(null);
    }
  };

  const filteredRecipes = recipes.filter(r =>
    r.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Minhas Receitas"
        subtitle={
          usageLoaded
            ? (isPro
              ? `Fichas técnicas e precificação · Plano Pro (${usage.recipes} receitas · ilimitado)`
              : `Fichas técnicas e precificação · Plano Grátis (${usage.recipes}/${limits.recipes})`)
            : "Fichas técnicas e precificação"
        }
        action={{
          label: "Nova Receita",
          onClick: () => {
            if (usageLoaded && !isPro && usage.recipes >= limits.recipes) {
              setProModalMessage(`Você atingiu o limite de ${limits.recipes} receitas do plano gratuito (${usage.recipes}/${limits.recipes}). Faça o upgrade para o Plano Pro para receitas ilimitadas!`);
              setIsProModalOpen(true);
              return;
            }
            if (ingredients.length === 0) {
              return toast.warning('Cadastre pelo menos um insumo antes de criar uma receita');
            }
            resetForm();
            setIsModalOpen(true);
          },
          icon: Plus
        }}
      />

      <div className="relative">
        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ad-text-muted)] pointer-events-none">
          <AnimatedLucideIcon icon={Search} animation="bounce" size={17} />
        </div>
        <input
          type="text"
          placeholder="Buscar receitas por nome..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-2 focus:ring-[var(--ad-primary-light)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm shadow-xs transition-all placeholder:text-[var(--ad-text-muted)]"
        />
      </div>

      {loading ? (
        <div className="text-center py-16">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-2 border-[var(--ad-border)] border-t-[var(--ad-primary)]"></div>
          <p className="text-[var(--ad-text-muted)] mt-4 text-sm font-medium">Carregando receitas artesanais...</p>
        </div>
      ) : filteredRecipes.length === 0 ? (
        <div className="text-center py-16 px-6 bg-[var(--ad-surface)] rounded-2xl border border-[var(--ad-border)] shadow-xs max-w-lg mx-auto">
          <div className="w-16 h-16 mx-auto mb-4 bg-[var(--ad-primary-light)] border border-[var(--ad-primary-muted)] rounded-2xl flex items-center justify-center text-[var(--ad-primary)] shadow-xs">
            <AnimatedLucideIcon icon={ChefHat} animation="tilt" size={32} />
          </div>
          <h3 className="text-base font-semibold text-[var(--ad-text)] mb-1.5">
            {searchTerm ? 'Nenhuma receita encontrada' : 'Nenhuma receita no ateliê ainda'}
          </h3>
          <p className="text-xs text-[var(--ad-text-secondary)] mb-6 max-w-xs mx-auto leading-relaxed">
            {searchTerm ? 'Tente buscar com outro termo ou limpe a busca' : 'Cadastre sua primeira receita com ficha técnica detalhada e cálculo automático de custos e lucro.'}
          </p>
          {!searchTerm && (
            <button
              onClick={() => { resetForm(); setIsModalOpen(true); }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--ad-primary)] text-white font-medium hover:bg-[var(--ad-primary-hover)] transition-all shadow-xs text-sm"
            >
              <AnimatedLucideIcon icon={Plus} animation="bounce" size={16} />
              Criar Nova Receita
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <AnimatePresence>
            {filteredRecipes.map((recipe, i) => (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                key={recipe.id}
                className="bg-[var(--ad-surface)] rounded-2xl border border-[var(--ad-border)] hover:border-[var(--ad-primary-muted)] hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col group"
              >
                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex justify-between items-start mb-3">
                    <div className="w-10 h-10 bg-[var(--ad-primary-light)] border border-[var(--ad-primary-muted)] rounded-xl flex items-center justify-center text-[var(--ad-primary)] shadow-xs transition-transform group-hover:scale-105">
                      <AnimatedLucideIcon icon={ChefHat} animation="tilt" size={18} />
                    </div>
                    <span className="bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border border-emerald-200 uppercase tracking-wide">
                      {Number(recipe.profit_margin_percent).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% Lucro
                    </span>
                  </div>

                  <h3 className="font-semibold text-base text-[var(--ad-text)] mb-1 line-clamp-1 tracking-tight">
                    {recipe.name}
                  </h3>

                  <div className="flex items-center gap-2 mb-4">
                    {recipe.category_name && (
                      <span
                        className="inline-block text-[10px] px-2 py-0.5 rounded-full font-medium text-white shadow-xs"
                        style={{ backgroundColor: recipe.category_color || '#65635e' }}
                      >
                        {recipe.category_name}
                      </span>
                    )}
                    <span className="text-[11px] text-[var(--ad-text-muted)] flex items-center gap-1 font-medium">
                      <AnimatedLucideIcon icon={Package} animation="float" size={12} />
                      {formatQuantity(recipe.yield_amount)} {
                        recipe.yield_unit === 'un' || recipe.yield_unit?.toLowerCase().includes('unidade')
                          ? (Number(recipe.yield_amount) === 1 ? 'Unid.' : 'Unid.')
                          : recipe.yield_unit
                      }
                    </span>
                  </div>

                  <div className="space-y-2 bg-[var(--ad-surface-alt)] p-3.5 rounded-xl border border-[var(--ad-border-subtle)] mt-auto">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--ad-text-secondary)] font-medium">Custo Total</span>
                      <span className="font-semibold text-[var(--ad-text)] tabular-nums">{formatCurrency(Number(recipe.total_cost))}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--ad-text-secondary)] font-medium">Custo Unitário</span>
                      <span className="font-semibold text-[var(--ad-text)] tabular-nums">{formatCurrency(Number(recipe.unit_cost))}</span>
                    </div>
                    <div className="pt-2 border-t border-[var(--ad-border)] flex justify-between items-center">
                      <span className="text-[10px] font-semibold text-[var(--ad-text-muted)] uppercase tracking-wider">Venda Sugerida</span>
                      <span className="text-base font-bold text-emerald-600 tabular-nums">
                        {formatCurrency(technicalPrice(Number(recipe.unit_cost), Number(recipe.profit_margin_percent), Number(recipe.tax_percentage || 0)))}
                      </span>
                    </div>
                  </div>

                  {/* Botões de ação com micro-interações */}
                  <div className="flex justify-end gap-1.5 mt-4 pt-3 border-t border-[var(--ad-border-subtle)]">
                    <button
                      onClick={() => handleEdit(recipe)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--ad-text-secondary)] hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all border border-transparent hover:border-blue-100"
                      title="Editar ficha técnica"
                    >
                      <AnimatedLucideIcon icon={Pencil} animation="wiggle" size={14} />
                      <span>Editar</span>
                    </button>
                    <button
                      onClick={() => openDeleteModal(recipe.id)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--ad-text-secondary)] hover:text-red-600 hover:bg-red-50 rounded-xl transition-all border border-transparent hover:border-red-100"
                      title="Excluir receita"
                    >
                      <AnimatedLucideIcon icon={Trash2} animation="swing" size={14} />
                      <span>Excluir</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Modal - Nova Receita */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[var(--ad-surface)] rounded-xl w-full max-w-3xl shadow-xl max-h-[90vh] flex flex-col overflow-hidden"
            >
              <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
                {/* Cabeçalho */}
                <div className="flex-shrink-0 border-b border-[var(--ad-border)] p-5">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold text-[var(--ad-text)]">
                      {formData.id ? 'Editar Receita' : 'Nova Receita'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="p-1.5 text-[var(--ad-text-muted)] hover:bg-[var(--ad-surface-alt)] rounded-md transition-colors"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Tab bar */}
                  <div className="flex gap-1.5 bg-[var(--ad-surface-alt)] p-1.5 rounded-2xl border border-[var(--ad-border-subtle)]">
                    {([
                      { id: 'basic', label: 'Básico', icon: FileText, animation: 'wiggle' as const },
                      { id: 'ingredients', label: 'Ingredientes', icon: ChefHat, animation: 'tilt' as const },
                      { id: 'pricing', label: 'Precificação', icon: DollarSign, animation: 'bounce' as const },
                    ] as const).map(tab => {
                      const Icon = tab.icon;
                      const isActive = modalTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setModalTab(tab.id)}
                          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${isActive ? 'bg-[var(--ad-surface)] text-[var(--ad-text)] shadow-xs border border-[var(--ad-border-subtle)]' : 'text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)]'}`}
                        >
                          <AnimatedLucideIcon icon={Icon} animation={tab.animation} size={15} isActive={isActive} />
                          <span className="hidden sm:inline">{tab.label}</span>
                          {tab.id === 'ingredients' && formData.ingredientsList.length > 0 && (
                            <span className="bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded-full text-[10px] font-bold ml-1">
                              {formData.ingredientsList.length}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5">
                  <div className="max-w-2xl mx-auto space-y-5">
                    {/* ─── ABA 1: BÁSICO ─── */}
                    <div className={modalTab === 'basic' ? 'space-y-5' : 'hidden'}>
                      <div>
                        <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Nome da Receita</label>
                        <input
                          type="text"
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm"
                          required
                          placeholder="Ex: Bolo de Cenoura"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Modo de Preparo</label>
                        <textarea
                          value={formData.instructions}
                          onChange={(e) => setFormData({ ...formData, instructions: e.target.value })}
                          className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm min-h-[100px] resize-y"
                          placeholder="Opcional"
                        />
                      </div>

                      <div className="space-y-2">
                        <Select
                          label="Categoria"
                          value={formData.category_id}
                          onChange={handleCategorySelect}
                          options={[
                            { value: '', label: 'Sem categoria' },
                            ...categories.map(cat => ({ value: cat.id.toString(), label: cat.name })),
                            { value: '__CREATE_NEW__', label: '+ Nova Categoria' }
                          ]}
                        />
                      </div>

                      <label className="flex items-center gap-3 p-3 border border-[var(--ad-border)] rounded-md cursor-pointer hover:bg-[var(--ad-surface-alt)] transition-colors">
                        <input
                          type="checkbox"
                          checked={formData.em_destaque || false}
                          onChange={(e) => setFormData({ ...formData, em_destaque: e.target.checked })}
                          className="w-4 h-4 rounded border-gray-300 text-[var(--ad-primary)] focus:ring-[var(--ad-primary)]"
                        />
                        <div>
                          <span className="text-sm font-medium text-[var(--ad-text)] flex items-center gap-1"><Star size={14} className="text-yellow-500" /> Destaque no Cardápio</span>
                        </div>
                      </label>

                      <button
                        type="button"
                        onClick={() => setModalTab('ingredients')}
                        className="w-full py-2.5 rounded-md bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] font-medium text-sm hover:text-[var(--ad-text)] transition-colors flex items-center justify-center gap-2"
                      >
                        Próximo: Ingredientes
                      </button>
                    </div>

                    {/* ─── ABA 2: INGREDIENTES ─── */}
                    <div className={modalTab === 'ingredients' ? 'space-y-5' : 'hidden'}>
                      <div className="flex flex-col sm:flex-row gap-3 items-end">
                        <div className="flex-1 w-full">
                          <Select
                            label="Insumo ou Receita-base"
                            value={newItem.id ? `${newItem.type}:${newItem.id}` : ''}
                            onChange={(val) => {
                              if (!val) { setNewItem({ ...newItem, id: '', type: 'ingredient' }); return; }
                              const [type, id] = val.split(':');
                              let baseUnit = '';
                              if (type === 'ingredient') {
                                const ing = ingredients.find(i => i.id === Number(id));
                                baseUnit = ing?.unit || '';
                              } else {
                                const sub = recipes.find(r => r.id === Number(id));
                                baseUnit = sub?.yield_unit || '';
                              }
                              setNewItem({ ...newItem, id, type: type as any, unit: baseUnit || newItem.unit });
                            }}
                            options={[
                              { value: '', label: 'Selecione...' },
                              { label: '--- INSUMOS ---', value: 'disabled_1', disabled: true },
                              ...ingredients.map(ing => ({ value: `ingredient:${ing.id}`, label: `${ing.name} (${ing.unit})` })),
                              { label: '--- SUB-RECEITAS ---', value: 'disabled_2', disabled: true },
                              ...recipes.filter(r => r.id !== formData.id).map(r => ({ value: `recipe:${r.id}`, label: `${r.name} (${r.yield_unit})` }))
                            ]}
                          />
                        </div>
                        <div className="w-full sm:w-28">
                          <Select
                            label="Medida"
                            value={newItem.unit}
                            onChange={(val) => setNewItem({ ...newItem, unit: val })}
                            options={[
                              { value: '', label: 'Unid...' },
                              ...AVAILABLE_UNITS.map(u => ({ value: u, label: u }))
                            ]}
                          />
                        </div>
                        <div className="w-full sm:w-24">
                          <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Qtd</label>
                          <input
                            type="number" step="0.001" min="0"
                            value={newItem.quantity}
                            onChange={(e) => setNewItem({ ...newItem, quantity: e.target.value })}
                            className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none text-sm tabular-nums"
                            placeholder="0"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={addIngredientToList}
                          className="w-full sm:w-auto px-4 py-2 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] text-[var(--ad-text)] rounded-md hover:bg-gray-100 transition-colors font-medium text-sm"
                        >
                          Adicionar
                        </button>
                      </div>

                      <div className="space-y-2 max-h-64 overflow-y-auto pr-2 custom-scrollbar border border-[var(--ad-border-subtle)] rounded-md p-2 bg-[var(--ad-surface-alt)]">
                        {formData.ingredientsList.map((item, index) => (
                          <div key={index} className="flex justify-between items-center bg-[var(--ad-surface)] p-2.5 rounded border border-[var(--ad-border)]">
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-[var(--ad-text)] text-sm truncate flex items-center gap-2">
                                {item.display_name}
                                {item.sub_recipe_id && <span className="text-[9px] bg-blue-100 text-blue-700 px-1 py-0.5 rounded font-bold uppercase tracking-wider">Sub</span>}
                              </p>
                              <p className="text-xs text-[var(--ad-text-muted)]">{item.quantity} {item.unit}</p>
                            </div>
                            <div className="flex items-center gap-3 flex-shrink-0">
                              <p className="font-medium text-[var(--ad-text)] text-sm tabular-nums">{formatCurrency(Number(item.cost || 0))}</p>
                              <button
                                type="button"
                                onClick={() => removeIngredient(index)}
                                className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                                title="Remover item"
                              >
                                <AnimatedLucideIcon icon={Trash2} animation="swing" size={15} />
                              </button>
                            </div>
                          </div>
                        ))}
                        {formData.ingredientsList.length === 0 && (
                          <div className="text-center py-8 text-[var(--ad-text-muted)]">
                            <p className="text-xs">Nenhum item adicionado.</p>
                          </div>
                        )}
                      </div>

                      <div className="flex justify-between items-center bg-[var(--ad-surface-alt)] p-3 rounded-md border border-[var(--ad-border)]">
                        <span className="text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider">Custo Insumos</span>
                        <span className="text-lg font-bold text-[var(--ad-text)] tabular-nums">{formatCurrency(ingredientsCost)}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setModalTab('pricing')}
                        className="w-full py-2.5 rounded-md bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] font-medium text-sm hover:text-[var(--ad-text)] transition-colors flex items-center justify-center gap-2"
                      >
                        Próximo: Precificação
                      </button>
                    </div>

                    {/* ─── ABA 3: PRECIFICAÇÃO ─── */}
                    <div className={modalTab === 'pricing' ? 'space-y-5' : 'hidden'}>
                      <div className="space-y-4 bg-[var(--ad-surface-alt)] p-4 rounded-md border border-[var(--ad-border)]">
                        <div>
                          <p className="text-xs font-semibold text-[var(--ad-text)] uppercase tracking-wider mb-2">Rendimento</p>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Quantidade</label>
                              <input
                                type="number" min="1"
                                value={formData.yield_amount}
                                onChange={(e) => setFormData({ ...formData, yield_amount: e.target.value })}
                                className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none text-sm tabular-nums"
                                required
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Unid. Venda</label>
                              <input
                                type="text"
                                value={formData.yield_unit}
                                onChange={(e) => setFormData({ ...formData, yield_unit: e.target.value })}
                                className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none text-sm"
                                required
                                placeholder="un, pote..."
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-4 bg-[var(--ad-surface-alt)] p-4 rounded-md border border-[var(--ad-border)]">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Preparo (min)</label>
                            <input
                              type="number" min="0"
                              value={formData.labor_time_minutes}
                              onChange={(e) => setFormData({ ...formData, labor_time_minutes: e.target.value })}
                              className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none text-sm tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Mão de obra (R$/h)</label>
                            <input
                              type="number" min="0" step="0.01"
                              value={formData.labor_cost_per_hour}
                              onChange={(e) => setFormData({ ...formData, labor_cost_per_hour: e.target.value })}
                              className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none text-sm tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Custo Extra/Var (%)</label>
                            <input
                              type="number" min="0" max="100" step="0.1"
                              value={formData.overhead_percentage}
                              onChange={(e) => setFormData({ ...formData, overhead_percentage: e.target.value })}
                              className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none text-sm tabular-nums"
                            />
                            <p className="text-[11px] text-[var(--ad-text-muted)] mt-1">Ex.: gás, luz e embalagem (10% a 20%)</p>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Taxas Venda (%)</label>
                            <input
                              type="number" min="0" max="100" step="0.1"
                              value={formData.tax_percentage}
                              onChange={(e) => setFormData({ ...formData, tax_percentage: e.target.value })}
                              className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none text-sm tabular-nums"
                            />
                            <p className="text-[11px] text-[var(--ad-text-muted)] mt-1">Ex.: taxa da maquininha, Pix ou iFood (3% a 12%)</p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[var(--ad-border-subtle)] flex justify-between items-center">
                          <span className="text-xs font-semibold text-[var(--ad-text-secondary)] uppercase">Custo Total (Produção)</span>
                          <span className="text-base font-bold text-[var(--ad-text)] tabular-nums">{formatCurrency(totalCost)}</span>
                        </div>
                      </div>

                      <div className="bg-green-50 p-4 rounded-md border border-green-200">
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold text-green-800 uppercase">Margem de Lucro (%)</label>
                          <input
                            type="number" min="0" max="99" step="0.1"
                            value={formData.profit_margin_percent}
                            onChange={(e) => setFormData({ ...formData, profit_margin_percent: e.target.value })}
                            className="w-20 px-2 py-1.5 rounded border border-green-300 outline-none text-center font-bold text-sm tabular-nums text-green-900 bg-white"
                          />
                        </div>
                        <p className="text-[11px] text-green-800/90 mb-3">
                          Ex.: com 60% de margem, de cada R$ 10 vendidos sobram R$ 6 antes das contas fixas.
                        </p>
                        <div className="flex justify-between items-end border-t border-green-200/50 pt-2">
                          <div>
                            <p className="text-[10px] text-green-700 uppercase font-semibold">Preço Venda Sugerido</p>
                            <p className="text-xs text-green-600">por {formData.yield_unit || 'unid'}</p>
                          </div>
                          <span className="text-xl font-bold text-green-700 tabular-nums">{formatCurrency(pricePerUnit)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Botões Fixos no Bottom */}
                <div className="flex-shrink-0 border-t border-[var(--ad-border)] p-4 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 py-2 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md hover:bg-[var(--ad-surface-alt)] font-medium transition-colors text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 text-white bg-[var(--ad-primary)] rounded-md hover:bg-[var(--ad-primary-hover)] font-medium transition-colors text-sm"
                  >
                    {formData.id ? 'Salvar Alterações' : 'Criar Receita'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mini Modal - Criar Categoria Inline */}
      <AnimatePresence>
        {showCategoryModal && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[60] p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="bg-[var(--ad-surface)] rounded-xl w-full max-w-xs shadow-xl"
            >
              <div className="p-5">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-sm font-semibold text-[var(--ad-text)]">Nova Categoria</h3>
                  <button onClick={() => setShowCategoryModal(false)} className="text-[var(--ad-text-muted)] hover:text-[var(--ad-text)]">
                    <X size={16} />
                  </button>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Nome</label>
                    <input
                      type="text"
                      value={newCategory.name}
                      onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                      onKeyDown={(e) => e.key === 'Enter' && createCategoryInline()}
                      className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none text-sm"
                      placeholder="Ex: Bolos"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Cor</label>
                    <div className="flex gap-2">
                      <input
                        type="color"
                        value={newCategory.color}
                        onChange={(e) => setNewCategory({ ...newCategory, color: e.target.value })}
                        className="w-10 h-8 rounded border border-[var(--ad-border)] cursor-pointer"
                      />
                      <input
                        type="text"
                        value={newCategory.color}
                        onChange={(e) => setNewCategory({ ...newCategory, color: e.target.value })}
                        className="flex-1 px-3 py-1.5 rounded-md border border-[var(--ad-border)] outline-none text-xs font-mono uppercase"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => setShowCategoryModal(false)}
                      className="flex-1 py-1.5 text-xs font-medium text-[var(--ad-text-secondary)] bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] rounded-md hover:bg-gray-100"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={createCategoryInline}
                      disabled={creatingCategory || !newCategory.name.trim()}
                      className="flex-1 py-1.5 text-xs font-medium text-white bg-[var(--ad-primary)] rounded-md hover:bg-[var(--ad-primary-hover)] disabled:opacity-50"
                    >
                      Criar
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Confirmação Exclusão */}
      <AnimatePresence>
        {deleteModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--ad-surface)] rounded-xl shadow-xl max-w-sm w-full p-6 text-center"
            >
              <div className="w-12 h-12 bg-red-50 border border-red-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <AnimatedLucideIcon icon={AlertCircle} animation="wiggle" size={24} className="text-red-500" />
              </div>
              <h3 className="text-base font-semibold text-[var(--ad-text)] mb-2">Excluir Receita?</h3>
              <p className="text-sm text-[var(--ad-text-secondary)] mb-6">
                A receita será removida permanentemente. Tem certeza?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setDeleteModalOpen(false)}
                  className="flex-1 py-2 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] hover:bg-[var(--ad-surface-alt)] rounded-xl font-medium text-sm transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDelete}
                  className="flex-1 py-2 text-white bg-red-600 hover:bg-red-700 rounded-xl font-medium text-sm transition-colors flex justify-center items-center gap-2 shadow-xs"
                >
                  <AnimatedLucideIcon icon={Trash2} animation="bounce" size={16} />
                  Sim, Excluir
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ProUpgradeModal
        isOpen={isProModalOpen}
        onClose={() => setIsProModalOpen(false)}
        message={proModalMessage}
      />
    </div>
  );
}
