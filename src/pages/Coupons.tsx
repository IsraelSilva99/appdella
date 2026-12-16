import React, { useEffect, useState } from 'react';
import axios from 'axios';
import LoadingSpinner from '../components/LoadingSpinner';
import { Ticket, Plus, PencilSimple, Trash, WarningCircle, Percent, CurrencyDollar, Calendar, Users, CheckCircle, XCircle } from '@phosphor-icons/react';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import { formatCurrency } from '../utils/format';

interface Coupon {
  id: number;
  code: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  min_order_value: number;
  max_uses: number | null;
  used_count: number;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
  created_at: string;
}

export default function Coupons() {
  const toast = useToast();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [couponToDelete, setCouponToDelete] = useState<number | null>(null);

  const [formData, setFormData] = useState({
    code: '',
    discount_type: 'percentage' as 'percentage' | 'fixed',
    discount_value: '',
    min_order_value: '',
    max_uses: '',
    valid_from: '',
    valid_until: '',
    is_active: true
  });

  const fetchCoupons = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get('/api/coupons', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCoupons(response.data);
    } catch (error) {
      console.error('Error fetching coupons:', error);
      toast.error('Erro ao carregar cupons');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
  }, []);

  const openModal = (coupon?: Coupon) => {
    if (coupon) {
      setEditingCoupon(coupon);
      setFormData({
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value.toString(),
        min_order_value: coupon.min_order_value.toString(),
        max_uses: coupon.max_uses?.toString() || '',
        valid_from: coupon.valid_from ? coupon.valid_from.split('T')[0] : '',
        valid_until: coupon.valid_until ? coupon.valid_until.split('T')[0] : '',
        is_active: coupon.is_active
      });
    } else {
      setEditingCoupon(null);
      setFormData({
        code: '',
        discount_type: 'percentage',
        discount_value: '',
        min_order_value: '',
        max_uses: '',
        valid_from: '',
        valid_until: '',
        is_active: true
      });
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingCoupon(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('token');
      const payload = {
        ...formData,
        code: formData.code.toUpperCase(),
        discount_value: parseFloat(formData.discount_value),
        min_order_value: parseFloat(formData.min_order_value) || 0,
        max_uses: formData.max_uses ? parseInt(formData.max_uses) : null,
        valid_from: formData.valid_from || null,
        valid_until: formData.valid_until || null
      };

      if (editingCoupon) {
        await axios.put(`/api/coupons/${editingCoupon.id}`, payload, {
          headers: { Authorization: `Bearer ${token}` }
        });
        toast.success('Cupom atualizado com sucesso!');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        await axios.post('/api/coupons', payload, {
          headers: { Authorization: `Bearer ${token}` }
        });
        toast.success('Cupom criado com sucesso!');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      fetchCoupons();
      closeModal();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao salvar cupom');
    }
  };

  const openDeleteModal = (id: number) => {
    setCouponToDelete(id);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!couponToDelete) return;

    try {
      const token = localStorage.getItem('token');
      await axios.delete(`/api/coupons/${couponToDelete}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Cupom deletado com sucesso!');
      fetchCoupons();
      setDeleteModalOpen(false);
      setCouponToDelete(null);
    } catch (error) {
      toast.error('Erro ao deletar cupom');
    }
  };

  if (loading) {
    return <LoadingSpinner message="Carregando cupons..." />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Cupons de Desconto"
        subtitle="Gerencie códigos promocionais para seu cardápio online"
        action={{
          label: "Novo Cupom",
          onClick: () => openModal(),
          icon: Plus
        }}
      />

      {/* Lista de Cupons */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {coupons.map((coupon) => (
          <motion.div
            key={coupon.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-lg p-5 hover:border-[var(--ad-border-hover)] transition-colors"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-md flex items-center justify-center border ${coupon.is_active ? 'bg-green-50 border-green-100 text-green-600' : 'bg-[var(--ad-surface-alt)] border-[var(--ad-border-subtle)] text-[var(--ad-text-muted)]'
                  }`}>
                  <Ticket size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--ad-text)]">{coupon.code}</h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    {coupon.is_active ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-green-600 uppercase tracking-wider">
                        <CheckCircle size={12} weight="bold" />
                        Ativo
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-[var(--ad-text-muted)] uppercase tracking-wider">
                        <XCircle size={12} weight="bold" />
                        Inativo
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => openModal(coupon)}
                  className="p-2 bg-[var(--ad-surface-alt)] hover:bg-gray-100 rounded-md transition-colors border border-[var(--ad-border-subtle)]"
                >
                  <PencilSimple size={16} className="text-[var(--ad-text-secondary)]" />
                </button>
                <button
                  onClick={() => openDeleteModal(coupon.id)}
                  className="p-2 bg-red-50 hover:bg-red-100 rounded-md transition-colors border border-red-100"
                >
                  <Trash size={16} className="text-red-500" />
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {/* Desconto */}
              <div className="flex items-center gap-2 text-sm">
                {coupon.discount_type === 'percentage' ? (
                  <>
                    <Percent size={16} className="text-[var(--ad-primary)]" />
                    <span className="font-bold text-[var(--ad-primary)] text-lg">{coupon.discount_value}%</span>
                    <span className="text-[var(--ad-text-secondary)]">de desconto</span>
                  </>
                ) : (
                  <>
                    <CurrencyDollar size={16} className="text-[var(--ad-primary)]" />
                    <span className="font-bold text-[var(--ad-primary)] text-lg">{formatCurrency(Number(coupon.discount_value))}</span>
                    <span className="text-[var(--ad-text-secondary)]">de desconto</span>
                  </>
                )}
              </div>

              {/* Pedido mínimo */}
              {coupon.min_order_value > 0 && (
                <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)] bg-[var(--ad-surface-alt)] border border-[var(--ad-border-subtle)] px-3 py-2 rounded-md font-medium">
                  <CurrencyDollar size={14} />
                  Pedido mínimo: {formatCurrency(Number(coupon.min_order_value))}
                </div>
              )}

              {/* Limite de usos */}
              {coupon.max_uses && (
                <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)] bg-[var(--ad-surface-alt)] border border-[var(--ad-border-subtle)] px-3 py-2 rounded-md font-medium">
                  <Users size={14} />
                  {coupon.used_count} / {coupon.max_uses} usos
                </div>
              )}

              {/* Validade */}
              {(coupon.valid_from || coupon.valid_until) && (
                <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)] bg-[var(--ad-surface-alt)] border border-[var(--ad-border-subtle)] px-3 py-2 rounded-md font-medium">
                  <Calendar size={14} />
                  {coupon.valid_from && (
                    <span>De {new Date(coupon.valid_from).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</span>
                  )}
                  {coupon.valid_until && (
                    <span>até {new Date(coupon.valid_until).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</span>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        ))}
      </div>

      {coupons.length === 0 && (
        <div className="text-center py-12 bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-lg">
          <Ticket size={40} className="mx-auto text-[var(--ad-text-muted)] mb-4" />
          <h3 className="text-base font-bold text-[var(--ad-text)] mb-1">Nenhum cupom cadastrado</h3>
          <p className="text-[var(--ad-text-secondary)] text-sm mb-6">Crie seu primeiro cupom de desconto</p>
          <button
            onClick={() => openModal()}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-[var(--ad-primary)] text-white rounded-md font-semibold hover:bg-[var(--ad-primary-hover)] transition-colors text-sm"
          >
            <Plus size={16} />
            Criar Cupom
          </button>
        </div>
      )}

      {/* Modal de Criar/Editar */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={closeModal}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <form onSubmit={handleSubmit}>
                <div className="p-5 border-b border-[var(--ad-border)] bg-[var(--ad-surface-alt)]">
                  <h3 className="text-lg font-bold text-[var(--ad-text)]">
                    {editingCoupon ? 'Editar Cupom' : 'Novo Cupom'}
                  </h3>
                </div>

                <div className="p-6 space-y-5">
                  {/* Código */}
                  <div>
                    <label className="block text-sm font-semibold text-[var(--ad-text)] mb-2">
                      Código do Cupom *
                    </label>
                    <input
                      type="text"
                      value={formData.code}
                      onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                      required
                      placeholder="Ex: PROMO10"
                      className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none uppercase bg-[var(--ad-surface-alt)] text-[var(--ad-text)] text-sm font-medium transition-colors"
                    />
                  </div>

                  {/* Tipo de Desconto */}
                  <div>
                    <label className="block text-sm font-semibold text-[var(--ad-text)] mb-2">
                      Tipo de Desconto *
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, discount_type: 'percentage' })}
                        className={`flex items-center justify-center gap-2 p-3 rounded-md border transition-all text-sm font-semibold ${formData.discount_type === 'percentage'
                          ? 'border-[var(--ad-primary)] bg-rose-50 text-[var(--ad-primary)]'
                          : 'border-[var(--ad-border)] bg-[var(--ad-surface-alt)] hover:border-[var(--ad-border-hover)] text-[var(--ad-text-secondary)]'
                          }`}
                      >
                        <Percent size={18} />
                        Percentual
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, discount_type: 'fixed' })}
                        className={`flex items-center justify-center gap-2 p-3 rounded-md border transition-all text-sm font-semibold ${formData.discount_type === 'fixed'
                          ? 'border-[var(--ad-primary)] bg-rose-50 text-[var(--ad-primary)]'
                          : 'border-[var(--ad-border)] bg-[var(--ad-surface-alt)] hover:border-[var(--ad-border-hover)] text-[var(--ad-text-secondary)]'
                          }`}
                      >
                        <CurrencyDollar size={18} />
                        Valor Fixo
                      </button>
                    </div>
                  </div>

                  {/* Valor do Desconto */}
                  <div>
                    <label className="block text-sm font-semibold text-[var(--ad-text)] mb-2">
                      {formData.discount_type === 'percentage' ? 'Percentual de Desconto *' : 'Valor do Desconto *'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.discount_value}
                      onChange={(e) => setFormData({ ...formData, discount_value: e.target.value })}
                      required
                      placeholder={formData.discount_type === 'percentage' ? '10' : '5.00'}
                      className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none bg-[var(--ad-surface-alt)] text-[var(--ad-text)] text-sm transition-colors"
                    />
                  </div>

                  {/* Valor Mínimo do Pedido */}
                  <div>
                    <label className="block text-sm font-semibold text-[var(--ad-text)] mb-2">
                      Valor Mínimo do Pedido (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.min_order_value}
                      onChange={(e) => setFormData({ ...formData, min_order_value: e.target.value })}
                      placeholder="0.00"
                      className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none bg-[var(--ad-surface-alt)] text-[var(--ad-text)] text-sm transition-colors"
                    />
                  </div>

                  {/* Limite de Usos */}
                  <div>
                    <label className="block text-sm font-semibold text-[var(--ad-text)] mb-2">
                      Limite de Usos <span className="text-[var(--ad-text-muted)] font-normal">(deixe vazio para ilimitado)</span>
                    </label>
                    <input
                      type="number"
                      value={formData.max_uses}
                      onChange={(e) => setFormData({ ...formData, max_uses: e.target.value })}
                      placeholder="Ex: 100"
                      className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none bg-[var(--ad-surface-alt)] text-[var(--ad-text)] text-sm transition-colors"
                    />
                  </div>

                  {/* Validade */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-[var(--ad-text)] mb-2">
                        Válido a partir de
                      </label>
                      <input
                        type="date"
                        value={formData.valid_from}
                        onChange={(e) => setFormData({ ...formData, valid_from: e.target.value })}
                        className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none bg-[var(--ad-surface-alt)] text-[var(--ad-text)] text-sm transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[var(--ad-text)] mb-2">
                        Válido até
                      </label>
                      <input
                        type="date"
                        value={formData.valid_until}
                        onChange={(e) => setFormData({ ...formData, valid_until: e.target.value })}
                        className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none bg-[var(--ad-surface-alt)] text-[var(--ad-text)] text-sm transition-colors"
                      />
                    </div>
                  </div>

                  {/* Status */}
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      id="is_active"
                      checked={formData.is_active}
                      onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                      className="w-4 h-4 rounded border-[var(--ad-border)] text-[var(--ad-primary)] focus:ring-[var(--ad-primary)] bg-[var(--ad-surface)]"
                    />
                    <label htmlFor="is_active" className="text-sm font-medium text-[var(--ad-text)] cursor-pointer">
                      Cupom ativo (disponível para uso)
                    </label>
                  </div>
                </div>

                <div className="p-5 border-t border-[var(--ad-border)] bg-[var(--ad-surface-alt)] flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-5 py-2.5 bg-white border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded-md font-semibold hover:bg-gray-50 transition-colors text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-[var(--ad-primary)] text-white rounded-md font-semibold hover:bg-[var(--ad-primary-hover)] transition-colors text-sm"
                  >
                    {editingCoupon ? 'Salvar Alterações' : 'Criar Cupom'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de Deletar */}
      <AnimatePresence>
        {deleteModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setDeleteModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-2xl max-w-md w-full p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 bg-red-50 border border-red-100 rounded-md flex items-center justify-center mx-auto mb-4">
                <WarningCircle size={24} className="text-red-500" />
              </div>
              <h3 className="text-lg font-bold text-[var(--ad-text)] text-center mb-2">Excluir Cupom?</h3>
              <p className="text-[var(--ad-text-secondary)] text-sm text-center mb-6">
                Esta ação não pode ser desfeita. O cupom será removido permanentemente.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setDeleteModalOpen(false)}
                  className="flex-1 px-4 py-2.5 bg-white border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded-md font-semibold hover:bg-gray-50 transition-colors text-sm"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDelete}
                  className="flex-1 px-4 py-2.5 bg-red-500 text-white rounded-md font-semibold hover:bg-red-600 transition-colors text-sm"
                >
                  Sim, Excluir
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
