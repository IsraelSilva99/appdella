import React, { useState, useEffect, startTransition, useMemo } from 'react';
import axios from 'axios';
import {
    Plus, PencilSimple, Trash, CheckCircle, Clock, XCircle,
    PlayCircle, Link, CalendarBlank, X, Package
} from '@phosphor-icons/react';
import { CupcakeIcon } from '../components/CupcakeIcon';
import { AnimatePresence, motion } from 'framer-motion';
import { formatDate } from '../utils/format';
import { useToast } from '../context/ToastContext';
import ProUpgradeModal from '../components/ProUpgradeModal';
import { getApiError, isProPlanError } from '../utils/apiError';
import { usePlanUsage } from '../hooks/usePlanUsage';
import Select from '../components/ui/Select';
import DatePicker from '../components/ui/DatePicker';
import PageHeader from '../components/ui/PageHeader';

interface ProductionBatch {
    id: number;
    recipe_id: number;
    recipe_name: string;
    order_id: number | null;
    quantity: number;
    unit: string;
    production_date: string;
    expiry_date: string | null;
    status: 'planejado' | 'em_producao' | 'concluido' | 'cancelado';
    notes: string | null;
    started_at: string | null;
}

interface OrderOption {
    id: number;
    client_name: string;
    delivery_date: string;
    total_amount: number;
}

interface Recipe {
    id: number;
    name: string;
    yield_amount: number;
    yield_unit: string;
}

type Status = 'planejado' | 'em_producao' | 'concluido' | 'cancelado';

