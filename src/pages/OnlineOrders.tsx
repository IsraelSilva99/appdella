import React, { useEffect, useState } from 'react';
import axios from 'axios';
import LoadingSpinner from '../components/LoadingSpinner';
import {
    ShoppingBag,
    CheckCircle2,
    XCircle,
    Phone,
    MapPin,
    CreditCard,
    AlertCircle,
    DollarSign,
    Mail,
    Bike,
    Store,
    X,
    Check,
    Ban,
    ArrowRight,
    FileText,
    MessageCircle,
    Calendar,
    Clock
} from 'lucide-react';
import AnimatedLucideIcon from '../components/ui/AnimatedIcon';
import { CupcakeIcon } from '../components/CupcakeIcon';
import { motion, AnimatePresence } from 'framer-motion';
import { formatCurrency, formatDate } from '../utils/format';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import { useRealtime } from '../hooks/useRealtime';

interface OnlineOrder {
    id: number;
    order_number: string;
    customer_name: string;
    customer_email: string;
    customer_phone: string;
    delivery_type: 'delivery' | 'pickup';
    delivery_address: string;
    delivery_fee: number;
    payment_method: string;
    payment_status: 'pending' | 'paid' | 'failed' | 'refunded';
    subtotal: number;
    total: number;
    coupon_discount?: number;
    status: 'pending' | 'approved' | 'preparing' | 'ready' | 'completed' | 'cancelled';
    notes: string;
    items_count: number;
    created_at: string;
    delivery_date: string;
    items?: OrderItem[];
}

interface OrderItem {
    id: number;
    recipe_name: string;
    quantity: number;
    unit_price: number;
    total_price: number;
    notes: string;
}

