import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { Bell, X, Package, ShoppingBag, Info } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { useRealtime } from '../hooks/useRealtime';
import AnimatedLucideIcon from './ui/AnimatedIcon';

interface Notification {
    id: number;
    type: 'stock' | 'order' | 'system';
    title: string;
    message: string;
    link: string | null;
    is_read: boolean;
    created_at: string;
}

export default function NotificationCenter({ small = false }: { small?: boolean }) {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [mounted, setMounted] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen]);

    const fetchNotifications = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get('/api/notifications', {
                headers: { Authorization: `Bearer ${token}` }
            });
            setNotifications(res.data);
        } catch (error) {
            console.error('Erro ao buscar notificações:', error);
        }
    };

    // Carga inicial apenas — SSE cuida das atualizações em tempo real
    useEffect(() => {
        fetchNotifications();
    }, []);

    // SSE: novas notificações chegam em tempo real — zero polling
    useRealtime({
        notification: (newNotif: Notification) => {
            setNotifications(prev => [newNotif, ...prev]);
        }
    });

    const unreadCount = notifications.filter(n => !n.is_read).length;

    const markAsRead = async (id: number) => {
        try {
            const token = localStorage.getItem('token');
            await axios.put(`/api/notifications/${id}/read`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
        } catch (error) {
            console.error('Erro ao marcar como lida:', error);
        }
    };

    const handleNotificationClick = async (n: Notification) => {
        if (!n.is_read) {
            await markAsRead(n.id);
        }
        if (n.link) {
            navigate(n.link);
            setIsOpen(false);
        }
    };

    const markAllAsRead = async () => {
        setLoading(true);
        try {
            const token = localStorage.getItem('token');
            await axios.put('/api/notifications/read-all', {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
        } catch (error) {
            console.error('Erro ao marcar todas como lidas:', error);
        } finally {
            setLoading(false);
        }
    };

    const getIcon = (type: string) => {
        switch (type) {
            case 'stock': return <Package size={18} />;
            case 'order': return <ShoppingBag size={18} />;
            default: return <Info size={18} />;
        }
    };

    const getTypeColor = (type: string) => {
        switch (type) {
            case 'stock': return 'bg-amber-100 text-amber-600';
            case 'order': return 'bg-rose-100 text-rose-600';
            default: return 'bg-blue-100 text-blue-600';
        }
    };

    const formatTime = (dateStr: string) => {
        const date = new Date(dateStr);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);

        if (diffMins < 1) return 'Agora mesmo';
        if (diffMins < 60) return `Há ${diffMins} min`;
        if (diffMins < 1440) return `Há ${Math.floor(diffMins / 60)} horas`;
        return date.toLocaleDateString('pt-BR');
    };

    return (
        <div className="relative">
            {/* Botão do Sininho */}
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={clsx(
                    "transition-all duration-300 relative group active:scale-95",
                    small ? "p-2 rounded-xl" : "p-2.5 rounded-2xl",
                    isOpen
                        ? "bg-rose-50 text-[var(--ad-primary)] shadow-inner"
                        : "text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)] hover:bg-[var(--ad-surface-alt)] bg-[var(--ad-surface)] border border-[var(--ad-border)] shadow-sm"
                )}
                title="Notificações"
            >
                <AnimatedLucideIcon
                    icon={Bell}
                    animation="swing"
                    size={small ? 17 : 20}
                    className={clsx(unreadCount > 0 ? "text-[var(--ad-primary)]" : "")}
                />
                {unreadCount > 0 && (
                    <span className={clsx(
                        "absolute bg-[var(--ad-primary)] text-white font-bold rounded-full flex items-center justify-center border-2 border-white shadow-sm",
                        small ? "-top-1 -right-1 w-4 h-4 text-[8px]" : "top-1 right-1 w-4 h-4 text-[9px]"
                    )}>
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {/* Portal de Notificações */}
            {mounted && createPortal(
                <AnimatePresence>
                    {isOpen && (
                        <div key="notif-wrapper" className="fixed inset-0 z-[999999] flex items-start justify-center md:justify-end">
                            {/* Overlay */}
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="fixed inset-0 bg-black/20 backdrop-blur-sm"
                                onClick={() => setIsOpen(false)}
                            />

                            {/* Modal */}
                            <motion.div
                                initial={{ opacity: 0, scale: 0.95, y: -20 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95, y: -20 }}
                                className={clsx(
                                    "relative z-10 bg-white shadow-2xl border border-gray-100 overflow-hidden mt-16 md:mt-20 md:mr-8",
                                    "w-[95vw] sm:w-[480px] md:w-96 rounded-[32px]"
                                )}
                            >
                                <div className="p-5 border-b border-gray-50 flex items-center justify-between">
                                    <h3 className="font-bold text-gray-900">Notificações</h3>
                                    <button onClick={() => setIsOpen(false)} className="p-2 hover:bg-gray-50 rounded-full transition-colors">
                                        <X size={20} className="text-gray-400" />
                                    </button>
                                </div>

                                <div className="max-h-[60vh] overflow-y-auto p-3 space-y-2 bg-gray-50/30">
                                    {notifications.length === 0 ? (
                                        <div className="py-12 flex flex-col items-center justify-center text-center opacity-40">
                                            <Bell size={24} className="mb-2" />
                                            <p className="text-sm">Tudo lido!</p>
                                        </div>
                                    ) : (
                                        <>
                                            {unreadCount > 0 && (
                                                <button onClick={markAllAsRead} className="w-full py-2 mb-2 text-[10px] font-black uppercase tracking-widest text-gray-400 hover:text-rose-500 bg-white rounded-xl border border-gray-100 shadow-sm transition-colors">
                                                    Marcar todas como lidas
                                                </button>
                                            )}
                                            {notifications.map((n) => (
                                                <button
                                                    key={n.id}
                                                    onClick={() => handleNotificationClick(n)}
                                                    className={clsx(
                                                        "w-full text-left p-4 rounded-2xl transition-all border group relative",
                                                        n.is_read
                                                            ? "bg-white/50 border-transparent opacity-60"
                                                            : "bg-white border-rose-50 shadow-sm"
                                                    )}
                                                >
                                                    <div className="flex gap-4">
                                                        <div className={clsx(
                                                            "w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110",
                                                            getTypeColor(n.type)
                                                        )}>
                                                            {getIcon(n.type)}
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <p className={clsx(
                                                                    "text-sm truncate transition-colors",
                                                                    n.is_read ? "text-gray-500 font-medium" : "text-gray-900 font-bold"
                                                                )}>
                                                                    {n.title}
                                                                </p>
                                                                {!n.is_read && (
                                                                    <div className="w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)] flex-shrink-0" />
                                                                )}
                                                            </div>
                                                            <p className={clsx(
                                                                "text-xs mt-1 line-clamp-2 transition-colors",
                                                                n.is_read ? "text-gray-400" : "text-gray-600 font-medium"
                                                            )}>
                                                                {n.message}
                                                            </p>
                                                            <p className="text-[10px] text-gray-400 mt-2 font-medium">
                                                                {formatTime(n.created_at)}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </button>
                                            ))}
                                        </>
                                    )}
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>,
                document.body
            )}
        </div>
    );
}