const STATUS_META: Record<Status, { label: string; bg: string; text: string; border: string; dot: string }> = {
    planejado: { label: 'Planejado', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', dot: 'bg-blue-500' },
    em_producao: { label: 'Em Produção', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-500' },
    concluido: { label: 'Concluído', bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200', dot: 'bg-green-500' },
    cancelado: { label: 'Cancelado', bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', dot: 'bg-red-500' },
};

function StatusBadge({ status }: { status: Status }) {
    const m = STATUS_META[status];
    return (
        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold border ${m.bg} ${m.text} ${m.border} uppercase tracking-wide`}>
            <span className={`w-1.5 h-1.5 rounded-full ${m.dot}`} />
            {m.label}
        </span>
    );
}

const FILTERS: { value: string; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'planejado', label: 'Planejados' },
    { value: 'em_producao', label: 'Em Produção' },
    { value: 'concluido', label: 'Concluídos' },
    { value: 'cancelado', label: 'Cancelados' },
];

const UNITS = ['un', 'kg', 'g', 'L', 'ml', 'fatia', 'porção', 'duzia', 'caixa'];

const getTodaySaoPaulo = () => {
    return formatDate(new Date(), 'yyyy-MM-dd');
};

export default function Production() {
    const toast = useToast();
    const [batches, setBatches] = useState<ProductionBatch[]>([]);
    const [initialDataLoaded, setInitialDataLoaded] = useState(false);
    const [recipes, setRecipes] = useState<Recipe[]>([]);
    const [orders, setOrders] = useState<OrderOption[]>([]);
    const [filter, setFilter] = useState('all');
    const [showModal, setShowModal] = useState(false);
    const [editingBatch, setEditingBatch] = useState<ProductionBatch | null>(null);
    const [loading, setLoading] = useState(false);
    const [isProModalOpen, setIsProModalOpen] = useState(false);
    const [proModalMessage, setProModalMessage] = useState<string | undefined>(undefined);
    const { isPro, usage, limits, loaded: usageLoaded, refreshUsage } = usePlanUsage();
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [completingBatch, setCompletingBatch] = useState<ProductionBatch | null>(null);

    const [form, setForm] = useState({
        recipe_id: '',
        order_id: '',
        quantity: '',
        unit: 'un',
        production_date: getTodaySaoPaulo(),
        expiry_date: '',
        status: 'planejado' as Status,
        notes: '',
    });

    const token = () => localStorage.getItem('token');
    const headers = () => ({ Authorization: `Bearer ${token()}` });

    const fetchBatches = () => {
        const h = headers();
        axios.get('/api/production/batches', { headers: h })
            .then(res => {
                startTransition(() => {
                    setBatches(res.data);
                    setInitialDataLoaded(true);
                });
            })
            .catch(err => {
                console.error('Erro ao buscar lotes:', err);
                setInitialDataLoaded(true);
            });
    };

    const fetchRecipes = () => {
        const h = headers();
        axios.get('/api/recipes', { headers: h })
            .then(res => setRecipes(res.data))
            .catch(err => console.error('Erro ao buscar receitas:', err));
    };

    const fetchOrders = () => {
        const h = headers();
        axios.get('/api/orders', { headers: h })
            .then(res => setOrders(res.data.filter((o: any) => o.status === 'pending' || o.status === 'confirmed')))
            .catch(err => console.error('Erro ao buscar pedidos:', err));
    };

    const fetchAll = () => {
        fetchBatches();
        fetchRecipes();
        fetchOrders();
    };

    useEffect(() => {
        fetchBatches();
        fetchRecipes();
        fetchOrders();

        const interval = setInterval(() => {
            fetchBatches();
            fetchOrders();
        }, 10000);

        return () => clearInterval(interval);
    }, []);

    // Bloquear scroll quando algum modal estiver aberto
    useEffect(() => {
        if (showModal || deleteId || completingBatch || isProModalOpen) {
            document.body.style.overflow = 'hidden';
            document.documentElement.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
            document.documentElement.style.overflow = '';
        }

        return () => {
            document.body.style.overflow = '';
            document.documentElement.style.overflow = '';
        };
    }, [showModal, deleteId, completingBatch, isProModalOpen]);

    const resetForm = () => {
        setEditingBatch(null);
        setForm({ recipe_id: '', order_id: '', quantity: '', unit: 'un', production_date: getTodaySaoPaulo(), expiry_date: '', status: 'planejado', notes: '' });
    };

    useEffect(() => {
        if (!showModal) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setShowModal(false);
                resetForm();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [showModal]);

    const openCreate = () => {
        if (usageLoaded && !isPro && usage.production >= limits.production) {
            setProModalMessage(`Você atingiu o limite de ${limits.production} lotes de produção do plano gratuito (${usage.production}/${limits.production}). Faça o upgrade para o Plano Pro para produção ilimitada!`);
            setIsProModalOpen(true);
            return;
        }
        resetForm();
        setShowModal(true);
    };

    const openEdit = (b: ProductionBatch) => {
        setEditingBatch(b);
        setForm({
            recipe_id: b.recipe_id.toString(),
            order_id: b.order_id?.toString() || '',
            quantity: b.quantity.toString(),
            unit: b.unit,
            production_date: b.production_date?.split('T')[0] || '',
            expiry_date: b.expiry_date?.split('T')[0] || '',
            status: b.status,
            notes: b.notes || '',
        });
        setShowModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            if (editingBatch) {
                await axios.put(`/api/production/batches/${editingBatch.id}`, form, { headers: headers() });
                toast.success('Lote atualizado!');
            } else {
                await axios.post('/api/production/batches', form, { headers: headers() });
                toast.success('Lote criado!');
            }
            fetchAll();
            refreshUsage();
            setShowModal(false);
            resetForm();
        } catch (err: any) {
            const msg = getApiError(err, 'Erro ao salvar lote');
            if (isProPlanError(err)) { setProModalMessage(msg); setIsProModalOpen(true); }
            else toast.error(msg);
        } finally { setLoading(false); }
    };

    const quickStatus = async (batch: ProductionBatch, newStatus: Status) => {
        if (newStatus === 'concluido' && batch.status !== 'concluido') {
            setCompletingBatch(batch);
            return;
        }
        await doStatusChange(batch, newStatus);
    };

    const doStatusChange = async (batch: ProductionBatch, newStatus: Status) => {
        setLoading(true);

        // Atualização otimista para o timer aparecer na hora
        if (newStatus === 'em_producao') {
            setBatches(prev => prev.map(b =>
                b.id === batch.id ? { ...b, status: newStatus, started_at: new Date().toISOString() } : b
            ));
        }

        try {
            await axios.put(`/api/production/batches/${batch.id}`, {
                recipe_id: batch.recipe_id, order_id: batch.order_id ?? null, quantity: batch.quantity, unit: batch.unit,
                production_date: batch.production_date, expiry_date: batch.expiry_date,
                status: newStatus, notes: batch.notes,
            }, { headers: headers() });

            if (newStatus === 'concluido') toast.success('Produção concluída! Estoque atualizado.');
            else toast.success('Status atualizado!');
            fetchAll();
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'Erro ao atualizar status');
            fetchAll(); // Reverte se der erro
        } finally {
            setLoading(false);
            setCompletingBatch(null);
        }
    };

    const handleDelete = async () => {
        if (!deleteId) return;
        try {
            await axios.delete(`/api/production/batches/${deleteId}`, { headers: headers() });
            toast.success('Lote excluído!');
            fetchAll();
            refreshUsage();
        } catch (err: any) {
            toast.error(getApiError(err, 'Erro ao excluir lote.'));
        }
        finally { setDeleteId(null); }
    };

    const displayed = useMemo(() => filter === 'all' ? batches : batches.filter(b => b.status === filter), [batches, filter]);
    const counts = useMemo(() => ({
        planejado: batches.filter(b => b.status === 'planejado').length,
        em_producao: batches.filter(b => b.status === 'em_producao').length,
        concluido: batches.filter(b => b.status === 'concluido').length,
        cancelado: batches.filter(b => b.status === 'cancelado').length,
    }), [batches]);

    const SkeletonRow = () => (
        <div className="px-4 py-4 animate-pulse border-b border-[var(--ad-border-subtle)]">
            <div className="hidden md:grid grid-cols-[2fr_120px_130px_140px_120px_80px] gap-4 items-center">
                <div className="h-4 bg-[var(--ad-surface-alt)] rounded w-3/4"></div>
                <div className="h-4 bg-[var(--ad-surface-alt)] rounded w-1/2"></div>
                <div className="h-4 bg-[var(--ad-surface-alt)] rounded w-full"></div>
                <div className="h-5 bg-[var(--ad-surface-alt)] rounded w-20 mx-auto"></div>
                <div className="h-6 bg-[var(--ad-surface-alt)] rounded w-16 mx-auto"></div>
                <div className="flex gap-2 justify-end">
                    <div className="h-6 w-6 bg-[var(--ad-surface-alt)] rounded"></div>
                    <div className="h-6 w-6 bg-[var(--ad-surface-alt)] rounded"></div>
                </div>
            </div>
            <div className="md:hidden space-y-3">
                <div className="flex justify-between">
                    <div className="h-4 bg-[var(--ad-surface-alt)] rounded w-1/2"></div>
                    <div className="h-5 bg-[var(--ad-surface-alt)] rounded w-20"></div>
                </div>
                <div className="h-3 bg-[var(--ad-surface-alt)] rounded w-1/3"></div>
                <div className="h-6 bg-[var(--ad-surface-alt)] rounded w-full"></div>
            </div>
        </div>
    );

    return (
        <div className="space-y-6">
            <PageHeader
                title="Produção"
                subtitle={
                    usageLoaded
                        ? (isPro
                            ? `Gerencie seus lotes de produção · Plano Pro (${usage.production} lotes · ilimitado)`
                            : `Gerencie seus lotes de produção · Plano Grátis (${usage.production}/${limits.production})`)
                        : "Gerencie seus lotes de produção"
                }
                action={{
                    label: "Novo Lote",
                    onClick: openCreate,
                    icon: Plus
                }}
            />

            {/* Resumo rápido */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                    { status: 'planejado', icon: Clock, color: 'text-blue-600 bg-blue-50 border-blue-200' },
                    { status: 'em_producao', icon: CupcakeIcon, color: 'text-amber-600 bg-amber-50 border-amber-200' },
                    { status: 'concluido', icon: CheckCircle, color: 'text-green-600 bg-green-50 border-green-200' },
                    { status: 'cancelado', icon: XCircle, color: 'text-red-600 bg-red-50 border-red-200' },
                ].map(({ status, icon: Icon, color }) => (
                    <button
                        key={status}
                        onClick={() => startTransition(() => setFilter(filter === status ? 'all' : status))}
                        className={`flex items-center gap-3 p-3.5 rounded-lg border text-left transition-colors ${filter === status ? color : 'bg-[var(--ad-surface)] border-[var(--ad-border)] text-[var(--ad-text)] hover:bg-[var(--ad-surface-alt)]'}`}
                    >
                        <Icon size={20} className="flex-shrink-0" />
                        <div>
                            <p className="text-lg font-bold leading-none tabular-nums">{counts[status as keyof typeof counts]}</p>
                            <p className="text-[10px] mt-0.5 opacity-80 uppercase tracking-wide font-medium">{STATUS_META[status as Status].label}</p>
                        </div>
                    </button>
                ))}
            </div>

            {/* Filtros */}
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                {FILTERS.map(f => (
                    <button
                        key={f.value}
                        onClick={() => startTransition(() => setFilter(f.value))}
                        className={`px-3 py-1.5 rounded-md font-medium text-xs transition-colors whitespace-nowrap flex-shrink-0 ${filter === f.value ? 'bg-[var(--ad-text)] text-white' : 'bg-[var(--ad-surface)] text-[var(--ad-text-secondary)] border border-[var(--ad-border)] hover:bg-[var(--ad-surface-alt)]'
                            }`}
                    >
                        {f.label}
                    </button>
                ))}
            </div>

            {/* Tabela / Conteúdo */}
            {!initialDataLoaded ? (
                <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] overflow-hidden">
                    <div className="hidden md:grid grid-cols-[2fr_120px_130px_140px_120px_80px] gap-4 px-6 py-3 bg-[var(--ad-surface-alt)] border-b border-[var(--ad-border-subtle)]">
                        <div className="h-3 bg-[var(--ad-surface-alt)] rounded w-16"></div>
                        <div className="h-3 bg-[var(--ad-surface-alt)] rounded w-16"></div>
                        <div className="h-3 bg-[var(--ad-surface-alt)] rounded w-24"></div>
                        <div className="h-3 bg-[var(--ad-surface-alt)] rounded w-12 mx-auto"></div>
                        <div className="h-3 bg-[var(--ad-surface-alt)] rounded w-12 mx-auto"></div>
                        <div></div>
                    </div>
                    <div>
                        <SkeletonRow />
                        <SkeletonRow />
                        <SkeletonRow />
                    </div>
                </div>
            ) : displayed.length === 0 ? (
                <div className="text-center py-12 bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)]">
                    <Package size={32} className="mx-auto mb-3 text-[var(--ad-text-disabled)]" />
                    <p className="text-sm font-medium text-[var(--ad-text)]">Nenhum lote encontrado</p>
                    <p className="text-[11px] text-[var(--ad-text-muted)] mt-1">Experimente mudar os filtros.</p>
                </div>
            ) : (
                <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] overflow-hidden">
                    {/* Desktop */}
                    <div className="hidden md:grid grid-cols-[2fr_120px_130px_140px_120px_80px] gap-4 px-6 py-3 bg-[var(--ad-surface-alt)] border-b border-[var(--ad-border-subtle)] text-[10px] font-semibold text-[var(--ad-text-muted)] uppercase tracking-wider text-center">
                        <span className="text-left">Receita</span>
                        <span>Quantidade</span>
                        <span>Produção</span>
                        <span>Status</span>
                        <span>Ação</span>
                        <span></span>
                    </div>

                    <div className="divide-y divide-[var(--ad-border-subtle)]">
                        {displayed.map((batch) => (
                            <motion.div
                                key={batch.id}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="px-4 md:px-6 py-3 hover:bg-[var(--ad-surface-alt)] transition-colors"
                            >
                                {/* Mobile */}
                                <div className="md:hidden space-y-2">
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <p className="font-medium text-[var(--ad-text)] text-sm">{batch.recipe_name}</p>
                                            <p className="text-[11px] text-[var(--ad-text-muted)] tabular-nums">{Number(batch.quantity)} {batch.unit} · {formatDate(batch.production_date)}</p>
                                        </div>
                                        <StatusBadge status={batch.status} />
                                    </div>
                                    <div className="flex gap-2 pt-2 border-t border-[var(--ad-border-subtle)]">
                                        {batch.status === 'planejado' && (
                                            <button onClick={() => quickStatus(batch, 'em_producao')} className="flex-1 text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 py-1.5 rounded uppercase tracking-wider hover:bg-amber-100 transition-colors">Iniciar</button>
                                        )}
                                        {batch.status === 'em_producao' && (
                                            <button onClick={() => quickStatus(batch, 'concluido')} className="flex-1 text-[11px] font-bold bg-green-50 text-green-700 border border-green-200 py-1.5 rounded uppercase tracking-wider hover:bg-green-100 transition-colors">Concluir</button>
                                        )}
                                        <button onClick={() => openEdit(batch)} className="px-3 py-1.5 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded hover:bg-[var(--ad-surface-alt)] transition-colors"><PencilSimple size={14} /></button>
                                        <button onClick={() => setDeleteId(batch.id)} className="px-3 py-1.5 bg-red-50 text-red-600 border border-red-100 rounded hover:bg-red-100 transition-colors"><Trash size={14} /></button>
                                    </div>
                                </div>

                                {/* Desktop */}
                                <div className="hidden md:grid grid-cols-[2fr_120px_130px_140px_120px_80px] gap-4 items-center text-center">
                                    <div className="text-left">
                                        <p className="font-medium text-[var(--ad-text)] text-sm">{batch.recipe_name}</p>
                                        {batch.order_id && (
                                            <p className="text-[10px] text-[var(--ad-text-muted)] flex items-center gap-1 mt-0.5">
                                                <Link size={10} /> Pedido #{batch.order_id}
                                            </p>
                                        )}
                                        {batch.notes && <p className="text-[10px] text-[var(--ad-text-muted)] mt-0.5 truncate max-w-xs">{batch.notes}</p>}
                                    </div>
                                    <div className="flex items-center justify-center gap-1 text-sm tabular-nums">
                                        <span className="font-semibold text-[var(--ad-text)]">{Number(batch.quantity)}</span>
                                        <span className="text-[var(--ad-text-secondary)]">{batch.unit}</span>
                                    </div>
                                    <div className="flex items-center justify-center gap-1.5 text-xs text-[var(--ad-text-secondary)] tabular-nums">
                                        <CalendarBlank size={12} className="text-[var(--ad-text-muted)]" />
                                        {formatDate(batch.production_date)}
                                    </div>
                                    <div className="flex justify-center">
                                        <StatusBadge status={batch.status} />
                                    </div>
                                    <div className="flex justify-center">
                                        {batch.status === 'planejado' && (
                                            <button
                                                onClick={() => quickStatus(batch, 'em_producao')}
                                                disabled={loading}
                                                className="flex items-center gap-1 text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 px-2 py-1 rounded uppercase tracking-wider hover:bg-amber-100 transition-colors disabled:opacity-50"
                                            >
                                                <PlayCircle size={12} /> Iniciar
                                            </button>
                                        )}
                                        {batch.status === 'em_producao' && (
                                            <button
                                                onClick={() => quickStatus(batch, 'concluido')}
                                                disabled={loading}
                                                className="flex items-center gap-1 text-[10px] font-bold bg-green-50 text-green-700 border border-green-200 px-2 py-1 rounded uppercase tracking-wider hover:bg-green-100 transition-colors disabled:opacity-50"
                                            >
                                                <CheckCircle size={12} /> Concluir
                                            </button>
                                        )}
                                        {(batch.status === 'concluido' || batch.status === 'cancelado') && (
                                            <span className="text-[10px] text-[var(--ad-text-muted)]">—</span>
                                        )}
                                    </div>
                                    <div className="flex gap-1 justify-end">
                                        {batch.status === 'concluido' ? (
                                            <span
                                                className="text-[10px] font-medium text-[var(--ad-text-muted)] px-2 py-1 rounded bg-[var(--ad-surface-alt)] border border-[var(--ad-border-subtle)]"
                                                title="Lotes concluídos não podem ser editados ou excluídos para preservar estoque e custos. Ajuste o estoque manualmente ou estorne a encomenda vinculada."
                                            >
                                                Bloqueado
                                            </span>
                                        ) : (
                                            <>
                                                <button onClick={() => openEdit(batch)} className="p-1.5 hover:bg-[var(--ad-surface-alt)] rounded text-[var(--ad-text-secondary)] transition-colors" title="Editar"><PencilSimple size={14} /></button>
                                                <button onClick={() => setDeleteId(batch.id)} className="p-1.5 hover:bg-red-50 rounded text-red-500 transition-colors" title="Excluir"><Trash size={14} /></button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                </div>
            )}

            {/* Modal Criar/Editar */}
            <AnimatePresence>
                {showModal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
                        onClick={() => { setShowModal(false); resetForm(); }}
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-[var(--ad-surface)] rounded-xl w-full max-w-lg shadow-xl flex flex-col max-h-[90vh]"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between p-5 border-b border-[var(--ad-border)] shrink-0">
                                <h3 className="text-base font-semibold text-[var(--ad-text)]">{editingBatch ? 'Editar Lote' : 'Novo Lote de Produção'}</h3>
                                <button onClick={() => { setShowModal(false); resetForm(); }} className="p-1.5 hover:bg-[var(--ad-surface-alt)] rounded-md text-[var(--ad-text-muted)] transition-colors"><X size={16} /></button>
                            </div>
                            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
                                <form id="production-form" onSubmit={handleSubmit} className="space-y-4">
                                    <div>
                                        <Select
                                            label="Receita"
                                            required
                                            value={form.recipe_id}
                                            onChange={value => {
                                                const r = recipes.find(x => x.id === Number(value));
                                                setForm(f => ({ ...f, recipe_id: value, unit: r?.yield_unit || 'un' }));
                                            }}
                                            options={[
                                                { value: '', label: 'Selecione a receita' },
                                                ...recipes.map(r => ({ value: r.id.toString(), label: `${r.name} (rende ${Number(r.yield_amount)} ${r.yield_unit})` }))
                                            ]}
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="md:col-span-1">
                                            <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Quantidade *</label>
                                            <input
                                                required
                                                type="number"
                                                step="0.01"
                                                min="0.01"
                                                value={form.quantity}
                                                onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
                                                className="w-full px-3 py-2 border border-[var(--ad-border)] rounded-md focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm tabular-nums"
                                                placeholder="Ex: 5"
                                            />
                                        </div>
                                        <div className="md:col-span-1">
                                            <Select
                                                label="Unidade"
                                                value={form.unit}
                                                onChange={value => setForm(f => ({ ...f, unit: value }))}
                                                options={UNITS.map(u => ({ value: u, label: u }))}
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="md:col-span-1">
                                            <DatePicker
                                                label="Data de Produção"
                                                required
                                                value={form.production_date}
                                                onChange={value => setForm(f => ({ ...f, production_date: value }))}
                                            />
                                        </div>
                                        <div className="md:col-span-1">
                                            <DatePicker
                                                label="Validade"
                                                value={form.expiry_date}
                                                onChange={value => setForm(f => ({ ...f, expiry_date: value }))}
                                                placeholder="Sem validade"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <Select
                                            label="Status"
                                            value={form.status}
                                            onChange={value => setForm(f => ({ ...f, status: value as Status }))}
                                            options={editingBatch ? [
                                                { value: 'planejado', label: 'Planejado' },
                                                { value: 'em_producao', label: 'Em Produção' },
                                                { value: 'concluido', label: 'Concluído' },
                                                { value: 'cancelado', label: 'Cancelado' }
                                            ] : [
                                                { value: 'planejado', label: 'Planejado' },
                                                { value: 'em_producao', label: 'Em Produção' }
                                            ]}
                                        />
                                        {!editingBatch && (
                                            <p className="text-[11px] text-[var(--ad-text-muted)] mt-1">
                                                Para baixar o estoque, crie o lote e clique em <strong>Concluir</strong> na lista.
                                            </p>
                                        )}
                                    </div>

                                    {orders.length > 0 && (
                                        <div>
                                            <Select
                                                label="Vincular a Encomenda"
                                                value={form.order_id}
                                                onChange={value => setForm(f => ({ ...f, order_id: value }))}
                                                options={[
                                                    { value: '', label: 'Nenhuma' },
                                                    ...orders.map(o => ({
                                                        value: o.id.toString(),
                                                        label: `${o.client_name} — ${new Date(o.delivery_date).toLocaleDateString('pt-BR')} — R$ ${Number(o.total_amount).toFixed(2)}`
                                                    }))
                                                ]}
                                            />
                                        </div>
                                    )}

                                    <div>
                                        <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Observações</label>
                                        <textarea
                                            value={form.notes || ''}
                                            onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                                            rows={2}
                                            className="w-full px-3 py-2 border border-[var(--ad-border)] rounded-md focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm resize-y min-h-[60px]"
                                            placeholder="Observações opcionais..."
                                        />
                                    </div>
                                </form>
                            </div>
                            <div className="flex-shrink-0 p-4 border-t border-[var(--ad-border)] flex gap-3">
                                <button type="button" onClick={() => { setShowModal(false); resetForm(); }} className="flex-1 py-2 border border-[var(--ad-border)] bg-[var(--ad-surface)] text-[var(--ad-text-secondary)] rounded-md font-medium text-sm hover:bg-[var(--ad-surface-alt)] transition-colors">Cancelar</button>
                                <button type="submit" form="production-form" disabled={loading} className="flex-1 py-2 bg-[var(--ad-primary)] text-white rounded-md font-medium text-sm hover:bg-[var(--ad-primary-hover)] transition-colors disabled:opacity-60">
                                    {loading ? 'Salvando...' : editingBatch ? 'Salvar' : 'Criar Lote'}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Modal Confirmar Conclusão */}
            <AnimatePresence>
                {completingBatch && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-[var(--ad-surface)] rounded-xl w-full max-w-sm shadow-xl p-6 text-center"
                        >
                            <div className="w-12 h-12 bg-green-50 border border-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                <CheckCircle size={24} className="text-green-600" />
                            </div>
                            <h3 className="text-base font-semibold text-[var(--ad-text)] mb-2">Concluir Produção?</h3>
                            <p className="text-sm text-[var(--ad-text-secondary)] mb-1">
                                <span className="font-semibold text-[var(--ad-text)]">{completingBatch.recipe_name}</span> — {Number(completingBatch.quantity)} {completingBatch.unit}
                            </p>
                            <p className="text-[11px] text-[var(--ad-text-muted)] mb-5">Isso atualizará o estoque e registrará o custo.</p>
                            <div className="flex gap-3">
                                <button onClick={() => setCompletingBatch(null)} className="flex-1 py-2 border border-[var(--ad-border)] bg-[var(--ad-surface)] text-[var(--ad-text-secondary)] rounded-md font-medium text-sm hover:bg-[var(--ad-surface-alt)] transition-colors">Cancelar</button>
                                <button onClick={() => doStatusChange(completingBatch, 'concluido')} disabled={loading} className="flex-1 py-2 bg-green-600 text-white rounded-md font-medium text-sm hover:bg-green-700 transition-colors disabled:opacity-60">
                                    {loading ? 'Processando...' : 'Confirmar'}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Modal Confirmar Exclusão */}
            <AnimatePresence>
                {deleteId && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-[var(--ad-surface)] rounded-xl w-full max-w-sm shadow-xl p-6 text-center"
                        >
                            <div className="w-12 h-12 bg-red-50 border border-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                <Trash size={24} className="text-red-500" />
                            </div>
                            <h3 className="text-base font-semibold text-[var(--ad-text)] mb-2">Excluir Lote?</h3>
                            <p className="text-sm text-[var(--ad-text-secondary)] mb-5">Esta ação não pode ser desfeita.</p>
                            <div className="flex gap-3">
                                <button onClick={() => setDeleteId(null)} className="flex-1 py-2 border border-[var(--ad-border)] bg-[var(--ad-surface)] text-[var(--ad-text-secondary)] rounded-md font-medium text-sm hover:bg-[var(--ad-surface-alt)] transition-colors">Cancelar</button>
                                <button onClick={handleDelete} className="flex-1 py-2 bg-red-600 text-white rounded-md font-medium text-sm hover:bg-red-700 transition-colors">Excluir</button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            <ProUpgradeModal isOpen={isProModalOpen} onClose={() => setIsProModalOpen(false)} message={proModalMessage || "Você atingiu o limite de lotes de produção do plano gratuito. Faça upgrade para criar lotes ilimitados!"} />
        </div>
    );
}