const STATUS_META: Record<string, { label: string; bg: string; text: string; border: string; dot: string }> = {
    pending: { label: 'Pendente', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-500' },
    approved: { label: 'Aprovado', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', dot: 'bg-blue-500' },
    preparing: { label: 'Em Preparo', bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200', dot: 'bg-purple-500' },
    ready: { label: 'Pronto', bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200', dot: 'bg-green-500' },
    completed: { label: 'Concluído', bg: 'bg-gray-100', text: 'text-gray-600', border: 'border-[var(--ad-border)]', dot: 'bg-gray-400' },
    cancelled: { label: 'Cancelado', bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', dot: 'bg-red-500' },
};

function StatusBadge({ status }: { status: string }) {
    const meta = STATUS_META[status] || STATUS_META.pending;
    return (
        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold border ${meta.bg} ${meta.text} ${meta.border} uppercase tracking-wide`}>
            <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
            {meta.label}
        </span>
    );
}

function PaymentMethodLabel({ method }: { method: string }) {
    const labels: Record<string, string> = {
        pix: 'PIX',
        credito: 'Cartão de Crédito',
        debito: 'Cartão de Débito',
        dinheiro: 'Dinheiro',
    };
    return <span>{labels[method] || method}</span>;
}

export default function OnlineOrders() {
    const toast = useToast();
    const [orders, setOrders] = useState<OnlineOrder[]>([]);
    const [selectedOrder, setSelectedOrder] = useState<OnlineOrder | null>(null);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<string>('all');
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [pendingCount, setPendingCount] = useState(0);

    const fetchPendingCount = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get('/api/online-orders/pending-count', {
                headers: { Authorization: `Bearer ${token}` }
            });
            setPendingCount(res.data.count || 0);
        } catch (error) {
            console.error('Erro getPendingCount:', error);
        }
    };

    const fetchOrders = async (pageNumber = 1) => {
        if (pageNumber === 1) setLoading(true);
        else setLoadingMore(true);

        try {
            const params = new URLSearchParams();
            if (filter !== 'all') params.append('status', filter);
            params.append('page', pageNumber.toString());
            params.append('limit', '50');

            const token = localStorage.getItem('token');
            const res = await axios.get(`/api/online-orders?${params.toString()}`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            const newOrders = Array.isArray(res.data.data) ? res.data.data : [];
            const meta = res.data.meta || { page: 1, totalPages: 1 };

            if (pageNumber === 1) {
                setOrders(newOrders);
            } else {
                setOrders(prev => {
                    const existingIds = new Set(prev.map(o => o.id));
                    const uniqueNew = newOrders.filter((o: any) => !existingIds.has(o.id));
                    return [...prev, ...uniqueNew];
                });
            }

            setHasMore(meta.page < meta.totalPages);
            fetchPendingCount();
        } catch (error: any) {
            console.error('Erro ao carregar pedidos:', error);
            if (pageNumber === 1) setOrders([]);
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    };

    const fetchOrderDetails = async (orderId: number) => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`/api/online-orders/${orderId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            let order = res.data;
            if (typeof order.items === 'string') {
                try { order.items = JSON.parse(order.items); } catch { order.items = []; }
            }
            setSelectedOrder(order);
        } catch (error) {
            toast.error('Erro ao carregar detalhes do pedido');
        }
    };

    const updateOrderStatus = async (orderId: number, newStatus: string) => {
        setUpdatingStatus(true);
        try {
            const token = localStorage.getItem('token');
            await axios.put(`/api/online-orders/${orderId}/status`,
                { status: newStatus },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            toast.success('Status atualizado com sucesso!');
            if (selectedOrder?.id === orderId) {
                setSelectedOrder({ ...selectedOrder, status: newStatus as any });
            }
            fetchOrders(1);
            window.dispatchEvent(new Event('onlineOrdersUpdated'));
        } catch (error) {
            toast.error('Erro ao atualizar status');
        } finally {
            setUpdatingStatus(false);
        }
    };

    const confirmPayment = async (orderId: number) => {
        setUpdatingStatus(true);
        try {
            const token = localStorage.getItem('token');
            await axios.put(`/api/online-orders/${orderId}/payment-status`,
                { payment_status: 'paid' },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            toast.success('Pagamento registrado com sucesso.');
            fetchOrders(1);
            setSelectedOrder(null);
            window.dispatchEvent(new Event('onlineOrdersUpdated'));
        } catch (error) {
            toast.error('Erro ao confirmar pagamento');
        } finally {
            setUpdatingStatus(false);
        }
    };

    const handleWhatsAppContact = () => {
        if (!selectedOrder) return;

        const phone = selectedOrder.customer_phone.replace(/\D/g, '');
        const itemsList = selectedOrder.items
            ?.filter(i => i.recipe_name)
            .map(i => `${i.quantity}x ${i.recipe_name}`)
            .join('\n') || '';

        const deliveryInfo = selectedOrder.delivery_type === 'delivery'
            ? `🛵 Entrega em: ${selectedOrder.delivery_address}`
            : '🏪 Retirada no balcão';

        const message = `Olá ${selectedOrder.customer_name}! Tudo bem?\n\nRecebi seu pedido *#${selectedOrder.order_number}* no AppDella e gostaria de confirmar algumas informações:\n\n*Itens:*\n${itemsList}\n\n*Total:* R$ ${Number(selectedOrder.total).toFixed(2)}\n*Pagamento:* ${selectedOrder.payment_method.toUpperCase()}\n\n${deliveryInfo}\n\nPodemos prosseguir com o preparo?`;

        const encodedMessage = encodeURIComponent(message);
        window.open(`https://wa.me/55${phone}?text=${encodedMessage}`, '_blank');
    };

    useEffect(() => {
        setPage(1);
        fetchOrders(1);
    }, [filter]);

    useRealtime({
        order_created: () => {
            fetchOrders(1);
        },
        order_updated: ({ id, status }: { id: number; status: string }) => {
            setOrders(prev => prev.map(o => o.id === id ? { ...o, status: status as any } : o));
            if (selectedOrder?.id === id) {
                setSelectedOrder(prev => prev ? { ...prev, status: status as any } : prev);
            }
        }
    });

    useEffect(() => {
        if (!selectedOrder) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setSelectedOrder(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [selectedOrder]);

    useEffect(() => {
        if (selectedOrder) {
            document.body.style.overflow = 'hidden';
            document.body.style.position = 'fixed';
            document.body.style.width = '100%';
        } else {
            document.body.style.overflow = 'auto';
            document.body.style.position = '';
            document.body.style.width = '';
        }
        return () => {
            document.body.style.overflow = 'auto';
            document.body.style.position = '';
            document.body.style.width = '';
        };
    }, [selectedOrder]);

    const FILTERS = [
        { value: 'all', label: 'Todos' },
        { value: 'pending', label: 'Pendentes' },
        { value: 'approved', label: 'Aprovados' },
        { value: 'preparing', label: 'Em Preparo' },
        { value: 'ready', label: 'Prontos' },
        { value: 'completed', label: 'Concluídos' },
        { value: 'cancelled', label: 'Cancelados' },
    ];

    const formatDateLocal = (dateStr: string) => {
        return formatDate(dateStr, 'd de MMM às HH:mm');
    };

    const formatDateLong = (dateStr: string) => {
        return formatDate(dateStr, 'd de MMMM de yyyy às HH:mm');
    };

    return (
        <div className="space-y-6">
            <PageHeader
                title="Pedidos Online"
                subtitle="Gerencie os pedidos do seu cardápio virtual"
                extraActions={
                    pendingCount > 0 ? (
                        <div className="flex items-center gap-2 bg-amber-50 px-3.5 py-2 rounded-xl border border-amber-200 shadow-xs">
                            <AnimatedLucideIcon icon={AlertCircle} animation="wiggle" size={16} className="text-amber-600" />
                            <span className="font-semibold text-amber-900 text-xs sm:text-sm whitespace-nowrap">
                                {pendingCount} aguardando
                            </span>
                        </div>
                    ) : undefined
                }
            />

            {/* Filtros em pílulas aconchegantes */}
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                {FILTERS.map(({ value, label }) => (
                    <button
                        key={value}
                        onClick={() => setFilter(value)}
                        className={`px-3.5 py-2 rounded-xl font-semibold text-xs transition-all whitespace-nowrap flex-shrink-0 shadow-xs ${filter === value
                            ? 'bg-[var(--ad-text)] text-[var(--ad-surface)]'
                            : 'bg-[var(--ad-surface)] text-[var(--ad-text-secondary)] border border-[var(--ad-border)] hover:bg-[var(--ad-surface-alt)] hover:text-[var(--ad-text)]'
                            }`}
                    >
                        {label}
                        {value === 'pending' && pendingCount > 0 && (
                            <span className="ml-1.5 bg-amber-500 text-white text-[10px] rounded-full px-1.5 py-0.5 font-bold">{pendingCount}</span>
                        )}
                    </button>
                ))}
            </div>

            {/* Tabela / Lista de Pedidos */}
            {loading ? (
                <LoadingSpinner message="Carregando pedidos..." />
            ) : orders.length === 0 ? (
                <div className="text-center py-16 px-6 bg-[var(--ad-surface)] rounded-2xl border border-[var(--ad-border)] shadow-xs max-w-lg mx-auto">
                    <div className="w-16 h-16 mx-auto mb-4 bg-[var(--ad-primary-light)] border border-[var(--ad-primary-muted)] rounded-2xl flex items-center justify-center text-[var(--ad-primary)] shadow-xs">
                        <AnimatedLucideIcon icon={ShoppingBag} animation="bounce" size={32} />
                    </div>
                    <h3 className="text-base font-semibold text-[var(--ad-text)] mb-1.5">
                        {filter === 'all' ? 'Nenhum pedido recebido ainda' : 'Nenhum pedido neste filtro'}
                    </h3>
                    <p className="text-xs text-[var(--ad-text-secondary)] max-w-xs mx-auto leading-relaxed">
                        {filter === 'all' ? 'Quando seus clientes fizerem pedidos pelo cardápio público, eles aparecerão aqui instantaneamente.' : 'Tente selecionar outro filtro ou verificar os pedidos anteriores.'}
                    </p>
                </div>
            ) : (
                <div className="bg-[var(--ad-surface)] rounded-2xl border border-[var(--ad-border)] overflow-hidden shadow-xs">
                    {/* Desktop Table Header */}
                    <div className="hidden md:grid grid-cols-[1fr_auto_auto_auto_auto] gap-4 px-6 py-3 bg-[var(--ad-surface-alt)] border-b border-[var(--ad-border-subtle)] text-[10px] font-semibold text-[var(--ad-text-muted)] uppercase tracking-wider">
                        <span>Cliente / Pedido</span>
                        <span className="text-center">Tipo</span>
                        <span className="text-right">Total</span>
                        <span className="text-center">Status</span>
                        <span></span>
                    </div>

                    <div className="divide-y divide-[var(--ad-border-subtle)]">
                        {orders.map((order) => (
                            <motion.div
                                key={order.id}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className={`px-4 md:px-6 py-4 hover:bg-[var(--ad-surface-alt)] transition-colors cursor-pointer ${order.status === 'pending' ? 'border-l-4 border-l-amber-400' : 'border-l-4 border-l-transparent'}`}
                                onClick={() => fetchOrderDetails(order.id)}
                            >
                                {/* Mobile layout */}
                                <div className="md:hidden space-y-2">
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <span className="font-bold text-[var(--ad-text)] text-sm">#{order.order_number}</span>
                                            <p className="text-[var(--ad-text)] font-medium text-sm">{order.customer_name}</p>
                                        </div>
                                        <StatusBadge status={order.status} />
                                    </div>
                                    <div className="flex items-center justify-between border-t border-[var(--ad-border-subtle)] pt-2">
                                        <span className="text-[10px] text-[var(--ad-text-muted)] tabular-nums">{formatDateLocal(order.created_at)}</span>
                                        <span className="font-semibold text-[var(--ad-text)] tabular-nums text-sm">{formatCurrency(Number(order.total))}</span>
                                    </div>
                                </div>

                                {/* Desktop layout */}
                                <div className="hidden md:grid grid-cols-[1fr_auto_auto_auto_auto] gap-4 items-center">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] text-[var(--ad-text-muted)] tabular-nums">#{order.order_number}</span>
                                            <span className="text-[10px] text-[var(--ad-text-muted)]">·</span>
                                            <span className="text-[10px] text-[var(--ad-text-muted)] tabular-nums">{formatDateLocal(order.created_at)}</span>
                                        </div>
                                        <p className="font-medium text-[var(--ad-text)] mt-0.5 text-sm">{order.customer_name}</p>
                                        <p className="text-[10px] text-[var(--ad-text-secondary)] mt-0.5 tabular-nums">{order.customer_phone}</p>
                                    </div>
                                    <div className="flex items-center justify-center">
                                        {order.delivery_type === 'delivery'
                                            ? <span className="flex items-center gap-1 text-[10px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full uppercase tracking-wider font-bold border border-blue-100"><AnimatedLucideIcon icon={Bike} animation="wiggle" size={12} /> Delivery</span>
                                            : <span className="flex items-center gap-1 text-[10px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full uppercase tracking-wider font-bold border border-purple-100"><AnimatedLucideIcon icon={Store} animation="bounce" size={12} /> Retirada</span>
                                        }
                                    </div>
                                    <div className="text-right">
                                        <p className="font-semibold text-[var(--ad-text)] text-sm tabular-nums">{formatCurrency(Number(order.total))}</p>
                                        {(() => {
                                            const itemsCount = Number(order.items_count ?? order.items?.length ?? 0);
                                            return <p className="text-[10px] text-[var(--ad-text-secondary)]">{itemsCount} {itemsCount === 1 ? 'item' : 'itens'}</p>;
                                        })()}
                                    </div>
                                    <div className="flex justify-center">
                                        <StatusBadge status={order.status} />
                                    </div>
                                    <button
                                        className="text-[var(--ad-primary)] hover:text-[var(--ad-primary-hover)] font-semibold text-xs flex items-center gap-1 transition-colors"
                                    >
                                        Ver <ArrowRight size={12} strokeWidth={2.5} />
                                    </button>
                                </div>
                            </motion.div>
                        ))}
                    </div>

                    {/* Pagination Controls */}
                    {hasMore && (
                        <div className="p-4 border-t border-[var(--ad-border-subtle)] flex justify-center bg-[var(--ad-surface-alt)]">
                            <button
                                onClick={() => {
                                    const nextPage = page + 1;
                                    setPage(nextPage);
                                    fetchOrders(nextPage);
                                }}
                                disabled={loadingMore}
                                className="px-4 py-2 rounded-md border border-[var(--ad-border)] text-[var(--ad-text-secondary)] font-medium text-xs bg-[var(--ad-surface)] hover:bg-[var(--ad-surface-alt)] transition-colors disabled:opacity-50"
                            >
                                {loadingMore ? 'Carregando...' : 'Carregar mais pedidos'}
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* Modal de Detalhes */}
            <AnimatePresence mode="wait">
                {selectedOrder && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/40 flex items-center justify-center z-[100] p-4"
                        style={{ touchAction: 'none' }}
                        onClick={() => setSelectedOrder(null)}
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            className="bg-[var(--ad-surface)] w-full max-w-2xl rounded-xl shadow-xl max-h-[90vh] flex flex-col overflow-hidden"
                            onClick={e => e.stopPropagation()}
                            style={{ pointerEvents: 'auto' }}
                        >
                            {/* Modal Header */}
                            <div className="flex-shrink-0 p-5 border-b border-[var(--ad-border)] flex items-center justify-between">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h2 className="text-base font-semibold text-[var(--ad-text)]">Pedido #{selectedOrder.order_number}</h2>
                                        <StatusBadge status={selectedOrder.status} />
                                    </div>
                                    <p className="text-[11px] text-[var(--ad-text-muted)] mt-1 tabular-nums">{formatDateLong(selectedOrder.created_at)}</p>
                                </div>
                                <button
                                    onClick={() => setSelectedOrder(null)}
                                    className="p-1.5 hover:bg-[var(--ad-surface-alt)] rounded-md text-[var(--ad-text-muted)] transition-colors"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5 custom-scrollbar">
                                {/* Cliente */}
                                <div className="p-4 bg-[var(--ad-surface-alt)] rounded-lg border border-[var(--ad-border-subtle)]">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center text-[var(--ad-primary)] font-semibold text-sm flex-shrink-0">
                                                {selectedOrder.customer_name.charAt(0).toUpperCase()}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="font-semibold text-[var(--ad-text)] text-sm truncate">{selectedOrder.customer_name}</p>
                                                {selectedOrder.customer_email && (
                                                    <p className="flex items-center gap-1.5 text-[11px] text-[var(--ad-text-secondary)] truncate mt-0.5">
                                                        <Mail size={12} className="text-[var(--ad-text-muted)]" />{selectedOrder.customer_email}
                                                    </p>
                                                )}
                                                <p className="text-[11px] text-[var(--ad-text-secondary)] mt-0.5 font-mono">{selectedOrder.customer_phone}</p>
                                            </div>
                                        </div>

                                        {selectedOrder.delivery_type === 'delivery' ? (
                                            <span className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full font-bold border border-blue-100 flex-shrink-0">
                                                <Bike size={11} strokeWidth={2.5} /> Delivery
                                            </span>
                                        ) : (
                                            <span className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full font-bold border border-purple-100 flex-shrink-0">
                                                <Store size={11} strokeWidth={2.5} /> Retirada
                                            </span>
                                        )}
                                    </div>

                                    {/* Ações Rápidas de Contato */}
                                    <div className="mt-4 grid grid-cols-2 gap-3">
                                        <a
                                            href={`tel:${selectedOrder.customer_phone}`}
                                            className="flex items-center justify-center gap-2 py-2 bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-xl text-xs font-semibold text-[var(--ad-text-secondary)] hover:bg-[var(--ad-surface-alt)] hover:text-[var(--ad-text)] transition-all shadow-xs"
                                        >
                                            <AnimatedLucideIcon icon={Phone} animation="tilt" size={14} className="text-[var(--ad-primary)]" /> Ligar
                                        </a>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleWhatsAppContact();
                                            }}
                                            className="flex items-center justify-center gap-2 py-2 bg-[#25D366] text-white rounded-xl text-xs font-semibold hover:bg-[#1DA851] transition-all shadow-xs"
                                        >
                                            <AnimatedLucideIcon icon={MessageCircle} animation="bounce" size={14} /> WhatsApp
                                        </button>
                                    </div>
                                </div>

                                {/* Agendamento */}
                                <div className="flex items-center gap-3 p-4 bg-rose-50 rounded-2xl border border-rose-100">
                                    <div className="w-10 h-10 rounded-xl bg-[var(--ad-surface)] flex flex-col items-center justify-center text-rose-500 border border-rose-100 flex-shrink-0 shadow-xs">
                                        <AnimatedLucideIcon icon={Calendar} animation="wiggle" size={16} />
                                    </div>
                                    <div>
                                        <p className="text-[10px] uppercase font-bold text-rose-600 tracking-wider">Previsão de {selectedOrder.delivery_type === 'delivery' ? 'Entrega' : 'Retirada'}</p>
                                        <p className="text-sm font-semibold text-rose-900 tabular-nums">
                                            {formatDateLong(selectedOrder.delivery_date)}
                                        </p>
                                    </div>
                                </div>

                                {/* Endereço */}
                                {selectedOrder.delivery_type === 'delivery' && selectedOrder.delivery_address && (
                                    <div className="flex items-start gap-3 p-4 bg-blue-50 rounded-lg border border-blue-100">
                                        <MapPin size={16} className="text-blue-600 mt-0.5 flex-shrink-0" />
                                        <p className="text-sm text-blue-900 font-medium leading-snug">{selectedOrder.delivery_address}</p>
                                    </div>
                                )}

                                {/* Observações */}
                                {selectedOrder.notes && (
                                    <div className="flex items-start gap-3 p-4 bg-amber-50 rounded-2xl border border-amber-200">
                                        <FileText size={16} className="text-amber-700 mt-0.5 flex-shrink-0" />
                                        <div>
                                            <p className="text-[10px] font-bold text-amber-800 uppercase tracking-wide mb-1">Obs. do cliente</p>
                                            <p className="text-sm text-amber-900">{selectedOrder.notes}</p>
                                        </div>
                                    </div>
                                )}

                                {/* Itens do Pedido */}
                                <div>
                                    <p className="text-[10px] font-bold text-[var(--ad-text-muted)] uppercase tracking-wider mb-2">Itens do Pedido</p>
                                    <div className="bg-[var(--ad-surface-alt)] rounded-lg border border-[var(--ad-border-subtle)] overflow-hidden">
                                        {selectedOrder.items && selectedOrder.items.filter(i => i && i.recipe_name).length > 0 ? (
                                            <>
                                                <div className="divide-y divide-[var(--ad-border-subtle)]">
                                                    {selectedOrder.items.filter(i => i && i.recipe_name).map((item, idx) => (
                                                        <div key={idx} className="flex items-center justify-between px-4 py-3 gap-3">
                                                            <div className="flex items-center gap-3 min-w-0">
                                                                <span className="bg-rose-100 text-rose-700 font-bold text-[11px] px-2 py-0.5 rounded flex-shrink-0 tabular-nums">
                                                                    {item.quantity}×
                                                                </span>
                                                                <div className="min-w-0">
                                                                    <p className="text-sm font-medium text-[var(--ad-text)] truncate">{item.recipe_name}</p>
                                                                    {item.notes && <p className="text-[11px] text-[var(--ad-text-secondary)] mt-0.5">{item.notes}</p>}
                                                                </div>
                                                            </div>
                                                            <span className="text-sm font-semibold text-[var(--ad-text)] flex-shrink-0 tabular-nums">
                                                                {formatCurrency(Number(item.total_price))}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                                {/* Totais */}
                                                <div className="border-t border-[var(--ad-border)] px-4 py-3 space-y-2 bg-[var(--ad-surface)]">
                                                    <div className="flex justify-between text-xs text-[var(--ad-text-secondary)]">
                                                        <span>Subtotal</span>
                                                        <span className="tabular-nums">{formatCurrency(Number(selectedOrder.subtotal || selectedOrder.total))}</span>
                                                    </div>
                                                    {Number(selectedOrder.coupon_discount) > 0 && (
                                                        <div className="flex justify-between text-xs text-green-600">
                                                            <span>Desconto cupom</span>
                                                            <span className="tabular-nums">- {formatCurrency(Number(selectedOrder.coupon_discount))}</span>
                                                        </div>
                                                    )}
                                                    {Number(selectedOrder.delivery_fee) > 0 && (
                                                        <div className="flex justify-between text-xs text-[var(--ad-text-secondary)]">
                                                            <span>Taxa de entrega</span>
                                                            <span className="tabular-nums">{formatCurrency(Number(selectedOrder.delivery_fee))}</span>
                                                        </div>
                                                    )}
                                                    <div className="flex justify-between font-semibold text-[var(--ad-text)] pt-2 border-t border-[var(--ad-border-subtle)] text-sm">
                                                        <span>Total</span>
                                                        <span className="tabular-nums">{formatCurrency(Number(selectedOrder.total))}</span>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 pt-1">
                                                        <CreditCard size={14} className="text-[var(--ad-text-muted)]" />
                                                        <span className="text-[11px] text-[var(--ad-text-secondary)]"><PaymentMethodLabel method={selectedOrder.payment_method} /></span>
                                                    </div>
                                                </div>
                                            </>
                                        ) : (
                                            <div className="p-4 text-center text-[var(--ad-text-muted)] text-sm">Nenhum item carregado</div>
                                        )}
                                    </div>
                                </div>

                                {/* Alterar Status */}
                                <div>
                                    <p className="text-[10px] font-bold text-[var(--ad-text-muted)] uppercase tracking-wider mb-2">Alterar Status</p>
                                    <div className="flex flex-wrap gap-2">
                                        {(['pending', 'approved', 'preparing', 'ready', 'completed', 'cancelled'] as const).map(status => {
                                            const meta = STATUS_META[status];
                                            const isActive = selectedOrder.status === status;
                                            return (
                                                <button
                                                    key={status}
                                                    onClick={() => updateOrderStatus(selectedOrder.id, status)}
                                                    disabled={updatingStatus || isActive}
                                                    className={`px-3 py-1.5 rounded-md text-[11px] font-semibold border transition-colors disabled:opacity-50 uppercase tracking-wide ${isActive
                                                        ? `${meta.bg} ${meta.text} ${meta.border}`
                                                        : 'bg-[var(--ad-surface)] text-[var(--ad-text-secondary)] border-[var(--ad-border)] hover:bg-[var(--ad-surface-alt)]'
                                                        }`}
                                                >
                                                    {meta.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            {/* Ações principais */}
                            <div className="flex-shrink-0 p-5 border-t border-[var(--ad-border)] bg-[var(--ad-surface-alt)]">
                                {selectedOrder.status === 'pending' && (
                                    <div className="grid grid-cols-2 gap-3">
                                        <button
                                            onClick={() => updateOrderStatus(selectedOrder.id, 'cancelled')}
                                            disabled={updatingStatus}
                                            className="flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-xs border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition-colors disabled:opacity-50"
                                        >
                                            <AnimatedLucideIcon icon={Ban} animation="wiggle" size={14} /> Recusar
                                        </button>
                                        <button
                                            onClick={() => updateOrderStatus(selectedOrder.id, 'approved')}
                                            disabled={updatingStatus}
                                            className="flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-xs bg-emerald-600 text-white hover:bg-emerald-700 transition-colors disabled:opacity-50 shadow-xs"
                                        >
                                            <AnimatedLucideIcon icon={Check} animation="bounce" size={14} /> {updatingStatus ? 'Processando...' : 'Aceitar Pedido'}
                                        </button>
                                    </div>
                                )}
                                {selectedOrder.payment_status === 'paid' ? <p className="text-emerald-700 text-sm font-semibold flex items-center justify-center gap-1.5"><AnimatedLucideIcon icon={CheckCircle2} animation="bounce" size={16} /> Pago</p> : selectedOrder.payment_status !== 'refunded' && selectedOrder.status !== 'cancelled' && (
                                    <button onClick={() => confirmPayment(selectedOrder.id)} disabled={updatingStatus} className="w-full py-2.5 rounded-xl border border-[var(--ad-border)] text-xs font-semibold hover:bg-[var(--ad-surface)] transition-all">Marcar como Pago</button>
                                )}
                                {selectedOrder.status === 'ready' && (
                                    <button
                                        onClick={() => updateOrderStatus(selectedOrder.id, 'completed')}
                                        disabled={updatingStatus}
                                        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-xs bg-[var(--ad-primary)] text-white hover:bg-[var(--ad-primary-hover)] transition-all disabled:opacity-50 shadow-xs"
                                    >
                                        <AnimatedLucideIcon icon={DollarSign} animation="bounce" size={14} /> {updatingStatus ? 'Confirmando...' : 'Concluir Pedido'}
                                    </button>
                                )}
                                {selectedOrder.status === 'approved' && (
                                    <button
                                        onClick={() => updateOrderStatus(selectedOrder.id, 'preparing')}
                                        disabled={updatingStatus}
                                        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-xs bg-purple-600 text-white hover:bg-purple-700 transition-all disabled:opacity-50 shadow-xs"
                                    >
                                        <CupcakeIcon size={14} /> Iniciar Preparo
                                    </button>
                                )}
                                {selectedOrder.status === 'preparing' && (
                                    <button
                                        onClick={() => updateOrderStatus(selectedOrder.id, 'ready')}
                                        disabled={updatingStatus}
                                        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-xs bg-emerald-600 text-white hover:bg-emerald-700 transition-all disabled:opacity-50 shadow-xs"
                                    >
                                        <AnimatedLucideIcon icon={CheckCircle2} animation="bounce" size={14} /> Marcar como Pronto
                                    </button>
                                )}
                                {selectedOrder.status === 'completed' && (
                                    <div className="text-center py-2">
                                        <p className="text-emerald-700 font-semibold flex items-center justify-center gap-1.5 text-xs">
                                            <AnimatedLucideIcon icon={CheckCircle2} animation="bounce" size={16} />
                                            {selectedOrder.payment_status === 'paid'
                                                ? 'Pedido pago e concluído'
                                                : 'Pedido concluído • pagamento pendente'}
                                        </p>
                                    </div>
                                )}
                                {selectedOrder.status === 'cancelled' && (
                                    <div className="text-center py-2">
                                        <p className="text-red-700 font-semibold flex items-center justify-center gap-1.5 text-xs">
                                            <AnimatedLucideIcon icon={XCircle} animation="wiggle" size={16} /> Pedido cancelado
                                        </p>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
