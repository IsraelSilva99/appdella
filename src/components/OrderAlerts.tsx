import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { ShoppingBag, X, ChevronRight, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useRealtime } from '../hooks/useRealtime';

interface PendingOrder {
    id: number;
    order_number: string;
    customer_name: string;
    total: number;
    created_at: string;
    payment_method: string;
}

export default function OrderAlerts() {
    const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
    const [showPanel, setShowPanel] = useState(false);
    const [dismissed, setDismissed] = useState<number[]>([]);
    const [isNew, setIsNew] = useState(false);
    const prevCountRef = useRef(0);
    const audioRef = useRef<AudioContext | null>(null);

    const playBeep = () => {
        try {
            const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
            const oscillator = ctx.createOscillator();
            const gainNode = ctx.createGain();
            oscillator.connect(gainNode);
            gainNode.connect(ctx.destination);
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(880, ctx.currentTime);
            oscillator.frequency.setValueAtTime(660, ctx.currentTime + 0.15);
            gainNode.gain.setValueAtTime(0.4, ctx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
            oscillator.start(ctx.currentTime);
            oscillator.stop(ctx.currentTime + 0.4);
        } catch (e) {
            // Silently fail if audio not supported
        }
    };

    const fetchPendingOrders = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get('/api/online-orders', {
                headers: { Authorization: `Bearer ${token}` }
            });

            const pending = (res.data as PendingOrder[]).filter((o: any) => o.status === 'pending');
            const visiblePending = pending.filter(o => !dismissed.includes(o.id));

            // Detectar novo pedido
            if (visiblePending.length > prevCountRef.current) {
                setIsNew(true);
                playBeep();
                setTimeout(() => setIsNew(false), 3000);
            }

            prevCountRef.current = visiblePending.length;
            setPendingOrders(pending);
        } catch (e) {
            // Silently fail
        }
    };

    // Carga inicial de pedidos pendentes — SSE cuida dos novos em tempo real
    useEffect(() => {
        fetchPendingOrders();
    }, []);

    // SSE: novo pedido chega em tempo real — toca beep e adiciona à lista
    useRealtime({
        order_created: (newOrder: PendingOrder) => {
            setPendingOrders(prev => {
                const exists = prev.some(o => o.order_number === newOrder.order_number);
                if (exists) return prev;
                const updated = [newOrder, ...prev];
                // Detectar novo pedido
                const visible = updated.filter(o => !dismissed.includes(o.id));
                if (visible.length > prevCountRef.current) {
                    setIsNew(true);
                    playBeep();
                    setTimeout(() => setIsNew(false), 3000);
                }
                prevCountRef.current = visible.length;
                return updated;
            });
        },
        order_updated: ({ id, status }: { id: number; status: string }) => {
            setPendingOrders(prev =>
                status !== 'pending'
                    ? prev.filter(o => o.id !== id)
                    : prev
            );
        }
    });

    const visibleOrders = pendingOrders.filter(o => !dismissed.includes(o.id));
    const count = visibleOrders.length;

    if (count === 0) return null;

    const formatTime = (dateStr: string) => {
        // Ajuste para evitar fuso horário de servidor 3h no futuro dando diff negativo
        const date = new Date(dateStr.endsWith('Z') ? dateStr : dateStr + 'Z');
        let diffMs = Date.now() - date.getTime();

        while (diffMs < -60000) {
            diffMs += 3600000; // Ajusta blocos de 1h se a data do servidor estiver no futuro por fuso
        }
        if (diffMs < 0) diffMs = 0;

        const diffMins = Math.floor(diffMs / 60000);
        if (diffMins < 1) return 'Agora mesmo';
        if (diffMins < 60) return `Há ${diffMins} min`;

        // Exibição mais amigável de hora caso seja maior que 1h
        const h = date.getHours().toString().padStart(2, '0');
        const m = date.getMinutes().toString().padStart(2, '0');
        return `às ${h}:${m}`;
    };

    return (
        <>
            {/* Floating Button */}
            <motion.button
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                onClick={() => setShowPanel(true)}
                className="fixed bottom-40 md:bottom-24 right-6 z-50 text-white p-4 rounded-full shadow-lg hover:brightness-110 transition-all group"
                style={{ background: 'linear-gradient(135deg, #f43f5e, #e11d48)' }}
            >
                {/* Pulsing ring when new order */}
                {isNew && (
                    <motion.span
                        animate={{ scale: [1, 1.8, 1], opacity: [0.8, 0, 0.8] }}
                        transition={{ repeat: Infinity, duration: 1.5 }}
                        className="absolute inset-0 rounded-full"
                        style={{ background: 'rgba(244, 63, 94, 0.4)' }}
                    />
                )}
                <div className="relative">
                    <ShoppingBag size={24} />
                    <span className="absolute -top-2 -right-2 bg-white text-rose-600 text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center shadow">
                        {count > 9 ? '9+' : count}
                    </span>
                </div>
                <span className="absolute bottom-full mb-2 right-0 bg-gray-900 text-white text-xs px-3 py-2 rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    {count === 1 ? 'Novo pedido!' : `${count} pedidos novos`}
                </span>
            </motion.button>

            {/* Side Panel */}
            <AnimatePresence>
                {showPanel && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setShowPanel(false)}
                            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
                        />
                        <motion.div
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                            className="fixed right-0 top-0 h-full w-full max-w-sm bg-white shadow-2xl z-50 flex flex-col"
                        >
                            {/* Header */}
                            <div className="p-5 flex items-center justify-between border-b border-gray-100" style={{ background: 'linear-gradient(135deg, #f43f5e, #e11d48)' }}>
                                <div>
                                    <h3 className="text-white font-bold text-lg flex items-center gap-2">
                                        <ShoppingBag size={20} /> Pedidos Aguardando
                                    </h3>
                                    <p className="text-rose-200 text-sm mt-0.5">
                                        {count} {count === 1 ? 'pedido precisa' : 'pedidos precisam'} de atenção
                                    </p>
                                </div>
                                <button
                                    onClick={() => setShowPanel(false)}
                                    className="p-2 rounded-lg bg-white/20 hover:bg-white/30 transition-colors text-white"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            {/* Orders List */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                                {visibleOrders.map((order, idx) => (
                                    <motion.div
                                        key={order.id}
                                        initial={{ opacity: 0, y: 16 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: idx * 0.06 }}
                                        className="bg-white border-2 border-rose-100 rounded-2xl p-4 hover:border-rose-300 transition-all"
                                    >
                                        <div className="flex items-start justify-between mb-3">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs font-black text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full">
                                                        #{order.order_number}
                                                    </span>
                                                    <span className="text-xs text-amber-600 bg-amber-50 font-semibold px-2 py-0.5 rounded-full">
                                                        Aguardando
                                                    </span>
                                                </div>
                                                <p className="font-bold text-gray-900 mt-1.5">{order.customer_name}</p>
                                                <div className="flex items-center gap-1 text-gray-400 text-xs mt-0.5">
                                                    <Clock size={11} />
                                                    <span>{formatTime(order.created_at)}</span>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-black text-lg text-gray-900">
                                                    R$ {Number(order.total).toFixed(2)}
                                                </p>
                                                <p className="text-xs text-gray-400 capitalize mt-0.5">{order.payment_method}</p>
                                            </div>
                                        </div>

                                        <div className="flex gap-2">
                                            <Link
                                                to="/online-orders"
                                                onClick={() => setShowPanel(false)}
                                                className="flex-1 py-2 rounded-xl text-center text-sm font-bold text-white flex items-center justify-center gap-1"
                                                style={{ background: 'linear-gradient(135deg, #f43f5e, #e11d48)' }}
                                            >
                                                Ver pedido <ChevronRight size={14} />
                                            </Link>
                                            <button
                                                onClick={() => setDismissed(prev => [...prev, order.id])}
                                                className="px-3 py-2 rounded-xl text-sm text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                                            >
                                                <X size={16} />
                                            </button>
                                        </div>
                                    </motion.div>
                                ))}
                            </div>

                            {/* Footer */}
                            <div className="p-4 border-t border-gray-100 bg-gray-50">
                                <Link
                                    to="/online-orders"
                                    onClick={() => setShowPanel(false)}
                                    className="w-full block text-center py-3 rounded-xl font-bold text-white text-sm shadow-lg"
                                    style={{ background: 'linear-gradient(135deg, #f43f5e, #e11d48)' }}
                                >
                                    Gerenciar Todos os Pedidos
                                </Link>
                                <button
                                    onClick={() => {
                                        setDismissed(visibleOrders.map(o => o.id));
                                        setShowPanel(false);
                                    }}
                                    className="w-full mt-2 text-gray-500 text-xs hover:text-gray-700 transition-colors"
                                >
                                    Dispensar todos
                                </button>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </>
    );
}
