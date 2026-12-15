import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { ShoppingCart, Printer, ArrowsClockwise, Package, TrendDown, CurrencyDollar, Warning, Lightbulb, Check } from '@phosphor-icons/react';
import { formatCurrency, formatDate } from '../utils/format';
import PageHeader from '../components/ui/PageHeader';

interface ShoppingItem {
  id: number;
  name: string;
  currentStock: number;
  minStock: number;
  quantityNeeded: number;
  unit: string;
  priceUnit: number;
  estimatedCost: number;
}

interface CategoryGroup {
  categoryName: string;
  categoryColor: string;
  items: ShoppingItem[];
}

interface ShoppingListData {
  categories: CategoryGroup[];
  totalItems: number;
  totalEstimatedCost: number;
  generatedAt: string;
}

export default function ShoppingList() {
  const [shoppingList, setShoppingList] = useState<ShoppingListData | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkedItems, setCheckedItems] = useState<Set<number>>(new Set());

  const toggleItem = (id: number) => {
    setCheckedItems(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const pendingCount = shoppingList
    ? shoppingList.categories.reduce((sum, cat) => sum + cat.items.filter(i => !checkedItems.has(i.id)).length, 0)
    : 0;

  const fetchShoppingList = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get('/api/shopping-list/generate', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setShoppingList(response.data);
    } catch (error) {
      console.error('Erro ao gerar lista:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShoppingList();
  }, []);

  const handlePrint = () => {
    window.print();
  };


  return (
    <div className="space-y-6">
      <PageHeader
        title="Lista de Compras"
        subtitle="Ingredientes com estoque baixo"
        action={{
          label: "Imprimir",
          onClick: handlePrint,
          icon: Printer,
          disabled: !shoppingList || shoppingList.totalItems === 0
        }}
        extraActions={
          <button
            onClick={fetchShoppingList}
            disabled={loading}
            className="flex items-center justify-center gap-2 px-4 py-3 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md hover:bg-[var(--ad-surface-alt)] font-semibold transition-all shadow-sm active:scale-95 disabled:opacity-50 min-h-[48px]"
          >
            <ArrowsClockwise size={18} className={loading ? 'animate-spin' : ''} />
            <span>Atualizar</span>
          </button>
        }
      />

      {/* Estatísticas */}
      {shoppingList && shoppingList.totalItems > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[var(--ad-text-secondary)] font-medium">Total de Itens</p>
                <p className="text-xl sm:text-2xl font-bold text-[var(--ad-text)] mt-1">{shoppingList.totalItems}</p>
              </div>
              <div className="p-2.5 sm:p-3 bg-blue-50/50 border border-blue-100 rounded-md">
                <ShoppingCart size={20} className="text-blue-500 sm:w-6 sm:h-6" />
              </div>
            </div>
          </div>

          <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[var(--ad-text-secondary)] font-medium">Custo Estimado</p>
                <p className="text-xl sm:text-2xl font-bold text-[var(--ad-text)] mt-1">
                  {formatCurrency(shoppingList.totalEstimatedCost)}
                </p>
              </div>
              <div className="p-2.5 sm:p-3 bg-green-50/50 border border-green-100 rounded-md">
                <CurrencyDollar size={20} className="text-green-500 sm:w-6 sm:h-6" />
              </div>
            </div>
          </div>

          <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[var(--ad-text-secondary)] font-medium">Categorias</p>
                <p className="text-xl sm:text-2xl font-bold text-[var(--ad-text)] mt-1">{shoppingList.categories.length}</p>
              </div>
              <div className="p-2.5 sm:p-3 bg-purple-50/50 border border-purple-100 rounded-md">
                <Package size={20} className="text-purple-500 sm:w-6 sm:h-6" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lista de Compras */}
      {loading ? (
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-12 text-center">
          <ArrowsClockwise size={48} className="mx-auto text-[var(--ad-text-secondary)] animate-spin mb-4" />
          <p className="text-[var(--ad-text-secondary)]">Gerando lista de compras...</p>
        </div>
      ) : !shoppingList || shoppingList.totalItems === 0 ? (
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-12 text-center">
          <div className="max-w-md mx-auto">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
              <ShoppingCart size={32} className="text-green-600" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-[var(--ad-text)] mb-2">Nenhum item necessário!</h3>
            <p className="text-[var(--ad-text-secondary)] mb-6">
              Ótimas notícias! Todos os seus ingredientes estão com estoque adequado.
              A lista de compras aparecerá aqui quando algum ingrediente atingir o nível mínimo.
            </p>
            <div className="bg-blue-50 border border-blue-100 rounded-md p-4 text-left">
              <p className="text-sm font-semibold text-blue-900 mb-2 flex items-center gap-2">
                <Lightbulb size={16} />
                Como funciona?
              </p>
              <ul className="text-sm text-blue-800 space-y-1">
                <li>• Monitore o estoque na página de Ingredientes</li>
                <li>• Configure alertas mínimos para cada item</li>
                <li>• A lista é gerada automaticamente quando necessário</li>
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Data de geração */}
          <div className="bg-blue-50 border border-blue-100 rounded-md p-4 flex items-center gap-3">
            <Warning size={20} className="text-blue-600 flex-shrink-0" />
            <p className="text-sm text-blue-900">
              <strong className="font-semibold">Lista gerada em:</strong> {formatDate(shoppingList.generatedAt)}
            </p>
          </div>

          {/* Itens por categoria */}
          {shoppingList.categories.map((category, idx) => (
            <div key={idx} className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm overflow-hidden">
              <div
                className="px-6 py-4 font-bold text-white flex justify-between items-center"
                style={{ backgroundColor: category.categoryColor }}
              >
                <span>{category.categoryName}</span>
                <span className="text-sm font-normal opacity-80">
                  {category.items.filter(i => !checkedItems.has(i.id)).length}/{category.items.length} restantes
                </span>
              </div>
              <div className="divide-y divide-[var(--ad-border)]">
                {category.items.map((item) => {
                  const isChecked = checkedItems.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--ad-surface-alt)] transition-colors cursor-pointer ${isChecked ? 'opacity-50' : ''}`}
                      onClick={() => toggleItem(item.id)}
                    >
                      <div className="flex items-center gap-3 flex-1">
                        <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${isChecked ? 'bg-green-500 border-green-500' : 'border-[var(--ad-border)]'
                          }`}>
                          {isChecked && (
                            <svg viewBox="0 0 12 10" fill="none" className="w-3 h-3">
                              <path d="M1 5l3 3 7-7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </div>
                        <div>
                          <h4 className={`font-semibold text-[var(--ad-text)] ${isChecked ? 'line-through' : ''}`}>{item.name}</h4>
                          <div className="flex items-center gap-3 mt-0.5 text-sm text-[var(--ad-text-secondary)]">
                            <span>Estoque: {item.currentStock} {item.unit}</span>
                            <span>•</span>
                            <span className="text-[var(--ad-primary)] font-semibold">Faltam {item.quantityNeeded} {item.unit}</span>
                          </div>
                        </div>
                      </div>
                      <div className="text-left sm:text-right flex sm:flex-col justify-between items-baseline sm:items-end border-t sm:border-0 border-[var(--ad-border)] pt-2 sm:pt-0">
                        <p className={`text-lg font-bold ${isChecked ? 'text-[var(--ad-text-secondary)] line-through' : 'text-[var(--ad-text)]'}`}>
                          {formatCurrency(item.estimatedCost)}
                        </p>
                        <p className="text-xs text-[var(--ad-text-secondary)] ml-2 sm:ml-0">{formatCurrency(item.priceUnit)}/{item.unit}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Rodapé com total */}
          <div className="bg-gradient-to-r from-[var(--ad-primary)] to-[#E35D8D] rounded-lg shadow-sm p-6 text-white mt-10">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
              <div>
                <p className="text-white/80 text-sm font-medium">Total Estimado</p>
                <p className="text-3xl font-bold mt-1">
                  {formatCurrency(shoppingList.totalEstimatedCost)}
                </p>
                {checkedItems.size > 0 && (
                  <p className="text-white/90 text-sm mt-1 flex items-center justify-center sm:justify-start gap-1 font-semibold">
                    <Check size={14} />
                    {checkedItems.size} item(ns) já comprado(s)
                  </p>
                )}
              </div>
              <div className="text-center sm:text-right border-t sm:border-0 border-white/20 pt-4 sm:pt-0 w-full sm:w-auto">
                <p className="text-white/90 text-sm font-semibold">{pendingCount} itens restantes</p>
                <p className="text-white/90 text-sm font-semibold">{shoppingList.categories.length} categorias</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
