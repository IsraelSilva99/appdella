import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  PieChart,
  Plus,
  Pencil,
  Trash2,
  Calendar,
  AlertCircle,
  Eye,
  EyeOff
} from 'lucide-react';
import AnimatedLucideIcon from '../components/ui/AnimatedIcon';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, cleanTransactionNotes } from '../utils/format';
import { getApiError } from '../utils/apiError';
import Select from '../components/ui/Select';
import PageHeader from '../components/ui/PageHeader';

interface Transaction {
  id: number;
  category_id: number | null;
  category_name: string | null;
  category_color: string | null;
  type: 'receita' | 'despesa';
  amount: number;
  description: string;
  transaction_date: string;
  notes: string | null;
  source?: string;
}

interface FinancialCategory {
  id: number;
  name: string;
  type: 'receita' | 'despesa';
  color: string;
}

interface Summary {
  receitas: number;
  despesas: number;
  lucro: number;
  margem: number;
}

export default function Financial() {
  const toast = useToast();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [summary, setSummary] = useState<Summary>({ receitas: 0, despesas: 0, lucro: 0, margem: 0 });
  const [showModal, setShowModal] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [loading, setLoading] = useState(false);
  const [hideValues, setHideValues] = useState<boolean>(true);

  // Modal de confirmação de exclusão
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [transactionToDelete, setTransactionToDelete] = useState<number | null>(null);
  const [filterMonth, setFilterMonth] = useState(() => {
    const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [formData, setFormData] = useState({
    category_id: '',
    type: 'receita' as 'receita' | 'despesa',
    amount: '',
    description: '',
    transaction_date: (() => {
      const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })(),
    notes: ''
  });

  const renderMoneyValue = (value: number) => hideValues ? '***' : formatCurrency(value);
  const renderSignedMoneyValue = (value: number) => hideValues ? '***' : `${value >= 0 ? '+' : '-'} ${formatCurrency(Math.abs(value))}`;
  const renderPercentValue = (value: number) =>
    hideValues ? '***' : `${Number(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

  useEffect(() => {
    if (!showModal && !deleteModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteModalOpen) { setDeleteModalOpen(false); setTransactionToDelete(null); }
        else if (showModal) { setShowModal(false); resetForm(); }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showModal, deleteModalOpen]);

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    fetchSummary();
    fetchTransactions();

    const interval = setInterval(() => {
      fetchTransactions();
      fetchSummary();
    }, 10000);

    return () => clearInterval(interval);
  }, [filterMonth]);

  const fetchTransactions = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get('/api/financial/transactions', {
        headers: { Authorization: `Bearer ${token}` },
        params: { month: filterMonth }
      });
      setTransactions(response.data);
    } catch (error) {
      console.error('Erro ao buscar transações:', error);
    }
  };

  const fetchCategories = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get('/api/financial/categories', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCategories(response.data);
    } catch (error) {
      console.error('Erro ao buscar categorias:', error);
    }
  };

  const fetchSummary = async () => {
    try {
      const token = localStorage.getItem('token');
      const [year, month] = filterMonth.split('-');
      const startDate = `${year}-${month}-01`;
      const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
      const endDate = `${year}-${month}-${lastDay}`;

      const response = await axios.get('/api/financial/summary', {
        headers: { Authorization: `Bearer ${token}` },
        params: { startDate, endDate }
      });
      setSummary(response.data);
    } catch (error) {
      console.error('Erro ao buscar resumo:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(formData.amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error('Informe um valor maior que zero.');
      return;
    }
    setLoading(true);

    try {
      const token = localStorage.getItem('token');

      if (editingTransaction) {
        await axios.put(
          `/api/financial/transactions/${editingTransaction.id}`,
          formData,
          { headers: { Authorization: `Bearer ${token}` } }
        );
      } else {
        await axios.post(
          '/api/financial/transactions',
          formData,
          { headers: { Authorization: `Bearer ${token}` } }
        );
      }

      fetchTransactions();
      fetchSummary();
      resetForm();
      setShowModal(false);
      toast.success(editingTransaction ? 'Transação atualizada com sucesso!' : 'Transação criada com sucesso!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      console.error('Erro ao salvar transação:', error);
      toast.error(getApiError(error, 'Erro ao salvar transação. Verifique os dados informados.'));
    } finally {
      setLoading(false);
    }
  };

  const openDeleteModal = (id: number) => {
    setTransactionToDelete(id);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!transactionToDelete) return;

    try {
      const token = localStorage.getItem('token');
      await axios.delete(`/api/financial/transactions/${transactionToDelete}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchTransactions();
      fetchSummary();
      toast.success('Transação excluída com sucesso!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      console.error('Erro ao excluir transação:', error);
      toast.error('Erro ao excluir transação');
    } finally {
      setDeleteModalOpen(false);
      setTransactionToDelete(null);
    }
  };

  const normalizeDateForInput = (rawDate: string | null | undefined): string => {
    if (!rawDate) return new Date().toISOString().split('T')[0];
    const str = String(rawDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    if (/^\d{4}-\d{2}-\d{2}T/.test(str)) return str.split('T')[0];
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) return parsed.toISOString().split('T')[0];
    return new Date().toISOString().split('T')[0];
  };

  const handleEdit = (transaction: Transaction) => {
    setEditingTransaction(transaction);
    setFormData({
      category_id: transaction.category_id?.toString() || '',
      type: transaction.type,
      amount: transaction.amount.toString(),
      description: transaction.description,
      transaction_date: normalizeDateForInput(transaction.transaction_date),
      notes: cleanTransactionNotes(transaction.notes)
    });
    setShowModal(true);
  };

  const resetForm = () => {
    setEditingTransaction(null);
    setFormData({
      category_id: '',
      type: 'receita',
      amount: '',
      description: '',
      transaction_date: new Date().toISOString().split('T')[0],
      notes: ''
    });
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      const [year, month] = filterMonth.split('-');
      const transDate = new Date(t.transaction_date);
      return transDate.getFullYear() === parseInt(year) &&
        (transDate.getMonth() + 1) === parseInt(month);
    });
  }, [transactions, filterMonth]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financeiro"
        subtitle="Acompanhe receitas e despesas"
        action={{
          label: "Nova Transação",
          onClick: () => {
            resetForm();
            setShowModal(true);
          },
          icon: Plus
        }}
        extraActions={
          <>
            <button
              onClick={() => setHideValues(!hideValues)}
              title={hideValues ? 'Modo privacidade ativo — clique para mostrar os valores em R$' : 'Ativar modo privacidade para esconder valores na tela'}
              className="flex items-center justify-center gap-2 px-4 py-2.5 border border-[var(--ad-border)] rounded-xl bg-[var(--ad-surface)] hover:bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)] font-semibold transition-all min-h-[42px] text-xs sm:text-sm shadow-xs"
            >
              {hideValues ? (
                <AnimatedLucideIcon icon={EyeOff} animation="wiggle" size={16} className="text-rose-500" />
              ) : (
                <AnimatedLucideIcon icon={Eye} animation="pulse" size={16} className="text-blue-500" />
              )}
              <span>{hideValues ? 'Mostrar Valores (privacidade)' : 'Ocultar Valores'}</span>
            </button>
            <div className="flex items-center gap-2 px-3.5 py-2.5 bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-xl min-h-[42px] shadow-xs">
              <AnimatedLucideIcon icon={Calendar} animation="wiggle" size={16} className="text-[var(--ad-text-muted)]" />
              <input
                type="month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="outline-none text-xs sm:text-sm font-semibold text-[var(--ad-text)] w-full sm:w-auto bg-transparent cursor-pointer"
              />
            </div>
          </>
        }
      />

      {/* Resumo Financeiro Acolhedor */}
      <div className="bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-2xl px-6 py-5 shadow-xs">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-600 tabular-nums">{renderMoneyValue(summary.receitas)}</span>
            <span className="text-xs font-semibold text-[var(--ad-text-secondary)] flex items-center gap-1">
              <AnimatedLucideIcon icon={TrendingUp} animation="bounce" size={14} className="text-emerald-600" />
              receitas
            </span>
          </div>
          <div className="hidden sm:block w-px h-6 bg-[var(--ad-border-subtle)]"></div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-rose-600 tabular-nums">{renderMoneyValue(summary.despesas)}</span>
            <span className="text-xs font-semibold text-[var(--ad-text-secondary)] flex items-center gap-1">
              <AnimatedLucideIcon icon={TrendingDown} animation="wiggle" size={14} className="text-rose-600" />
              despesas
            </span>
          </div>
          <div className="hidden sm:block w-px h-6 bg-[var(--ad-border-subtle)]"></div>
          <div className="flex items-baseline gap-2">
            <span className={`text-2xl font-bold tabular-nums ${summary.lucro >= 0 ? 'text-[var(--ad-text)]' : 'text-amber-600'}`}>
              {renderMoneyValue(summary.lucro)}
            </span>
            <span className="text-xs font-semibold text-[var(--ad-text-secondary)]">resultado líquido</span>
          </div>
          <div className="hidden sm:block w-px h-6 bg-[var(--ad-border-subtle)]"></div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[var(--ad-text)] tabular-nums">{renderPercentValue(summary.margem)}</span>
            <span className="text-xs font-semibold text-[var(--ad-text-secondary)] flex items-center gap-1">
              <AnimatedLucideIcon icon={PieChart} animation="spin" size={14} className="text-[var(--ad-text-muted)]" />
              margem
            </span>
          </div>
        </div>
        {hideValues && (
          <p className="mt-3 text-xs text-[var(--ad-text-secondary)] bg-[var(--ad-surface-alt)] border border-[var(--ad-border-subtle)] rounded-lg px-3 py-2">
            Modo privacidade ativado: os valores aparecem como <strong>***</strong> para proteger sua tela. Clique em <strong>Mostrar Valores</strong> acima para revelar.
          </p>
        )}
        {summary.receitas > 0 && (summary.despesas === 0 || filteredTransactions.some(t => t.description?.startsWith('Sinal Encomenda'))) && (
          <p className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            <strong>Margem parcial do mês:</strong> se você ainda só recebeu o sinal (entrada), ainda faltam o saldo das encomendas e os custos de produção.
          </p>
        )}
      </div>

      {/* Lista de Transações */}
      <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] overflow-hidden">
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full">
            <thead className="bg-[var(--ad-surface-alt)] border-b border-[var(--ad-border)]">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider">
                  Descrição
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider">
                  Categoria
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider">
                  Data
                </th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider">
                  Tipo
                </th>
                <th className="px-6 py-4 text-right text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider">
                  Valor
                </th>
                <th className="px-6 py-4 text-right text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ad-border-subtle)]">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <div className="w-16 h-16 mx-auto mb-4 bg-[var(--ad-primary-light)] border border-[var(--ad-primary-muted)] rounded-2xl flex items-center justify-center text-[var(--ad-primary)] shadow-xs">
                      <AnimatedLucideIcon icon={DollarSign} animation="bounce" size={32} />
                    </div>
                    <p className="text-[var(--ad-text)] font-semibold text-sm">Nenhuma transação neste mês</p>
                    <p className="text-xs text-[var(--ad-text-secondary)] mt-1.5 leading-relaxed max-w-sm mx-auto">
                      Registre receitas e despesas para acompanhar o resultado financeiro do seu ateliê.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((transaction) => (
                  <tr key={transaction.id} className="hover:bg-[var(--ad-surface-alt)] transition-colors">
                    <td className="px-6 py-4">
                      <span className="font-medium text-[var(--ad-text)]">{transaction.description}</span>
                      {cleanTransactionNotes(transaction.notes) && (
                        <p className="text-sm text-[var(--ad-text-muted)] mt-0.5">{cleanTransactionNotes(transaction.notes)}</p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {transaction.category_name ? (
                        <span
                          className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-[11px] font-medium text-white"
                          style={{ backgroundColor: transaction.category_color || '#65635e' }}
                        >
                          {transaction.category_name}
                        </span>
                      ) : (
                        <span className="text-[var(--ad-text-muted)] text-sm">Sem categoria</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-[var(--ad-text-secondary)]">
                      {formatDate(transaction.transaction_date)}
                    </td>
                    <td className="px-6 py-4">
                      {transaction.type === 'receita' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <AnimatedLucideIcon icon={TrendingUp} animation="bounce" size={12} />
                          Receita
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          <AnimatedLucideIcon icon={TrendingDown} animation="wiggle" size={12} />
                          Despesa
                        </span>
                      )}
                    </td>
                    <td className={`px-6 py-4 text-right font-medium tabular-nums ${transaction.type === 'receita' ? 'text-green-600' : 'text-red-600'}`}>
                      {renderSignedMoneyValue(transaction.type === 'despesa' ? -Math.abs(Number(transaction.amount)) : Math.abs(Number(transaction.amount)))}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        {(!transaction.source || (transaction.source !== 'order' && transaction.source !== 'standalone')) && (
                          <>
                            <button
                              onClick={() => handleEdit(transaction)}
                              className="p-1.5 text-[var(--ad-text-secondary)] hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
                              title="Editar"
                            >
                              <AnimatedLucideIcon icon={Pencil} animation="wiggle" size={16} />
                            </button>
                            <button
                              onClick={() => openDeleteModal(transaction.id)}
                              className="p-1.5 text-[var(--ad-text-secondary)] hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                              title="Excluir"
                            >
                              <AnimatedLucideIcon icon={Trash2} animation="swing" size={16} />
                            </button>
                          </>
                        )}
                        {(transaction.source === 'order' || transaction.source === 'standalone') && (
                          <span className="text-[10px] font-medium text-[var(--ad-text-muted)] bg-[var(--ad-surface-alt)] py-1 px-2 rounded border border-[var(--ad-border)]">Gerado Auto.</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-[var(--ad-border-subtle)]">
          {filteredTransactions.length === 0 ? (
            <div className="px-6 py-16 text-center max-w-sm mx-auto">
              <div className="w-16 h-16 mx-auto mb-4 bg-[var(--ad-primary-light)] border border-[var(--ad-primary-muted)] rounded-2xl flex items-center justify-center text-[var(--ad-primary)] shadow-xs">
                <AnimatedLucideIcon icon={DollarSign} animation="bounce" size={32} />
              </div>
              <p className="text-[var(--ad-text)] font-semibold text-sm">Nenhuma transação neste mês</p>
              <p className="text-xs text-[var(--ad-text-secondary)] mt-1.5 leading-relaxed">
                Registre receitas e despesas para acompanhar o resultado financeiro do seu ateliê.
              </p>
            </div>
          ) : (
            filteredTransactions.map((transaction) => (
              <div key={transaction.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-[var(--ad-text)] text-sm truncate">{transaction.description}</h3>
                    {cleanTransactionNotes(transaction.notes) && (
                      <p className="text-xs text-[var(--ad-text-muted)] mt-1 line-clamp-2">{cleanTransactionNotes(transaction.notes)}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {(!transaction.source || (transaction.source !== 'order' && transaction.source !== 'standalone')) ? (
                      <>
                        <button
                          onClick={() => handleEdit(transaction)}
                          className="p-1.5 text-[var(--ad-text-secondary)] hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
                          title="Editar"
                        >
                          <AnimatedLucideIcon icon={Pencil} animation="wiggle" size={15} />
                        </button>
                        <button
                          onClick={() => openDeleteModal(transaction.id)}
                          className="p-1.5 text-[var(--ad-text-secondary)] hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                          title="Excluir"
                        >
                          <AnimatedLucideIcon icon={Trash2} animation="swing" size={15} />
                        </button>
                      </>
                    ) : (
                      <span className="text-[10px] uppercase font-medium text-[var(--ad-text-muted)] bg-[var(--ad-surface-alt)] py-1 px-2 rounded border border-[var(--ad-border)]">Auto</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      {transaction.type === 'receita' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <AnimatedLucideIcon icon={TrendingUp} animation="bounce" size={10} />
                          Receita
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          <AnimatedLucideIcon icon={TrendingDown} animation="wiggle" size={10} />
                          Despesa
                        </span>
                      )}
                      {transaction.category_name && (
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium text-white"
                          style={{ backgroundColor: transaction.category_color || '#65635e' }}
                        >
                          {transaction.category_name}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[var(--ad-text-muted)]">
                      {formatDate(transaction.transaction_date)}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className={`text-sm font-medium tabular-nums ${transaction.type === 'receita' ? 'text-green-600' : 'text-red-600'}`}>
                      {renderSignedMoneyValue(transaction.type === 'despesa' ? -Math.abs(Number(transaction.amount)) : Math.abs(Number(transaction.amount)))}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[var(--ad-surface)] rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
            >
              <div className="p-6 border-b border-[var(--ad-border)]">
                <h3 className="text-lg font-semibold text-[var(--ad-text)]">
                  {editingTransaction ? 'Editar Transação' : 'Nova Transação'}
                </h3>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Tipo</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, type: 'receita' })}
                      className={`px-4 py-2.5 rounded-xl font-semibold transition-all text-sm flex justify-center items-center gap-2 border ${formData.type === 'receita'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700 shadow-xs'
                        : 'bg-[var(--ad-surface)] border-[var(--ad-border)] text-[var(--ad-text-secondary)] hover:bg-[var(--ad-surface-alt)]'
                        }`}
                    >
                      <AnimatedLucideIcon icon={TrendingUp} animation="bounce" size={16} />
                      Receita
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, type: 'despesa' })}
                      className={`px-4 py-2.5 rounded-xl font-semibold transition-all text-sm flex justify-center items-center gap-2 border ${formData.type === 'despesa'
                        ? 'bg-rose-50 border-rose-200 text-rose-700 shadow-xs'
                        : 'bg-[var(--ad-surface)] border-[var(--ad-border)] text-[var(--ad-text-secondary)] hover:bg-[var(--ad-surface-alt)]'
                        }`}
                    >
                      <AnimatedLucideIcon icon={TrendingDown} animation="wiggle" size={16} />
                      Despesa
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Descrição</label>
                  <input
                    type="text"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm"
                    placeholder="Ex: Venda de bolos"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Valor</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.amount}
                      onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                      required
                      className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm tabular-nums"
                      placeholder="0.00"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Data</label>
                    <input
                      type="date"
                      value={formData.transaction_date}
                      onChange={(e) => setFormData({ ...formData, transaction_date: e.target.value })}
                      required
                      className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm"
                    />
                  </div>
                </div>

                <Select
                  label="Categoria (opcional)"
                  value={formData.category_id}
                  onChange={(val) => setFormData({ ...formData, category_id: val })}
                  options={[
                    { value: '', label: 'Sem categoria' },
                    ...categories
                      .filter(c => c.type === formData.type)
                      .map(c => ({ value: c.id.toString(), label: c.name }))
                  ]}
                />

                <div>
                  <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Observações</label>
                  <textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    rows={3}
                    className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none resize-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm"
                    placeholder="Notas adicionais..."
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-[var(--ad-border)]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowModal(false);
                      resetForm();
                    }}
                    className="px-4 py-2 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md hover:bg-[var(--ad-surface-alt)] font-medium transition-colors text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 text-white bg-[var(--ad-primary)] rounded-md hover:bg-[var(--ad-primary-hover)] font-medium transition-colors disabled:opacity-50 text-sm"
                  >
                    {loading ? 'Salvando...' : 'Salvar'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de Confirmação - Excluir Transação */}
      <AnimatePresence>
        {deleteModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--ad-surface)] rounded-xl shadow-xl max-w-sm w-full p-6"
            >
              <div className="flex flex-col items-center text-center">
                <div className="w-12 h-12 bg-red-50 rounded-2xl flex items-center justify-center mb-4 border border-red-100 shadow-xs">
                  <AnimatedLucideIcon icon={AlertCircle} animation="wiggle" size={24} className="text-red-600" />
                </div>
                <h3 className="text-base font-semibold text-[var(--ad-text)] mb-2">Excluir Transação?</h3>
                <p className="text-sm text-[var(--ad-text-secondary)] mb-6">
                  Esta ação não pode ser desfeita. A transação será removida permanentemente.
                </p>

                <div className="flex gap-3 w-full">
                  <button
                    onClick={() => setDeleteModalOpen(false)}
                    className="flex-1 px-4 py-2.5 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-xl hover:bg-[var(--ad-surface-alt)] font-medium transition-colors text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleDelete}
                    className="flex-1 px-4 py-2.5 text-white bg-red-600 rounded-xl hover:bg-red-700 font-medium transition-colors text-sm shadow-xs flex items-center justify-center gap-1.5"
                  >
                    <AnimatedLucideIcon icon={Trash2} animation="bounce" size={15} />
                    Sim, Excluir
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
