import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Plus,
  Search,
  Package,
  AlertCircle,
  Trash2,
  Pencil,
  Tag,
  TrendingUp,
  X,
  Lightbulb,
  Sparkles,
  UtensilsCrossed
} from 'lucide-react';
import AnimatedLucideIcon from '../components/ui/AnimatedIcon';
import { motion, AnimatePresence } from 'framer-motion';
import Select from '../components/ui/Select';
import PageHeader from '../components/ui/PageHeader';
import { useToast } from '../context/ToastContext';
import ProUpgradeModal from '../components/ProUpgradeModal';
import { formatCurrency, formatIngredientUnitPrice } from '../utils/format';
import { getApiError, isProPlanError } from '../utils/apiError';
import { usePlanUsage } from '../hooks/usePlanUsage';

interface Category {
  id: number;
  name: string;
  color: string;
}

interface Ingredient {
  id: number;
  name: string;
  price_unit: number;
  unit: 'kg' | 'g' | 'L' | 'ml' | 'un';
  stock_quantity: number;
  min_stock_alert: number;
  category_id?: number;
  category_name?: string;
  category_color?: string;
  type: 'ingredient' | 'packaging' | 'decoration';
}

export default function Ingredients() {
  const toast = useToast();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProModalOpen, setIsProModalOpen] = useState(false);
  const [proModalMessage, setProModalMessage] = useState<string | undefined>(undefined);
  const { isPro, usage, limits, loaded: usageLoaded, refreshUsage } = usePlanUsage();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'ingredient' | 'packaging' | 'decoration'>('ingredient');

  // Modal de confirmação de exclusão
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [ingredientToDelete, setIngredientToDelete] = useState<number | null>(null);

  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryColor, setNewCategoryColor] = useState('#3b82f6');
  const [loading, setLoading] = useState(true);

  // Form State
  const [formData, setFormData] = useState({
    id: null as number | null,
    name: '',
    unit: 'g' as 'kg' | 'g' | 'L' | 'ml' | 'un',
    package_price: '',
    package_amount: '',
    initial_packages: '',
    min_stock_alert: '',
    category_id: '',
    type: 'ingredient' as 'ingredient' | 'packaging' | 'decoration'
  });

  const fetchIngredients = async () => {
    try {
      const res = await axios.get('/api/ingredients');
      setIngredients(res.data);
    } catch (error) {
      console.error('Erro ao carregar ingredientes:', error);
      toast.error('Erro ao carregar ingredientes');
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const res = await axios.get('/api/categories?type=stock');
      setCategories(res.data);
    } catch (error) {
      console.error('Erro ao carregar categorias:', error);
    }
  };

  useEffect(() => {
    fetchIngredients();
    fetchCategories();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      // Validação
      if (!formData.name.trim()) {
        toast.warning('Nome do ingrediente é obrigatório');
        return;
      }
      if (!formData.package_price || parseFloat(formData.package_price) <= 0) {
        toast.warning('Preço do pacote deve ser maior que zero');
        return;
      }
      if (!formData.package_amount || parseFloat(formData.package_amount) <= 0) {
        toast.warning('Quantidade do pacote deve ser maior que zero');
        return;
      }

      // Calcular price_unit (preço por unidade base)
      const packagePrice = parseFloat(formData.package_price);
      const packageAmount = parseFloat(formData.package_amount);
      const price_unit = packagePrice / packageAmount;

      const payload = {
        name: formData.name.trim(),
        price_unit: price_unit,
        unit: formData.unit,
        min_stock_alert: formData.min_stock_alert ? parseFloat(formData.min_stock_alert) : 0,
        category_id: formData.category_id ? parseInt(formData.category_id) : null,
        type: formData.type
      };

      if (formData.id) {
        // Editar ingrediente existente
        await axios.put(`/api/ingredients/${formData.id}`, payload);
        setIsModalOpen(false);
        resetForm();
        fetchIngredients();
      } else {
        // Criar novo ingrediente
        const res = await axios.post('/api/ingredients', payload);
        const newIngredientId = res.data.id;

        // Se informou pacotes iniciais, adicionar ao estoque
        if (formData.initial_packages && parseFloat(formData.initial_packages) > 0) {
          const initialPackages = parseFloat(formData.initial_packages);
          const totalStock = initialPackages * packageAmount;

          await axios.post('/api/stock/movement', {
            ingredient_id: newIngredientId,
            type: 'IN',
            quantity: totalStock,
            notes: `Estoque inicial: ${initialPackages} pacote(s)`
          });
        }

        setIsModalOpen(false);
        resetForm();
        fetchIngredients();
        refreshUsage();
        toast.success('Ingrediente salvo com sucesso!');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (error: any) {
      console.error('Erro ao salvar:', error);
      const msg = getApiError(error, 'Erro ao salvar ingrediente');
      if (isProPlanError(error)) {
        setProModalMessage(msg);
        setIsProModalOpen(true);
      } else {
        toast.error(msg);
      }
    }
  };

  const openDeleteModal = (id: number) => {
    setIngredientToDelete(id);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!ingredientToDelete) return;
    try {
      await axios.delete(`/api/ingredients/${ingredientToDelete}`);
      fetchIngredients();
      refreshUsage();
      toast.success('Ingrediente excluído com sucesso!');
    } catch (error: any) {
      if (error.response?.data?.error) {
        toast.error(error.response.data.error);
      } else {
        toast.error('Erro ao excluir ingrediente');
      }
    } finally {
      setDeleteModalOpen(false);
      setIngredientToDelete(null);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      const token = localStorage.getItem('token');
      const res = await axios.post('/api/categories', {
        name: newCategoryName,
        type: 'ingredient',
        color: newCategoryColor
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchCategories();
      setFormData({ ...formData, category_id: res.data.id });
      setIsCategoryModalOpen(false);
      setNewCategoryName('');
      setNewCategoryColor('#3b82f6');
      toast.success('Categoria criada!');
    } catch (error) {
      toast.error('Erro ao criar categoria');
    }
  };

  const resetForm = () => {
    setFormData({
      id: null,
      name: '',
      unit: 'g',
      package_price: '',
      package_amount: '',
      initial_packages: '',
      min_stock_alert: '',
      category_id: '',
      type: 'ingredient' as 'ingredient' | 'packaging' | 'decoration'
    });
  };

  const handleEdit = (ing: any) => {
    // Para edição, vamos usar valores padrão de pacote
    // O usuário pode ajustar o preço unitário através do preço/quantidade do pacote
    setFormData({
      id: ing.id,
      name: ing.name,
      unit: ing.unit,
      package_price: Number(ing.price_unit).toString(), // Simplificado para edição
      package_amount: '1',
      initial_packages: '',
      min_stock_alert: Number(ing.min_stock_alert).toString(),
      category_id: ing.category_id?.toString() || '',
      type: ing.type || 'ingredient'
    });
    setIsModalOpen(true);
  };

  const normalizeString = (str: string) => {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  };

  const filteredIngredients = ingredients.filter(ing => {
    const matchTab = (ing.type === activeTab || (!ing.type && activeTab === 'ingredient'));
    const matchSearch = normalizeString(ing.name).includes(normalizeString(searchTerm));
    const matchCategory = filterCategory === '' || ing.category_id?.toString() === filterCategory;
    return matchTab && matchSearch && matchCategory;
  });

  // Estoque total calculado
  const calculatedTotalStock = formData.initial_packages && formData.package_amount
    ? (parseFloat(formData.initial_packages) * parseFloat(formData.package_amount))
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Meus Itens"
        subtitle={
          usageLoaded
            ? (isPro
              ? `Gerencie produtos e embalagens · Plano Pro (${usage.ingredients} insumos · ilimitado)`
              : `Gerencie produtos e embalagens · Plano Grátis (${usage.ingredients}/${limits.ingredients})`)
            : "Gerencie produtos e embalagens"
        }
        action={{
          label: "Novo Item",
          onClick: () => {
            if (usageLoaded && !isPro && usage.ingredients >= limits.ingredients) {
              setProModalMessage(`Você atingiu o limite de ${limits.ingredients} insumos do plano gratuito (${usage.ingredients}/${limits.ingredients}). Faça o upgrade para o Plano Pro para cadastros ilimitados!`);
              setIsProModalOpen(true);
              return;
            }
            resetForm();
            setIsModalOpen(true);
          },
          icon: Plus
        }}
      />

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ad-text-muted)] pointer-events-none">
            <AnimatedLucideIcon icon={Search} animation="bounce" size={17} />
          </div>
          <input
            type="text"
            placeholder={`Buscar ${activeTab === 'ingredient' ? 'ingrediente' : activeTab === 'packaging' ? 'embalagem' : 'decoração'} por nome...`}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-3 rounded-2xl border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-2 focus:ring-[var(--ad-primary-light)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm shadow-xs transition-all placeholder:text-[var(--ad-text-muted)]"
          />
        </div>
        <div className="md:w-64 shrink-0">
          <div className="relative h-full">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ad-text-muted)] pointer-events-none">
              <AnimatedLucideIcon icon={Tag} animation="swing" size={17} />
            </div>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full h-full pl-10 pr-8 py-3 rounded-2xl border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-2 focus:ring-[var(--ad-primary-light)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm appearance-none cursor-pointer shadow-xs transition-all"
            >
              <option value="">Todas as Categorias</option>
              {categories.map(cat => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-16">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-2 border-[var(--ad-border)] border-t-[var(--ad-primary)]"></div>
          <p className="text-[var(--ad-text-muted)] mt-4 text-sm font-medium">Carregando itens artesanais...</p>
        </div>
      ) : filteredIngredients.length === 0 && !searchTerm && !filterCategory ? (
        <div className="text-center py-16 px-6 bg-[var(--ad-surface)] rounded-2xl border border-[var(--ad-border)] shadow-xs max-w-lg mx-auto">
          <div className="w-16 h-16 mx-auto mb-4 bg-[var(--ad-primary-light)] border border-[var(--ad-primary-muted)] rounded-2xl flex items-center justify-center text-[var(--ad-primary)] shadow-xs">
            <AnimatedLucideIcon icon={Package} animation="bounce" size={32} />
          </div>
          <h3 className="text-base font-semibold text-[var(--ad-text)] mb-1.5">
            Nenhum item cadastrado
          </h3>
          <p className="text-xs text-[var(--ad-text-secondary)] mb-6 max-w-xs mx-auto leading-relaxed">
            Comece cadastrando seus insumos e embalagens para ter o controle exato do custo de cada receita.
          </p>
          <button
            onClick={() => { resetForm(); setIsModalOpen(true); }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--ad-primary)] text-white font-medium hover:bg-[var(--ad-primary-hover)] transition-all shadow-xs text-sm"
          >
            <AnimatedLucideIcon icon={Plus} animation="bounce" size={16} />
            Adicionar {activeTab === 'ingredient' ? 'Ingrediente' : activeTab === 'packaging' ? 'Embalagem' : 'Decoração'}
          </button>
        </div>
      ) : (
        <div className="bg-[var(--ad-surface)] rounded-2xl border border-[var(--ad-border)] overflow-hidden shadow-xs">
          {/* Tabs */}
          <div className="flex border-b border-[var(--ad-border)] bg-[var(--ad-surface-alt)]/50 p-1.5 gap-1.5">
            {[
              { id: 'ingredient', label: 'Ingredientes', mobileLabel: 'Ingred.', icon: UtensilsCrossed, animation: 'tilt' as const },
              { id: 'packaging', label: 'Embalagens', mobileLabel: 'Embal.', icon: Package, animation: 'bounce' as const },
              { id: 'decoration', label: 'Decorações', mobileLabel: 'Decor.', icon: Sparkles, animation: 'spin' as const }
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              const Icon = tab.icon;

              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`relative flex items-center justify-center gap-2 flex-1 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-all ${isActive ? 'bg-[var(--ad-surface)] text-[var(--ad-primary)] shadow-xs border border-[var(--ad-border-subtle)]' : 'text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)] hover:bg-[var(--ad-surface-alt)]'}`}
                >
                  <AnimatedLucideIcon icon={Icon} animation={tab.animation} size={16} isActive={isActive} />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.mobileLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Lista vazia de pesquisa */}
          {filteredIngredients.length === 0 && (searchTerm || filterCategory) && (
            <div className="text-center py-12">
              <h3 className="text-sm font-medium text-[var(--ad-text)] mb-1">
                Nenhum item encontrado
              </h3>
              <p className="text-sm text-[var(--ad-text-muted)]">
                Tente buscar com outro termo ou filtro
              </p>
            </div>
          )}

          {/* Header da lista */}
          {filteredIngredients.length > 0 && (
            <div className="hidden md:grid grid-cols-12 gap-4 px-6 py-3 bg-[var(--ad-surface-alt)] border-b border-[var(--ad-border-subtle)] text-[10px] font-semibold text-[var(--ad-text-muted)] uppercase tracking-wider">
              <div className="col-span-3">Item</div>
              <div className="col-span-2 text-center">Categoria</div>
              <div className="col-span-2 text-right">Preço/Unid</div>
              <div className="col-span-2 text-right">Estoque</div>
              <div className="col-span-2 text-right">Alerta Mín</div>
              <div className="col-span-1 text-center">Ações</div>
            </div>
          )}

          {/* Lista de ingredientes */}
          <div className="divide-y divide-[var(--ad-border-subtle)]">
            <AnimatePresence>
              {filteredIngredients.map((ing, i) => (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.02 }}
                  key={ing.id}
                  className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 p-4 md:px-6 hover:bg-[var(--ad-surface-alt)] transition-colors"
                >
                  {/* Ingrediente - Mobile/Desktop */}
                  <div className="md:col-span-3 flex items-center gap-3">
                    <div
                      className="w-9 h-9 rounded-xl text-white flex items-center justify-center flex-shrink-0 shadow-xs"
                      style={{ backgroundColor: ing.category_color || '#65635e' }}
                    >
                      {ing.type === 'decoration' ? (
                        <AnimatedLucideIcon icon={Sparkles} animation="spin" size={16} />
                      ) : ing.type === 'packaging' ? (
                        <AnimatedLucideIcon icon={Package} animation="bounce" size={16} />
                      ) : (
                        <AnimatedLucideIcon icon={UtensilsCrossed} animation="tilt" size={16} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-[var(--ad-text)] text-sm truncate">{ing.name}</h3>
                      <p className="text-xs text-[var(--ad-text-muted)] md:hidden">
                        {formatIngredientUnitPrice(Number(ing.price_unit), ing.unit)}
                      </p>
                    </div>
                  </div>

                  {/* Categoria - Desktop only */}
                  <div className="hidden md:flex md:col-span-2 items-center justify-center">
                    {ing.category_name && (
                      <span
                        className="inline-block text-[10px] px-2.5 py-0.5 rounded-full text-white font-medium truncate max-w-full shadow-xs"
                        style={{ backgroundColor: ing.category_color || '#65635e' }}
                      >
                        {ing.category_name}
                      </span>
                    )}
                  </div>

                  {/* Preço - Desktop only */}
                  <div className="hidden md:flex md:col-span-2 items-center justify-end">
                    <span className="font-semibold text-[var(--ad-text)] text-sm tabular-nums">
                      {formatIngredientUnitPrice(Number(ing.price_unit), ing.unit)}
                    </span>
                  </div>

                  {/* Estoque */}
                  <div className="md:col-span-2 flex items-center justify-between md:justify-end">
                    <span className="text-xs text-[var(--ad-text-secondary)] md:hidden font-medium">Estoque:</span>
                    <div className="flex items-center gap-2">
                      <span className={`text-sm tabular-nums font-semibold ${ing.stock_quantity <= ing.min_stock_alert && ing.min_stock_alert > 0 ? 'text-red-600' : 'text-[var(--ad-text)]'}`}>
                        {Number(ing.stock_quantity).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} {ing.unit}
                      </span>
                      {ing.stock_quantity <= ing.min_stock_alert && ing.min_stock_alert > 0 && (
                        <span className="bg-red-50 text-red-700 px-2 py-0.5 rounded-full text-[10px] font-bold border border-red-200 flex items-center gap-1 shadow-xs" title="Estoque baixo">
                          <AnimatedLucideIcon icon={AlertCircle} animation="pulse" size={12} className="text-red-500" />
                          <span>Baixo</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Alerta Mínimo */}
                  <div className="md:col-span-2 flex items-center justify-between md:justify-end">
                    <span className="text-xs text-[var(--ad-text-secondary)] md:hidden font-medium">Mínimo:</span>
                    <span className="text-sm text-[var(--ad-text-muted)] tabular-nums font-medium">
                      {ing.min_stock_alert > 0
                        ? `${Number(ing.min_stock_alert).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${ing.unit}`
                        : '-'
                      }
                    </span>
                  </div>

                  {/* Ações com AnimatedLucideIcon */}
                  <div className="md:col-span-1 flex justify-end md:justify-center gap-1 pt-3 md:pt-0 border-t md:border-t-0 border-[var(--ad-border-subtle)]">
                    <button
                      onClick={() => handleEdit(ing)}
                      className="p-2 text-[var(--ad-text-secondary)] hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
                      title="Editar"
                    >
                      <AnimatedLucideIcon icon={Pencil} animation="wiggle" size={15} />
                    </button>
                    <button
                      onClick={() => openDeleteModal(ing.id)}
                      className="p-2 text-[var(--ad-text-secondary)] hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                      title="Excluir"
                    >
                      <AnimatedLucideIcon icon={Trash2} animation="swing" size={15} />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--ad-surface)] rounded-xl shadow-xl w-full max-w-2xl max-h-[95vh] md:max-h-[90vh] flex flex-col"
            >
              <div className="flex-shrink-0 border-b border-[var(--ad-border)] p-5">
                <div className="flex justify-between items-center">
                  <h3 className="text-lg font-semibold text-[var(--ad-text)]">
                    {formData.id ? 'Editar Item' : 'Novo Item'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="p-1.5 text-[var(--ad-text-muted)] hover:bg-[var(--ad-surface-alt)] rounded-md transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
                <div className="flex-1 overflow-y-auto p-5 space-y-6">
                  {/* Seção 1: Qual insumo */}
                  <section className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-[var(--ad-border-subtle)] pb-2">
                      <span className="w-5 h-5 rounded-full bg-[var(--ad-primary-light)] text-[var(--ad-primary)] flex items-center justify-center text-[10px] font-bold">1</span>
                      <h4 className="font-semibold text-[var(--ad-text)] text-sm">O que você está cadastrando?</h4>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div className="md:col-span-1">
                        <Select
                          label="Tipo"
                          value={formData.type}
                          onChange={(value) => setFormData({ ...formData, type: value as 'ingredient' | 'packaging' })}
                          options={[
                            { value: 'ingredient', label: 'Ingrediente' },
                            { value: 'packaging', label: 'Embalagem' },
                            { value: 'decoration', label: 'Decoração' }
                          ]}
                          required
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Nome do Item</label>
                        <input
                          type="text"
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm"
                          placeholder={formData.type === 'ingredient' ? "Ex: Leite Condensado" : "Ex: Caixa G"}
                          required
                        />
                      </div>
                      <div className="md:col-span-1">
                        <Select
                          label="Unid. Compra"
                          value={formData.unit}
                          onChange={(value) => setFormData({ ...formData, unit: value as any })}
                          options={[
                            { value: 'kg', label: 'kg' },
                            { value: 'g', label: 'grama' },
                            { value: 'L', label: 'Litro' },
                            { value: 'ml', label: 'ml' },
                            { value: 'un', label: 'Unid.' }
                          ]}
                          required
                        />
                      </div>
                    </div>
                  </section>

                  {/* Seção 2: Preço */}
                  <section className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-[var(--ad-border-subtle)] pb-2">
                      <span className="w-5 h-5 rounded-full bg-[var(--ad-primary-light)] text-[var(--ad-primary)] flex items-center justify-center text-[10px] font-bold">2</span>
                      <h4 className="font-semibold text-[var(--ad-text)] text-sm">Quanto você paga por esse item?</h4>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Tamanho da embalagem comprada</label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.001"
                            min="0"
                            value={formData.package_amount}
                            onChange={(e) => setFormData({ ...formData, package_amount: e.target.value })}
                            className="w-full px-3 pr-12 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm tabular-nums"
                            placeholder="Ex: 1"
                            required
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ad-text-muted)] font-medium text-sm">{formData.unit}</span>
                        </div>
                        <p className="text-xs text-[var(--ad-text-muted)] mt-1">Ex.: pacote de 1 kg por R$ 6,00, ou barra de 250 g</p>
                      </div>
                      <div>
                        <div className="flex justify-between items-center mb-1.5">
                          <label className="block text-sm font-medium text-[var(--ad-text-secondary)]">Valor pago na embalagem</label>
                          {formData.id && (
                            <div className="group relative flex items-center">
                              <AlertCircle size={14} className="text-amber-500 cursor-help" />
                              <div className="absolute bottom-full right-0 mb-2 w-56 p-2 bg-gray-900 text-white text-[10px] rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10 pointer-events-none text-center">
                                Editar o valor aqui substitui completamente o Custo Médio. Para garantir o lucro real, registre novas compras pela aba de Estoque.
                                <div className="absolute top-full right-1.5 border-4 border-transparent border-t-gray-900"></div>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ad-text-muted)] font-medium text-sm">R$</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={formData.package_price}
                            onChange={(e) => setFormData({ ...formData, package_price: e.target.value })}
                            className="w-full pl-9 pr-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm tabular-nums"
                            placeholder="Ex: 6.00"
                            required
                          />
                        </div>
                        <p className="text-xs text-[var(--ad-text-muted)] mt-1">Preço total pago por esta caixa/pacote</p>
                      </div>
                    </div>

                    <details className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
                      <summary className="cursor-pointer font-semibold flex items-center gap-1.5 select-none">
                        <Lightbulb size={15} className="text-amber-600 shrink-0" />
                        <span>Ajuda de medidas (kg, g, xícara e colher)</span>
                      </summary>
                      <div className="mt-2 pt-2 border-t border-amber-200/70 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-amber-900">
                        <p><strong>1 kg</strong> = 1.000 g · <strong>1 L</strong> = 1.000 ml</p>
                        <p><strong>1 lata de leite condensado</strong> = 395 g</p>
                        <p><strong>1 xícara de farinha de trigo</strong> ≈ 120 g</p>
                        <p><strong>1 xícara de açúcar</strong> ≈ 180 g</p>
                        <p><strong>1 colher de sopa (manteiga/açúcar)</strong> ≈ 15 g</p>
                        <p><strong>1 caixinha de creme de leite</strong> = 200 g</p>
                      </div>
                      <p className="mt-1.5 text-[11px] text-amber-800">
                        Dica: cadastre pela embalagem que você compra (ex.: pacote de 1 kg por R$ 6,00) — na receita você pode usar em gramas (g) que o sistema converte sozinho.
                      </p>
                    </details>
                  </section>

                  {/* Seção 3: Estoque */}
                  <section className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-[var(--ad-border-subtle)] pb-2">
                      <span className="w-5 h-5 rounded-full bg-[var(--ad-primary-light)] text-[var(--ad-primary)] flex items-center justify-center text-[10px] font-bold">3</span>
                      <h4 className="font-semibold text-[var(--ad-text)] text-sm">Já quer registrar estoque? <span className="font-normal text-[var(--ad-text-muted)]">(Opcional)</span></h4>
                    </div>

                    {!formData.id && (
                      <div className="bg-blue-50 p-2.5 rounded-md flex gap-2 text-blue-700 text-xs mb-2">
                        <Lightbulb size={16} className="flex-shrink-0 text-amber-500" />
                        <p>Dica: Se você acabou de comprar, preencha para já incluir no estoque. Deixe em branco se quiser cadastrar o estoque depois.</p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {!formData.id && (
                        <div>
                          <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Quantos pacotes comprou?</label>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            value={formData.initial_packages}
                            onChange={(e) => setFormData({ ...formData, initial_packages: e.target.value })}
                            className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm tabular-nums"
                            placeholder="0"
                          />
                          <p className="text-xs text-[var(--ad-text-muted)] mt-1">Deixe vazio ou 0 se não tiver</p>
                        </div>
                      )}

                      {!formData.id && (
                        <div>
                          <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Estoque Total Calculado</label>
                          <div className="relative">
                            <input
                              type="text"
                              value={calculatedTotalStock}
                              readOnly
                              className="w-full px-3 pr-12 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface-alt)] text-[var(--ad-text)] font-semibold text-sm tabular-nums"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ad-text-muted)] font-medium text-sm">{formData.unit}</span>
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Alerta de estoque mínimo</label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.001"
                            min="0"
                            value={formData.min_stock_alert}
                            onChange={(e) => setFormData({ ...formData, min_stock_alert: e.target.value })}
                            className="w-full px-3 pr-12 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm tabular-nums"
                            placeholder="0"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ad-text-muted)] font-medium text-sm">{formData.unit}</span>
                        </div>
                        <p className="text-xs text-[var(--ad-text-muted)] mt-1">Avise quando ficar menor que isso</p>
                      </div>
                    </div>
                  </section>

                  <Select
                    label="Categoria (Opcional)"
                    value={formData.category_id}
                    onChange={(value) => setFormData({ ...formData, category_id: value })}
                    options={[
                      { value: '', label: 'Sem categoria' },
                      ...categories.map(cat => ({ value: cat.id.toString(), label: cat.name }))
                    ]}
                  />
                </div>

                {/* Botões Fixos */}
                <div className="flex-shrink-0 border-t border-[var(--ad-border)] p-4 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 py-2 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] hover:bg-[var(--ad-surface-alt)] rounded-md font-medium text-sm transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 text-white bg-[var(--ad-primary)] hover:bg-[var(--ad-primary-hover)] rounded-md font-medium text-sm transition-colors"
                  >
                    {formData.id ? 'Salvar Alterações' : 'Adicionar Item'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal de Confirmação - Excluir Ingrediente */}
      <AnimatePresence>
        {deleteModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setDeleteModalOpen(false)}>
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
              <h3 className="text-base font-semibold text-[var(--ad-text)] mb-2">Excluir Ingrediente?</h3>
              <p className="text-sm text-[var(--ad-text-secondary)] mb-6">
                O ingrediente será removido permanentemente do estoque. Tem certeza?
              </p>
              <div className="flex gap-3 w-full">
                <button
                  onClick={() => setDeleteModalOpen(false)}
                  className="flex-1 py-2 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] hover:bg-[var(--ad-surface-alt)] rounded-xl font-medium text-sm transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDelete}
                  className="flex-1 py-2 text-white bg-red-600 hover:bg-red-700 rounded-xl font-medium text-sm transition-colors flex items-center justify-center gap-2 shadow-xs"
                >
                  <AnimatedLucideIcon icon={Trash2} animation="bounce" size={16} />
                  Sim, Excluir
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Nova Categoria */}
      <AnimatePresence>
        {isCategoryModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-[60]">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[var(--ad-surface)] rounded-xl w-full max-w-xs p-5 shadow-xl relative"
            >
              <button
                onClick={() => setIsCategoryModalOpen(false)}
                className="absolute top-4 right-4 text-[var(--ad-text-muted)] hover:text-[var(--ad-text)] transition-colors"
              >
                <X size={18} />
              </button>
              <h3 className="text-sm font-semibold text-[var(--ad-text)] mb-4">Nova Categoria</h3>
              <form onSubmit={handleCreateCategory} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Nome</label>
                  <input
                    type="text"
                    required
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    className="w-full px-3 py-2 border border-[var(--ad-border)] rounded-md focus:ring-1 focus:ring-[var(--ad-primary)] focus:border-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm"
                    placeholder="Ex: Laticínios"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Cor</label>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={newCategoryColor}
                      onChange={(e) => setNewCategoryColor(e.target.value)}
                      className="w-10 h-8 rounded border border-[var(--ad-border)] cursor-pointer"
                    />
                    <input
                      type="text"
                      value={newCategoryColor}
                      onChange={(e) => setNewCategoryColor(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-md border border-[var(--ad-border)] outline-none text-xs font-mono uppercase bg-[var(--ad-surface)] text-[var(--ad-text)]"
                    />
                  </div>
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsCategoryModalOpen(false)}
                    className="flex-1 py-1.5 text-xs font-medium text-[var(--ad-text-secondary)] bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] rounded-md hover:bg-gray-100 transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-1.5 text-xs font-medium text-white bg-[var(--ad-primary)] hover:bg-[var(--ad-primary-hover)] rounded-md transition-colors disabled:opacity-50"
                    disabled={!newCategoryName.trim()}
                  >
                    Criar
                  </button>
                </div>
              </form>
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
