import React, { useEffect, useState } from 'react';
import axios from 'axios';
import LoadingSpinner from '../components/LoadingSpinner';
import { Tag, Plus, PencilSimple, Trash, ShoppingBag, Package, WarningCircle } from '@phosphor-icons/react';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';

interface Category {
  id: number;
  name: string;
  color: string;
  type: 'product' | 'stock';
}

type CategoryType = 'product' | 'stock';

export default function Categories() {
  const toast = useToast();
  const [productCategories, setProductCategories] = useState<Category[]>([]);
  const [stockCategories, setStockCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [activeTab, setActiveTab] = useState<CategoryType>('product');
  const [formData, setFormData] = useState({
    id: 0,
    name: '',
    color: '#F772A3',
    type: 'product' as CategoryType
  });

  const fetchCategories = async () => {
    try {
      const [productRes, stockRes] = await Promise.all([
        axios.get('/api/categories?type=product'),
        axios.get('/api/categories?type=stock')
      ]);
      setProductCategories(productRes.data);
      setStockCategories(stockRes.data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (formData.id) {
        await axios.put(`/api/categories/${formData.id}`, formData);
      } else {
        await axios.post('/api/categories', formData);
      }
      fetchCategories();
      setIsModalOpen(false);
      resetForm();
      toast.success('Categoria salva com sucesso!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      toast.error('Erro ao salvar categoria');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await axios.delete(`/api/categories/${id}`);
      fetchCategories();
      setIsDeleteModalOpen(false);
      setCategoryToDelete(null);
      toast.success('Categoria excluída com sucesso!');
    } catch (error) {
      toast.error('Erro ao excluir categoria');
    }
  };

  const openDeleteModal = (category: Category) => {
    setCategoryToDelete(category);
    setIsDeleteModalOpen(true);
  };

  const handleEdit = (category: Category) => {
    setFormData(category);
    setIsModalOpen(true);
  };

  const resetForm = () => {
    setFormData({ id: 0, name: '', color: '#F772A3', type: activeTab });
  };

  const openNewModal = (type: CategoryType) => {
    setFormData({ id: 0, name: '', color: '#F772A3', type });
    setIsModalOpen(true);
  };

  const currentCategories = activeTab === 'product' ? productCategories : stockCategories;

  if (loading) return <LoadingSpinner message="Carregando categorias..." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categorias"
        subtitle="Organize produtos do cardápio e insumos do estoque"
        action={{
          label: `Nova Categoria`,
          onClick: () => openNewModal(activeTab),
          icon: Plus
        }}
      />

      {/* Tabs */}
      <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] overflow-hidden">
        <div className="flex border-b border-[var(--ad-border-subtle)]">
          <button
            onClick={() => setActiveTab('product')}
            className={`flex-1 px-4 sm:px-6 py-3 font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 sm:gap-2 ${activeTab === 'product'
              ? 'bg-[var(--ad-surface)] text-[var(--ad-primary)] border-b-2 border-[var(--ad-primary)]'
              : 'bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)] border-b-2 border-transparent'
              }`}
          >
            <ShoppingBag size={18} />
            <span className="hidden sm:inline">Categorias de Produtos</span>
            <span className="sm:hidden">Produtos</span>
            <span className={`ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${activeTab === 'product' ? 'bg-rose-50 text-[var(--ad-primary)]' : 'bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-muted)]'}`}>
              {productCategories.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('stock')}
            className={`flex-1 px-4 sm:px-6 py-3 font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 sm:gap-2 ${activeTab === 'stock'
              ? 'bg-[var(--ad-surface)] text-blue-600 border-b-2 border-blue-600'
              : 'bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)] border-b-2 border-transparent'
              }`}
          >
            <Package size={18} />
            <span className="hidden sm:inline">Categorias de Estoque</span>
            <span className="sm:hidden">Estoque</span>
            <span className={`ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${activeTab === 'stock' ? 'bg-blue-50 text-blue-700' : 'bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-muted)]'}`}>
              {stockCategories.length}
            </span>
          </button>
        </div>

        <div className="p-4 sm:p-6">
          {/* Info Box */}
          <div className={`mb-5 p-3 rounded-md border-l-2 ${activeTab === 'product'
            ? 'bg-rose-50 border-rose-400'
            : 'bg-blue-50 border-blue-400'
            }`}>
            {activeTab === 'product' ? (
              <div>
                <h4 className="font-semibold text-rose-800 text-sm mb-0.5 flex items-center gap-1.5"><ShoppingBag size={14} /> Categorias de Produtos</h4>
                <p className="text-xs text-rose-700 font-medium">
                  Organize receitas no Cardápio Online. Ex: "Bolos", "Tortas", "Cupcakes", "Docinhos"
                </p>
              </div>
            ) : (
              <div>
                <h4 className="font-semibold text-blue-800 text-sm mb-0.5 flex items-center gap-1.5"><Package size={14} /> Categorias de Estoque</h4>
                <p className="text-xs text-blue-700 font-medium">
                  Organize insumos por tipo. Ex: "Laticínios", "Farinhas", "Frutas", "Chocolates"
                </p>
              </div>
            )}
          </div>

          {/* Categories Grid */}
          {currentCategories.length === 0 ? (
            <div className="bg-[var(--ad-surface-alt)] rounded-md border border-dashed border-[var(--ad-border)] p-12 text-center">
              {activeTab === 'product' ? <ShoppingBag size={32} className="mx-auto mb-3 text-[var(--ad-text-disabled)]" /> : <Package size={32} className="mx-auto mb-3 text-[var(--ad-text-disabled)]" />}
              <p className="text-[var(--ad-text-secondary)] font-medium text-sm">Nenhuma categoria cadastrada</p>
              <p className="text-xs text-[var(--ad-text-muted)] mt-1">
                Crie sua primeira categoria de {activeTab === 'product' ? 'produto' : 'estoque'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {currentCategories.map((category) => (
                <motion.div
                  key={category.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-[var(--ad-surface)] rounded-md border border-[var(--ad-border)] hover:border-[var(--ad-border-hover)] transition-colors p-4 group"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div
                      className="p-2 rounded text-white"
                      style={{ backgroundColor: category.color }}
                    >
                      <Tag size={18} weight="bold" />
                    </div>
                    <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => handleEdit(category)}
                        className="p-1.5 text-[var(--ad-text-muted)] hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                        title="Editar"
                      >
                        <PencilSimple size={16} />
                      </button>
                      <button
                        onClick={() => openDeleteModal(category)}
                        className="p-1.5 text-[var(--ad-text-muted)] hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                        title="Excluir"
                      >
                        <Trash size={16} />
                      </button>
                    </div>
                  </div>

                  <h3 className="font-semibold text-sm text-[var(--ad-text)]">{category.name}</h3>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal Nova/Editar */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[100] p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[var(--ad-surface)] rounded-xl p-5 w-full max-w-sm shadow-xl"
            >
              <h3 className="text-base font-semibold text-[var(--ad-text)] mb-1">
                {formData.id ? 'Editar Categoria' : 'Nova Categoria'}
              </h3>
              <p className="text-xs text-[var(--ad-text-secondary)] mb-5">
                {formData.type === 'product' ?
                  <span className="flex items-center gap-1"><ShoppingBag size={12} /> Categoria de Produto</span> :
                  <span className="flex items-center gap-1"><Package size={12} /> Categoria de Estoque</span>
                }
              </p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider mb-1.5">Nome</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] focus:border-[var(--ad-primary)] outline-none text-sm font-medium transition-colors"
                    placeholder={formData.type === 'product' ? 'Ex: Bolos, Tortas, Cupcakes' : 'Ex: Laticínios, Farinhas'}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider mb-1.5">Cor</label>
                  <div className="flex gap-2 items-center">
                    <input
                      type="color"
                      value={formData.color}
                      onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                      className="h-8 w-12 shrink-0 rounded bg-transparent cursor-pointer p-0 border-0"
                    />
                    <input
                      type="text"
                      value={formData.color}
                      onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                      className="flex-1 min-w-0 px-3 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] focus:border-[var(--ad-primary)] outline-none uppercase text-sm font-medium transition-colors"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-[var(--ad-border)]">
                  <button
                    type="button"
                    onClick={() => { setIsModalOpen(false); resetForm(); }}
                    className="flex-1 px-4 py-2 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md hover:bg-[var(--ad-surface-alt)] font-medium text-xs transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2 text-white bg-[var(--ad-primary)] rounded-md hover:bg-[var(--ad-primary-hover)] font-medium text-xs transition-colors"
                  >
                    {formData.id ? 'Salvar' : 'Criar'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Excluir */}
      <AnimatePresence>
        {isDeleteModalOpen && categoryToDelete && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[200] p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[var(--ad-surface)] rounded-xl p-6 w-full max-w-sm shadow-xl text-center"
            >
              <WarningCircle size={32} className="text-red-500 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-[var(--ad-text)] mb-1">Excluir Categoria?</h3>
              <p className="text-sm text-[var(--ad-text-secondary)] mb-5">Esta ação não pode ser desfeita.</p>

              <div className="mb-6 p-3 bg-[var(--ad-surface-alt)] rounded-md border border-[var(--ad-border-subtle)] text-left">
                <div className="flex items-center gap-2">
                  <div
                    className="p-1.5 rounded text-white"
                    style={{ backgroundColor: categoryToDelete.color }}
                  >
                    <Tag size={16} weight="bold" />
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--ad-text)] text-sm">{categoryToDelete.name}</p>
                    <p className="text-[10px] text-[var(--ad-text-secondary)] flex items-center gap-1 font-medium mt-0.5">
                      {categoryToDelete.type === 'product' ? <><ShoppingBag size={12} /> Produto</> : <><Package size={12} /> Estoque</>}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => { setIsDeleteModalOpen(false); setCategoryToDelete(null); }}
                  className="flex-1 px-4 py-2 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md hover:bg-[var(--ad-surface-alt)] font-medium text-xs transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => handleDelete(categoryToDelete.id)}
                  className="flex-1 px-4 py-2 text-white bg-red-600 rounded-md hover:bg-red-700 font-medium text-xs transition-colors"
                >
                  Sim, Excluir
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
