import React, { useEffect, useState } from 'react';
import axios from 'axios';
import LoadingSpinner from '../components/LoadingSpinner';
import { User, Plus, PencilSimple, Trash, Archive, ArrowCounterClockwise, Phone, EnvelopeSimple, MapPin, MagnifyingGlass, WarningCircle, ShoppingBag, CurrencyDollar, CalendarBlank } from '@phosphor-icons/react';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import { getApiError } from '../utils/apiError';
import { formatCurrency } from '../utils/format';

interface Client {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  is_archived?: number | boolean;
  order_count?: number;
  total_spent?: number;
  last_order_date?: string;
}

export default function Clients() {
  const toast = useToast();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [cep, setCep] = useState('');
  const [cepLoading, setCepLoading] = useState(false);

  // Campos separados para facilitar a montagem
  const [addressDetails, setAddressDetails] = useState({
    base: '',
    number: ''
  });

  // Modal de confirmação de exclusão
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<{ id: number; name: string; orderCount: number; isArchived: boolean } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [formData, setFormData] = useState({
    id: 0,
    name: '',
    phone: '',
    email: '',
    address: ''
  });

  const fetchClients = async () => {
    try {
      const res = await axios.get('/api/clients');
      setClients(res.data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  useEffect(() => {
    if (!isModalOpen && !deleteModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteModalOpen && !deleting) { setDeleteModalOpen(false); setClientToDelete(null); }
        else if (isModalOpen) { setIsModalOpen(false); resetForm(); }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, deleteModalOpen, deleting]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (formData.id) {
        await axios.put(`/api/clients/${formData.id}`, formData);
      } else {
        await axios.post('/api/clients', formData);
      }
      fetchClients();
      setIsModalOpen(false);
      resetForm();
      toast.success('Cliente salvo com sucesso!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error: any) {
      const apiErrors = error?.response?.data?.errors;
      if (Array.isArray(apiErrors) && apiErrors.length > 0) {
        toast.error(apiErrors.map((e: any) => e.message).join(' · '));
      } else {
        toast.error(getApiError(error, 'Erro ao salvar cliente'));
      }
    }
  };

  const openDeleteModal = (client: Client) => {
    setClientToDelete({
      id: client.id,
      name: client.name,
      orderCount: Number(client.order_count || 0),
      isArchived: Boolean(client.is_archived)
    });
    setDeleteModalOpen(true);
  };

  const handleArchiveToggle = async (client: { id: number; name: string }, archive: boolean) => {
    if (deleting) return;
    setDeleting(true);
    try {
      await axios.patch(`/api/clients/${client.id}/archive`, { is_archived: archive });
      await fetchClients();
      toast.success(archive ? `Cliente "${client.name}" arquivado.` : `Cliente "${client.name}" reativado.`);
      setDeleteModalOpen(false);
      setClientToDelete(null);
    } catch (error) {
      toast.error(getApiError(error, 'Erro ao atualizar cliente'));
    } finally {
      setDeleting(false);
    }
  };

  const handleDelete = async () => {
    if (!clientToDelete || deleting) return;
    setDeleting(true);
    try {
      await axios.delete(`/api/clients/${clientToDelete.id}`);
      setClients(prev => prev.filter(c => c.id !== clientToDelete.id));
      await fetchClients();
      toast.success(`Cliente "${clientToDelete.name}" excluído com sucesso!`);
      setDeleteModalOpen(false);
      setClientToDelete(null);
    } catch (error: any) {
      if (error?.response?.status === 409 && error?.response?.data?.code === 'CLIENT_HAS_ORDERS') {
        const cnt = Number(error?.response?.data?.orderCount || clientToDelete.orderCount || 1);
        setClientToDelete(prev => prev ? { ...prev, orderCount: cnt } : prev);
        toast.error(getApiError(error, 'Cliente possui encomendas e não pode ser excluído.'));
      } else {
        toast.error(getApiError(error, 'Erro ao excluir cliente'));
        setDeleteModalOpen(false);
        setClientToDelete(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  const formatPhoneMask = (value: string) => {
    let digits = value.replace(/\D/g, '');
    if (digits.length > 11 && digits.startsWith('55')) {
      digits = digits.slice(2);
    }
    digits = digits.slice(0, 11);
    if (digits.length === 0) return '';
    if (digits.length <= 2) return `(${digits}`;
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  };

  const handleEdit = (client: Client) => {
    setFormData({
      id: client.id,
      name: client.name || '',
      phone: formatPhoneMask(client.phone || ''),
      email: client.email || '',
      address: client.address || ''
    });
    setAddressDetails({ base: client.address || '', number: '' });
    setIsModalOpen(true);
  };

  const resetForm = () => {
    setFormData({ id: 0, name: '', phone: '', email: '', address: '' });
    setCep('');
    setAddressDetails({ base: '', number: '' });
  };

  const updateFullAddress = (base: string, num: string) => {
    const parts = [base];
    if (num) parts.push(`Nº ${num}`);
    setFormData(prev => ({ ...prev, address: parts.filter(Boolean).join(', ') }));
  };

  const handleCepSearch = async () => {
    const cleanCep = cep.replace(/\D/g, '');
    if (cleanCep.length !== 8) {
      toast.error('CEP inválido');
      return;
    }

    setCepLoading(true);
    try {
      const response = await axios.get(`https://viacep.com.br/ws/${cleanCep}/json/`);
      if (response.data.erro) {
        toast.error('CEP não encontrado');
      } else {
        const { logradouro, bairro, localidade, uf } = response.data;
        const base = `${logradouro}, ${bairro}, ${localidade} - ${uf}`;

        setAddressDetails({ base, number: '' });
        setFormData(prev => ({ ...prev, address: base }));

        toast.success('Endereço encontrado! Preencha o número.');

        // Foca no campo de número se existir ref
        const numInput = document.getElementById('numInput');
        if (numInput) numInput.focus();
      }
    } catch (error) {
      toast.error('Erro ao buscar CEP');
    } finally {
      setCepLoading(false);
    }
  };

  const normalizedSearch = searchTerm.toLowerCase();
  const activeCount = clients.filter(c => !c.is_archived).length;
  const archivedCount = clients.filter(c => Boolean(c.is_archived)).length;
  const filteredClients = clients.filter(client => {
    const matchesArchive = showArchived ? Boolean(client.is_archived) : !client.is_archived;
    if (!matchesArchive) return false;
    return (
      (client.name ?? '').toLowerCase().includes(normalizedSearch) ||
      (client.email ?? '').toLowerCase().includes(normalizedSearch) ||
      (client.phone ?? '').includes(searchTerm)
    );
  });

  if (loading) return <LoadingSpinner message="Carregando clientes..." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clientes"
        subtitle={`Gerencie sua carteira de clientes · ${activeCount} ativa(s)${archivedCount > 0 ? ` · ${archivedCount} arquivada(s)` : ''} · ilimitado`}
        action={{
          label: "Novo Cliente",
          onClick: () => { resetForm(); setIsModalOpen(true); },
          icon: Plus
        }}
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <MagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--ad-text-muted)]" size={20} />
          <input
            type="text"
            placeholder="Buscar por nome, email ou telefone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] focus:border-[var(--ad-primary)] outline-none transition-colors text-sm font-medium"
          />
        </div>
        <div className="inline-flex rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] p-1 self-start">
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className={`px-3 py-2 rounded text-xs font-semibold transition-colors ${!showArchived ? 'bg-[var(--ad-primary)] text-white' : 'text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)]'}`}
          >
            Ativos ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={`px-3 py-2 rounded text-xs font-semibold transition-colors ${showArchived ? 'bg-[var(--ad-primary)] text-white' : 'text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)]'}`}
          >
            Arquivados ({archivedCount})
          </button>
        </div>
      </div>

      {filteredClients.length === 0 ? (
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] p-12 text-center">
          <User size={48} className="mx-auto mb-4 text-[var(--ad-text-disabled)]" />
          <p className="text-[var(--ad-text-secondary)] font-medium text-sm">{searchTerm ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredClients.map((client) => (
            <motion.div
              key={client.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] hover:border-[var(--ad-border-hover)] transition-colors p-5 group flex flex-col"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="p-2 bg-[var(--ad-surface-alt)] rounded-md text-[var(--ad-text-secondary)] border border-[var(--ad-border-subtle)]">
                  <User size={20} />
                </div>
                <div className="flex gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => handleEdit(client)}
                    aria-label={`Editar ${client.name}`}
                    title={`Editar ${client.name}`}
                    className="p-2 text-[var(--ad-text-secondary)] hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                  >
                    <PencilSimple size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchiveToggle(client, !client.is_archived)}
                    aria-label={client.is_archived ? `Reativar ${client.name}` : `Arquivar ${client.name}`}
                    title={client.is_archived ? `Reativar ${client.name}` : `Arquivar ${client.name}`}
                    className="p-2 text-[var(--ad-text-secondary)] hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                  >
                    {client.is_archived ? <ArrowCounterClockwise size={18} /> : <Archive size={18} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openDeleteModal(client)}
                    aria-label={`Excluir ${client.name}`}
                    title={`Excluir ${client.name}`}
                    className="p-2 text-[var(--ad-text-secondary)] hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash size={18} />
                  </button>
                </div>
              </div>

              <h3 className="font-semibold text-lg text-[var(--ad-text)] mb-3">{client.name}</h3>

              {/* Stats de pedidos */}
              {(client.order_count ?? 0) > 0 && (
                <div className="grid grid-cols-3 gap-2 mb-4 flex-shrink-0">
                  <div className="text-center p-2 bg-[var(--ad-surface-alt)] rounded-md border border-[var(--ad-border-subtle)]">
                    <p className="text-[10px] uppercase font-semibold text-[var(--ad-text-muted)] tracking-wider">Pedidos</p>
                    <p className="font-semibold text-[var(--ad-text)] text-sm">{client.order_count}</p>
                  </div>
                  <div className="text-center p-2 bg-[var(--ad-surface-alt)] rounded-md border border-[var(--ad-border-subtle)]">
                    <p className="text-[10px] uppercase font-semibold text-[var(--ad-text-muted)] tracking-wider">Total Gasto</p>
                    <p className="font-semibold text-[var(--ad-text)] text-xs truncate tabular-nums" title={formatCurrency(Number(client.total_spent || 0))}>
                      {formatCurrency(Number(client.total_spent || 0))}
                    </p>
                  </div>
                  <div className="text-center p-2 bg-[var(--ad-surface-alt)] rounded-md border border-[var(--ad-border-subtle)]">
                    <p className="text-[10px] uppercase font-semibold text-[var(--ad-text-muted)] tracking-wider">Último</p>
                    <p className="font-semibold text-[var(--ad-text)] text-xs">
                      {client.last_order_date ? new Date(client.last_order_date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }) : '-'}
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-2 mt-auto text-xs text-[var(--ad-text-secondary)] font-medium">
                {client.phone && (
                  <div className="flex items-center gap-2">
                    <Phone size={14} className="text-[var(--ad-text-muted)]" />
                    <span>{client.phone}</span>
                  </div>
                )}
                {client.email && (
                  <div className="flex items-center gap-2">
                    <EnvelopeSimple size={14} className="text-[var(--ad-text-muted)]" />
                    <span className="truncate">{client.email}</span>
                  </div>
                )}
                {client.address && (
                  <div className="flex items-start gap-2">
                    <MapPin size={14} className="mt-0.5 flex-shrink-0 text-[var(--ad-text-muted)]" />
                    <span className="line-clamp-2">{client.address}</span>
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[100] p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[var(--ad-surface)] rounded-xl p-5 w-full max-w-2xl shadow-xl flex flex-col max-h-[90vh]"
            >
              <h3 className="text-lg font-semibold text-[var(--ad-text)] mb-5 shrink-0">
                {formData.id ? 'Editar Cliente' : 'Novo Cliente'}
              </h3>

              <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto custom-scrollbar flex-1 pr-1">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider mb-1.5">Nome</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] focus:border-[var(--ad-primary)] outline-none text-sm font-medium transition-colors"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider mb-1.5">Telefone / WhatsApp</label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: formatPhoneMask(e.target.value) })}
                      placeholder="(11) 98765-4321"
                      maxLength={15}
                      className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] focus:border-[var(--ad-primary)] outline-none text-sm font-medium transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider mb-1.5">Email</label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] focus:border-[var(--ad-primary)] outline-none text-sm font-medium transition-colors"
                    />
                  </div>
                </div>

                <div className="bg-[var(--ad-surface-alt)] p-4 rounded-md border border-[var(--ad-border-subtle)] space-y-4">
                  <div className="flex items-center gap-2 mb-2">
                    <MapPin size={16} className="text-[var(--ad-text-secondary)]" />
                    <h4 className="font-semibold text-[var(--ad-text)] text-sm">Endereço de Entrega</h4>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider mb-1.5">CEP</label>
                      <div className="relative">
                        <input
                          type="text"
                          value={cep}
                          onChange={(e) => setCep(e.target.value.replace(/\D/g, '').slice(0, 8))}
                          placeholder="Ex: 01001000"
                          className="w-full pl-3 pr-24 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] focus:border-[var(--ad-primary)] outline-none text-sm transition-colors"
                        />
                        <button
                          type="button"
                          onClick={handleCepSearch}
                          disabled={cepLoading || cep.length !== 8}
                          className="absolute right-1 top-1/2 -translate-y-1/2 text-[var(--ad-primary)] bg-[var(--ad-surface)] hover:bg-rose-50 disabled:bg-[var(--ad-surface-alt)] disabled:text-[var(--ad-text-disabled)] font-semibold text-xs px-3 py-1 rounded border border-[var(--ad-border)] transition-colors"
                        >
                          {cepLoading ? '...' : 'Buscar'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="md:col-span-3">
                      <label className="block text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider mb-1.5">Endereço Completo</label>
                      <textarea
                        value={addressDetails.base}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAddressDetails(p => ({ ...p, base: val }));
                          updateFullAddress(val, addressDetails.number);
                        }}
                        className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] focus:border-[var(--ad-primary)] outline-none text-sm transition-colors"
                        rows={2}
                        placeholder="Ex: Rua, Bairro, Cidade - UF"
                      />
                    </div>
                    <div className="md:col-span-1">
                      <label className="block text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider mb-1.5">Número / Comp.</label>
                      <input
                        id="numInput"
                        type="text"
                        value={addressDetails.number}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAddressDetails(p => ({ ...p, number: val }));
                          updateFullAddress(addressDetails.base, val);
                        }}
                        placeholder="Ex: 1000"
                        className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] focus:border-[var(--ad-primary)] outline-none text-sm transition-colors"
                      />
                    </div>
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

      {/* Modal de Confirmação - Excluir Cliente */}
      <AnimatePresence>
        {deleteModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[200] p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[var(--ad-surface)] rounded-xl shadow-xl max-w-sm w-full p-6 text-center"
            >
              {clientToDelete && clientToDelete.orderCount > 0 ? (
                <>
                  <WarningCircle size={32} className="text-amber-500 mx-auto mb-3" />
                  <h3 className="text-base font-semibold text-[var(--ad-text)]">Cliente possui histórico</h3>
                  <p className="text-sm text-[var(--ad-text-secondary)] mt-1 mb-6">
                    <strong>{clientToDelete.name}</strong> possui <strong>{clientToDelete.orderCount} encomenda(s)</strong> registrada(s) e não pode ser excluído para preservar seu histórico financeiro. Você pode arquivá-lo para ocultá-lo da lista ativa.
                  </p>
                  <div className="flex gap-3 w-full">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => setDeleteModalOpen(false)}
                      className="flex-1 px-4 py-2 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md hover:bg-[var(--ad-surface-alt)] font-medium text-xs transition-colors disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    {!clientToDelete.isArchived && (
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => handleArchiveToggle(clientToDelete, true)}
                        className="flex-1 px-4 py-2 text-white bg-amber-600 rounded-md hover:bg-amber-700 font-medium text-xs transition-colors flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <Archive size={14} />
                        {deleting ? 'Arquivando...' : 'Arquivar Cliente'}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <Trash size={32} className="text-red-500 mx-auto mb-3" />
                  <h3 className="text-base font-semibold text-[var(--ad-text)]">Excluir Cliente?</h3>
                  <p className="text-sm text-[var(--ad-text-secondary)] mt-1 mb-6">
                    Esta ação não pode ser desfeita. <strong>{clientToDelete?.name}</strong> será removido permanentemente do cadastro.
                  </p>

                  <div className="flex gap-3 w-full">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => setDeleteModalOpen(false)}
                      className="flex-1 px-4 py-2 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md hover:bg-[var(--ad-surface-alt)] font-medium text-xs transition-colors disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={handleDelete}
                      className="flex-1 px-4 py-2 text-white bg-red-600 rounded-md hover:bg-red-700 font-medium text-xs transition-colors flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <Trash size={14} />
                      {deleting ? 'Excluindo...' : 'Sim, Excluir'}
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
