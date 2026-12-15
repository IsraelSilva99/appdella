import React, { useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import { ArrowsLeftRight, MagnifyingGlass, CalendarBlank, CaretDown, CaretUp, X } from '@phosphor-icons/react';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/format';
import Select from '../components/ui/Select';
import PageHeader from '../components/ui/PageHeader';

interface StockMovement {
  id: number;
  ingredient_name: string;
  ingredient_unit: string;
  type: 'IN' | 'OUT';
  quantity: number;
  notes: string;
  created_at: string;
}

interface Ingredient {
  id: number;
  name: string;
  unit: string;
}

export default function Stock() {
  const toast = useToast();
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    ingredient_id: '',
    type: 'IN',
    quantity: '',
    notes: '',
    total_cost: ''
  });

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');

  const filteredMovements = useMemo(() => {
    return movements.filter(mov => {
      const matchesSearch = mov.ingredient_name.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = typeFilter === 'ALL' || mov.type === typeFilter;
      return matchesSearch && matchesType;
    });
  }, [movements, searchTerm, typeFilter]);

  // Formatar quantidade removendo zeros desnecessários e adicionando separador de milhares
  const formatQuantity = (quantity: number): string => {
    // Remove zeros desnecessários e formata com separador de milhares
    const num = parseFloat(String(quantity)); // Garante conversão para número
    return num.toLocaleString('pt-BR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 3
    });
  };

  // Formatar quantidade com unidade
  const formatQuantityWithUnit = (quantity: number, unit?: string): string => {
    const formatted = formatQuantity(quantity);
    return `${formatted} ${unit ? unit.toLowerCase() : ''}`;
  };

  const fetchData = async () => {
    try {
      const [movRes, ingRes] = await Promise.all([
        axios.get('/api/stock/movements'),
        axios.get('/api/ingredients')
      ]);
      setMovements(movRes.data);
      setIngredients(ingRes.data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        total_cost: formData.type === 'IN' && formData.total_cost ? parseFloat(formData.total_cost) : undefined
      };
      await axios.post('/api/stock/movement', payload);
      setIsModalOpen(false);
      setFormData({ ingredient_id: '', type: 'IN', quantity: '', notes: '', total_cost: '' });
      fetchData();
      toast.success('Movimentação registrada com sucesso!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      toast.error('Erro ao registrar movimentação');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Controle de Estoque"
        subtitle="Registre entradas e saídas"
        action={{
          label: "Nova Movimentação",
          onClick: () => setIsModalOpen(true),
          icon: ArrowsLeftRight
        }}
      />

      <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] overflow-hidden">
        <div className="p-4 border-b border-[var(--ad-border)] bg-[var(--ad-surface-alt)] space-y-3">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <h3 className="font-semibold text-[var(--ad-text)] flex items-center gap-2 text-sm">
              <CalendarBlank size={16} className="text-[var(--ad-text-muted)]" />
              Histórico de Movimentações
            </h3>
            <span className="text-xs text-[var(--ad-text-muted)]">{filteredMovements.length} registro(s)</span>
          </div>
          {/* Barra de filtros */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ad-text-muted)]" />
              <input
                type="text"
                placeholder="Buscar item..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] text-sm focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none"
              />
            </div>
            <div className="flex gap-1 bg-[var(--ad-surface)] p-1 border border-[var(--ad-border)] rounded-md">
              {(['ALL', 'IN', 'OUT'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setTypeFilter(f)}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${typeFilter === f
                    ? f === 'IN' ? 'bg-green-100 text-green-700'
                      : f === 'OUT' ? 'bg-amber-100 text-amber-700'
                        : 'bg-[var(--ad-text)] text-[var(--ad-surface)]'
                    : 'text-[var(--ad-text-secondary)] hover:bg-[var(--ad-surface-alt)]'
                    }`}
                >
                  {f === 'ALL' ? 'Todos' : f === 'IN' ? 'Entrada' : 'Saída'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-2 border-[var(--ad-border)] border-t-[var(--ad-primary)]"></div>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[var(--ad-surface-alt)] text-[var(--ad-text-muted)] text-[10px] uppercase font-semibold tracking-wider border-b border-[var(--ad-border-subtle)]">
                  <tr>
                    <th className="px-4 py-3">Data</th>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3 text-right">Quantidade</th>
                    <th className="px-4 py-3">Observações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ad-border-subtle)]">
                  <AnimatePresence>
                    {filteredMovements.map((mov, i) => (
                      <motion.tr
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: i * 0.03 }}
                        key={mov.id}
                        className="hover:bg-[var(--ad-surface-alt)] transition-colors"
                      >
                        <td className="px-4 py-3 text-[var(--ad-text-secondary)] tabular-nums text-xs">
                          {formatDate(mov.created_at, 'dd/MM/yyyy HH:mm')}
                        </td>
                        <td className="px-4 py-3 font-medium text-[var(--ad-text)] text-sm">{mov.ingredient_name}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${mov.type === 'IN' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                            }`}>
                            {mov.type === 'IN' ? <CaretUp size={12} weight="bold" /> : <CaretDown size={12} weight="bold" />}
                            {mov.type === 'IN' ? 'ENTRADA' : 'SAÍDA'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium text-[var(--ad-text)] text-right tabular-nums text-sm">
                          <span className={mov.type === 'IN' ? 'text-green-600' : 'text-amber-600'}>
                            {mov.type === 'IN' ? '+' : '-'} {formatQuantityWithUnit(mov.quantity, mov.ingredient_unit)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[var(--ad-text-secondary)] text-xs truncate max-w-xs">{mov.notes || '-'}</td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                  {filteredMovements.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-[var(--ad-text-muted)] text-sm">
                        {searchTerm || typeFilter !== 'ALL' ? 'Nenhuma movimentação encontrada para os filtros.' : 'Nenhuma movimentação registrada.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile List */}
            <div className="md:hidden divide-y divide-[var(--ad-border-subtle)]">
              <AnimatePresence>
                {filteredMovements.map((mov, i) => (
                  <motion.div
                    key={mov.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: i * 0.03 }}
                    className="p-4 space-y-2 hover:bg-[var(--ad-surface-alt)]"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[10px] text-[var(--ad-text-muted)] block mb-0.5 tabular-nums">
                          {formatDate(mov.created_at, 'dd/MM/yyyy HH:mm')}
                        </span>
                        <h3 className="font-medium text-[var(--ad-text)] text-sm">{mov.ingredient_name}</h3>
                      </div>
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${mov.type === 'IN' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                        }`}>
                        {mov.type === 'IN' ? 'ENTRADA' : 'SAÍDA'}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-sm border-t border-[var(--ad-border-subtle)] pt-2 mt-2">
                      <span className="text-[var(--ad-text-secondary)] text-xs">Quantidade:</span>
                      <span className={`font-medium tabular-nums ${mov.type === 'IN' ? 'text-green-600' : 'text-amber-600'}`}>
                        {mov.type === 'IN' ? '+' : '-'} {formatQuantityWithUnit(mov.quantity, mov.ingredient_unit)}
                      </span>
                    </div>
                    {mov.notes && (
                      <p className="text-[11px] text-[var(--ad-text-secondary)] bg-[var(--ad-surface-alt)] p-2 rounded-md mt-2 border border-[var(--ad-border-subtle)]">
                        {mov.notes}
                      </p>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
              {filteredMovements.length === 0 && (
                <div className="p-8 text-center text-[var(--ad-text-muted)] text-sm">
                  {searchTerm || typeFilter !== 'ALL' ? 'Nenhuma movimentação encontrada.' : 'Nenhuma movimentação registrada.'}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Modal Nova Movimentação */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[var(--ad-surface)] rounded-xl w-full max-w-md shadow-xl flex flex-col"
            >
              <div className="flex-shrink-0 p-5 border-b border-[var(--ad-border)] flex justify-between items-center">
                <h3 className="text-base font-semibold text-[var(--ad-text)]">Registrar Movimentação</h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 text-[var(--ad-text-muted)] hover:bg-[var(--ad-surface-alt)] rounded-md transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto max-h-[70vh]">
                <Select
                  label="Item (Insumo ou Embalagem)"
                  value={formData.ingredient_id}
                  onChange={(val) => setFormData({ ...formData, ingredient_id: val })}
                  options={[
                    { value: '', label: 'Selecione...' },
                    ...ingredients.map(ing => ({ value: ing.id.toString(), label: `${ing.name} (${ing.unit})` }))
                  ]}
                  required
                />

                <div className="grid grid-cols-2 gap-4">
                  <Select
                    label="Tipo"
                    value={formData.type}
                    onChange={(val) => setFormData({ ...formData, type: val as 'IN' | 'OUT' })}
                    options={[
                      { value: 'IN', label: 'Entrada' },
                      { value: 'OUT', label: 'Saída' }
                    ]}
                    required
                  />
                  <div>
                    <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Quantidade</label>
                    <input
                      type="number"
                      step="0.001"
                      value={formData.quantity}
                      onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                      className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm tabular-nums"
                      required
                    />
                  </div>
                </div>

                <AnimatePresence>
                  {formData.type === 'IN' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="pt-1">
                        <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">
                          Custo Total da Compra (R$) <span className="font-normal text-[var(--ad-text-muted)]">(Opcional)</span>
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={formData.total_cost}
                          onChange={(e) => setFormData({ ...formData, total_cost: e.target.value })}
                          className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm tabular-nums"
                          placeholder="Ex: 50.00"
                        />
                        <p className="text-[10px] text-[var(--ad-text-muted)] mt-1">Se preenchido, atualizará o Custo Médio do insumo.</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div>
                  <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Observações</label>
                  <textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm resize-y min-h-[80px]"
                    rows={2}
                    placeholder="Ex: Compra no atacado, validade próxima..."
                  />
                </div>

                <div className="flex gap-3 pt-4 border-t border-[var(--ad-border-subtle)] mt-6">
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
                    Salvar
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
