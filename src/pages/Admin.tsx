import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Users, CurrencyDollar as DollarSign, Key, ChartBar as BarChart3, Plus, MagnifyingGlass as SearchIcon, Tag, ArrowSquareOut as ExternalLink, ShieldCheck, ChatCircle as MessageSquare, Power, UserCheck, Shield, Clock, CaretLeft as ChevronLeft, CaretRight as ChevronRight } from '@phosphor-icons/react';
import axios from 'axios';
import { useToast } from '../context/ToastContext';
import { motion, AnimatePresence } from 'framer-motion';
import { formatCurrency } from '../utils/format';
import PageHeader from '../components/ui/PageHeader';

export default function Admin() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [stats, setStats] = useState<any>(null);



    const [influencers, setInfluencers] = useState<any[]>([]);
    const [commissions, setCommissions] = useState<any[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'stats' | 'users' | 'influencers' | 'commissions' | 'pins' | 'whatsapp' | 'telegram'>('stats');
    const [whatsappStatus, setWhatsappStatus] = useState<{ qr: string | null, ready: boolean }>({ qr: null, ready: false });
    const [telegramConfig, setTelegramConfig] = useState<{ token: string, tokenMasked?: string, hasConfiguredToken?: boolean, status: { initialized: boolean, hasToken: boolean } }>({ token: '', tokenMasked: '', hasConfiguredToken: false, status: { initialized: false, hasToken: false } });
    const [telegramTokenInput, setTelegramTokenInput] = useState('');
    const [commissionFilter, setCommissionFilter] = useState<'all' | 'available' | 'paid'>('all');
    const [payModalData, setPayModalData] = useState<{ id: number, amount: number, code: string } | null>(null);

    // Users Report State
    const [usersData, setUsersData] = useState<{users: any[], total: number, page: number, totalPages: number}>({users: [], total: 0, page: 1, totalPages: 1});
    const [usersSearch, setUsersSearch] = useState('');
    const [usersPage, setUsersPage] = useState(1);
    const [usersSearchInput, setUsersSearchInput] = useState('');
    const [grantProModalData, setGrantProModalData] = useState<{ id: number, name: string } | null>(null);
    const [customProDays, setCustomProDays] = useState('30');

    const [showAddInfluencer, setShowAddInfluencer] = useState(false);
    const [newInfluencer, setNewInfluencer] = useState({ userId: '', referralCode: '', commissionRate: 30, pixKey: '' });
    const [newPin, setNewPin] = useState({ planType: 'monthly', buyerEmail: '' });
    const [generatedPin, setGeneratedPin] = useState<string | null>(null);


    const toast = useToast();


    const fetchWhatsAppStatus = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get('/api/admin/whatsapp/qr', {
                headers: { Authorization: `Bearer ${token}` }
            });
            setWhatsappStatus(res.data);
        } catch (error) {
            console.error('Erro ao buscar status WhatsApp:', error);
        }
    };

    const fetchTelegramStatus = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get('/api/admin/telegram/config', {
                headers: { Authorization: `Bearer ${token}` }
            });
            setTelegramConfig(res.data);
        } catch (error) {
            console.error('Erro ao buscar status Telegram:', error);
        }
    };

    const fetchUsers = async (page = usersPage, search = usersSearch) => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`/api/admin/users?page=${page}&limit=20${search ? `&search=${search}` : ''}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setUsersData(res.data);
        } catch (error) {
            console.error('Erro ao buscar usuários:', error);
        }
    };

    const fetchData = async () => {
        setLoading(true);
        try {
            const token = localStorage.getItem('token');
            const headers = { Authorization: `Bearer ${token}` };

            const [statsRes, infRes, commRes] = await Promise.all([
                axios.get('/api/admin/stats', { headers }),
                axios.get('/api/admin/influencers', { headers }),
                axios.get('/api/admin/commissions', { headers })
            ]);

            setStats(statsRes.data);
            setInfluencers(infRes.data);
            setCommissions(commRes.data);
        } catch (error) {
            console.error('Erro ao buscar dados admin:', error);
            toast.error('Erro ao carregar painel administrativo');
        } finally {
            setLoading(false);
        }
    };

    const handleToggleUserStatus = async (id: number, currentStatus: boolean) => {
        try {
            const token = localStorage.getItem('token');
            await axios.put(`/api/admin/users/${id}/status`, { is_active: !currentStatus }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success(`Usuário ${!currentStatus ? 'ativado' : 'desativado'}!`);
            fetchUsers();
        } catch (error) {
            toast.error('Erro ao mudar status do usuário');
        }
    };

    const handleGrantProAccess = async (id: number, name: string) => {
        setGrantProModalData({ id, name });
    };

    const confirmGrantProAccess = async (days: number) => {
        if (!grantProModalData) return;
        try {
            const token = localStorage.getItem('token');
            await axios.put(`/api/admin/users/${grantProModalData.id}/pro`, { days }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success(`${days} dias de PRO concedidos com sucesso para ${grantProModalData.name}!`);
            setGrantProModalData(null);
            fetchUsers();
            fetchData();
        } catch (error) {
            toast.error('Erro ao conceder acesso PRO');
        }
    };

    const handleCreateInfluencer = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const token = localStorage.getItem('token');
            await axios.post('/api/admin/influencer', newInfluencer, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Influenciador registrado!');
            setShowAddInfluencer(false);
            fetchData();
        } catch (error: any) {
            toast.error(error.response?.data?.error || 'Erro ao registrar');
        }
    };

    const handleGeneratePin = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.post('/api/admin/pins/generate', newPin, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setGeneratedPin(res.data.pin);
            toast.success('PIN gerado com sucesso!');
        } catch (error) {
            toast.error('Erro ao gerar PIN');
        }
    };

    const handlePayCommission = async (id: number) => {
        try {
            const token = localStorage.getItem('token');
            await axios.put(`/api/admin/commissions/${id}/pay`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success('Comissão marcada como paga! ✅');
            fetchData(); // Recarrega os dados
        } catch (error) {
            toast.error('Erro ao atualizar status');
        }
    };

    // --- EFFECTS ---

    // Segurança: Redirecionar se não for admin
    useEffect(() => {
        if (user && !user.is_admin) {
            navigate('/');
        }
    }, [user, navigate]);

    // UX: Bloquear scroll do body quando um modal estiver aberto
    useEffect(() => {
        const anyModalOpen = showAddInfluencer || !!payModalData;
        if (anyModalOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [showAddInfluencer, payModalData]);

    // Dados: Carregar estatísticas e status ciclicamente
    useEffect(() => {
        fetchData();
        fetchTelegramStatus();
        const interval = setInterval(() => {
            fetchWhatsAppStatus();
            fetchTelegramStatus();
        }, 5000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (activeTab === 'users') {
            fetchUsers();
        }
    }, [activeTab, usersPage, usersSearch]);

    const filteredCommissions = commissions.filter(c => commissionFilter === 'all' || c.status === commissionFilter);

    if (loading) return <div className="p-8 text-center">Carregando painel de controle...</div>;

    return (
        <div className="p-4 sm:p-8 max-w-7xl mx-auto space-y-8">
            <PageHeader
                title="Painel Geral AppDella"
                subtitle="Gestão de Monetização, Parceiros e Licenças"
                action={{
                    label: "Novo Influencer",
                    onClick: () => setShowAddInfluencer(true),
                    icon: Plus
                }}
            />

            {/* Tabs */}
            <div className="flex overflow-x-auto hide-scrollbar border-b border-[var(--ad-border)]">
                {[
                    { id: 'stats', label: 'Estatísticas', icon: BarChart3 },
                    { id: 'users', label: 'Usuários', icon: Users },
                    { id: 'influencers', label: 'Influenciadores', icon: Users },
                    { id: 'commissions', label: 'Vendas e Comissões', icon: DollarSign },
                    { id: 'pins', label: 'Gerador de PIN', icon: Key },
                    { id: 'whatsapp', label: 'WhatsApp Bot', icon: ShieldCheck },
                    { id: 'telegram', label: 'Telegram Bot', icon: MessageSquare }
                ].map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as any)}
                        className={`px-4 py-3 font-bold text-sm flex items-center gap-2 border-b-2 whitespace-nowrap transition-all ${activeTab === tab.id ? 'border-[var(--ad-primary)] text-[var(--ad-primary)]' : 'border-transparent text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)]'}`}
                    >
                        <tab.icon size={18} />
                        {tab.label}
                    </button>
                ))}
            </div>

            <div className="min-h-[400px]">
                {activeTab === 'stats' && stats && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        <StatCard label="Receita Bruta" value={formatCurrency(stats.totalSales)} icon={DollarSign} color="rose" />
                        <StatCard label="Comissões Totais" value={formatCurrency(stats.totalCommissions)} icon={Tag} color="amber" />
                        <StatCard label="Usuários Pro Ativos" value={stats.activeUsers.toString()} icon={Shield} color="blue" />
                        <StatCard label="Rede de Parceiros" value={stats.influencersCount.toString()} icon={BarChart3} color="purple" />
                    </div>
                )}

                {activeTab === 'users' && (
                    <div className="space-y-6">
                        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 bg-[var(--ad-surface)] p-4 rounded-lg border border-[var(--ad-border)] shadow-sm">
                            <div className="relative w-full sm:w-96">
                                <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ad-text-secondary)]" size={18} />
                                <input
                                    type="text"
                                    placeholder="Buscar por nome ou e-mail..."
                                    className="w-full pl-10 pr-4 py-2 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] rounded-md outline-none focus:border-[var(--ad-primary)] transition-all font-medium text-[var(--ad-text)] placeholder-[var(--ad-text-secondary)]"
                                    value={usersSearchInput}
                                    onChange={(e) => setUsersSearchInput(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            setUsersPage(1);
                                            setUsersSearch(usersSearchInput);
                                        }
                                    }}
                                />
                            </div>
                            <button
                                onClick={() => {
                                    setUsersPage(1);
                                    setUsersSearch(usersSearchInput);
                                }}
                                className="w-full sm:w-auto px-6 py-2 bg-gray-900 text-white font-bold rounded-xl hover:bg-gray-800 transition-all"
                            >
                                Buscar
                            </button>
                        </div>

                        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm overflow-hidden mt-4">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-[var(--ad-surface-alt)] border-b border-[var(--ad-border)]">
                                        <tr>
                                            <th className="px-6 py-4 font-black text-gray-400 uppercase tracking-wider text-xs">Usuário</th>
                                            <th className="px-6 py-4 font-black text-gray-400 uppercase tracking-wider text-xs">Status Email</th>
                                            <th className="px-6 py-4 font-black text-gray-400 uppercase tracking-wider text-xs">Plano Atual</th>
                                            <th className="px-6 py-4 font-black text-gray-400 uppercase tracking-wider text-xs">Cadastro</th>
                                            <th className="px-6 py-4 font-black text-gray-400 uppercase tracking-wider text-xs">Status Conta</th>
                                            <th className="px-6 py-4 font-black text-gray-400 uppercase tracking-wider text-xs text-center">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50">
                                        {usersData.users.map((u) => (
                                            <tr key={u.id} className="hover:bg-gray-50/50 transition-colors">
                                                <td className="px-6 py-4">
                                                    <div className="font-bold text-gray-900">{u.name}</div>
                                                    <div className="text-xs text-gray-500">{u.email}</div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className={`px-2 py-1 rounded-md text-[10px] font-black uppercase ${u.is_verified ? 'bg-blue-50 text-blue-600' : 'bg-gray-100 text-gray-500'}`}>
                                                        {u.is_verified ? 'Verificado' : 'Pendente'}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex flex-col items-start gap-1">
                                                        <span className={`px-2 py-1 rounded-md text-[10px] font-black uppercase ${u.is_pro ? 'bg-amber-100 text-amber-600 border border-amber-200' : 'bg-gray-100 text-gray-500'}`}>
                                                            {u.is_pro ? 'PRO Ativo' : 'Gratuito'}
                                                        </span>
                                                        {u.is_pro && u.pro_expires_at && (
                                                            <span className="text-[10px] font-medium text-gray-500 flex items-center gap-1">
                                                                <Clock size={10} /> {new Date(u.pro_expires_at).toLocaleDateString('pt-BR')}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 text-xs font-medium text-gray-600">
                                                    {new Date(u.created_at).toLocaleDateString('pt-BR')}
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className={`px-2 py-1 rounded-md text-[10px] font-black uppercase ${u.is_active === 0 ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-emerald-50 text-emerald-600'}`}>
                                                        {u.is_active === 0 ? 'Desativado' : 'Ativo'}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center justify-center gap-2">
                                                        <button
                                                            onClick={() => handleToggleUserStatus(u.id, u.is_active !== 0)}
                                                            className={`p-2 rounded-lg transition-all ${u.is_active === 0 ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}
                                                            title={u.is_active === 0 ? "Reativar Usuário" : "Desativar Usuário"}
                                                        >
                                                            <Power size={16} />
                                                        </button>
                                                        <button
                                                            onClick={() => handleGrantProAccess(u.id, u.name)}
                                                            className="p-2 bg-amber-50 text-amber-600 rounded-lg hover:bg-amber-100 transition-all"
                                                            title="Conceder Acesso PRO Manualmente"
                                                        >
                                                            <Shield size={16} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            
                            {/* Pagination */}
                            <div className="flex items-center justify-between px-6 py-4 bg-gray-50 border-t border-gray-100">
                                <span className="text-sm text-gray-500 font-medium">
                                    Total: {usersData.total} usuários
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => setUsersPage(Math.max(1, usersPage - 1))}
                                        disabled={usersPage === 1}
                                        className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 disabled:opacity-50 hover:bg-gray-50 transition-all"
                                    >
                                        <ChevronLeft size={18} />
                                    </button>
                                    <span className="text-sm font-bold text-gray-700 mx-2">
                                        {usersPage} de {usersData.totalPages || 1}
                                    </span>
                                    <button
                                        onClick={() => setUsersPage(Math.min(usersData.totalPages, usersPage + 1))}
                                        disabled={usersPage >= usersData.totalPages}
                                        className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 disabled:opacity-50 hover:bg-gray-50 transition-all"
                                    >
                                        <ChevronRight size={18} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'influencers' && (
                    <div className="space-y-4">
                        {/* Mobile Cards View */}
                        <div className="sm:hidden space-y-4">
                            {influencers.map((inf) => (
                                <div key={inf.id} className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <div className="font-bold text-gray-900">{inf.user_name}</div>
                                            <div className="text-xs text-gray-500">{inf.user_email}</div>
                                        </div>
                                        <button
                                            onClick={() => {
                                                const link = `${window.location.origin}/go/${inf.referral_code}`;
                                                navigator.clipboard.writeText(link);
                                                toast.success('Link copiado!');
                                            }}
                                            className="p-3 text-rose-500 bg-rose-50 rounded-2xl active:scale-95 transition-all"
                                        >
                                            <ExternalLink size={20} />
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-50">
                                        <div>
                                            <p className="text-[10px] font-black text-gray-400 uppercase">Código</p>
                                            <p className="font-mono font-bold text-rose-500">{inf.referral_code}</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black text-gray-400 uppercase">Taxa</p>
                                            <p className="font-bold">{inf.commission_rate}%</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black text-gray-400 uppercase">Total Ganho</p>
                                            <p className="font-bold text-gray-600">{formatCurrency(inf.total_earned)}</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black text-gray-400 uppercase">A Pagar</p>
                                            <p className="font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg inline-block">{formatCurrency(inf.unpaid_earned || 0)}</p>
                                        </div>
                                    </div>
                                    <div className="pt-2">
                                        <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase ${inf.status === 'active' ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 text-gray-500'}`}>
                                            {inf.status === 'active' ? 'Ativo' : 'Inativo'}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Desktop Table View */}
                        <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left min-w-[800px]">
                                    <thead className="bg-gray-50 border-b border-gray-100">
                                        <tr>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">Influencer</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">Código</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">Taxa (%)</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">Chave PIX</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">Total Ganho</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">A Pagar</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">Status</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider text-center">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50">
                                        {influencers.map((inf) => (
                                            <tr key={inf.id} className="hover:bg-gray-50/50 transition-colors">
                                                <td className="px-6 py-4">
                                                    <div className="font-bold text-gray-900">{inf.user_name}</div>
                                                    <div className="text-xs text-gray-500">{inf.user_email}</div>
                                                </td>
                                                <td className="px-6 py-4 font-mono font-bold text-rose-500">{inf.referral_code}</td>
                                                <td className="px-6 py-4 font-bold">{inf.commission_rate}%</td>
                                                <td className="px-6 py-4 font-mono text-xs">{inf.pix_key || 'Não info.'}</td>
                                                <td className="px-6 py-4 font-bold text-gray-600">{formatCurrency(inf.total_earned)}</td>
                                                <td className="px-6 py-4 font-black text-emerald-600 bg-emerald-50">{formatCurrency(inf.unpaid_earned || 0)}</td>
                                                <td className="px-6 py-4">
                                                    <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${inf.status === 'active' ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 text-gray-500'}`}>
                                                        {inf.status === 'active' ? 'Ativo' : 'Inativo'}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 text-center">
                                                    <button
                                                        onClick={() => {
                                                            const link = `${window.location.origin}/go/${inf.referral_code}`;
                                                            navigator.clipboard.writeText(link);
                                                            toast.success('Link copiado!');
                                                        }}
                                                        className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                                                        title="Copiar Link de Divulgação"
                                                    >
                                                        <ExternalLink size={18} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'commissions' && (
                    <div className="space-y-4">
                        <div className="flex overflow-x-auto hide-scrollbar gap-2 mb-4 bg-[var(--ad-surface)] p-2 rounded-lg border border-[var(--ad-border)] w-full sm:w-fit">
                            <button onClick={() => setCommissionFilter('all')} className={`px-4 py-2 rounded-md font-bold text-sm transition-all ${commissionFilter === 'all' ? 'bg-[var(--ad-surface-alt)] text-[var(--ad-text)]' : 'text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)]'}`}>Todas</button>
                            <button onClick={() => setCommissionFilter('available')} className={`px-4 py-2 rounded-md font-bold text-sm transition-all ${commissionFilter === 'available' ? 'bg-emerald-100 text-emerald-700' : 'text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)]'}`}>A Pagar (Aprovadas)</button>
                            <button onClick={() => setCommissionFilter('paid')} className={`px-4 py-2 rounded-md font-bold text-sm whitespace-nowrap transition-all ${commissionFilter === 'paid' ? 'bg-blue-100 text-blue-700' : 'text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)]'}`}>Pagas</button>
                        </div>
                        {/* Mobile Cards View */}
                        <div className="sm:hidden space-y-4">
                            {filteredCommissions.map((comm) => (
                                <div key={comm.id} className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <div className="font-bold text-gray-900">{comm.buyer_name || 'Usuário Novo'}</div>
                                            <p className="text-[10px] font-black text-gray-400 uppercase mt-1">Indicação:</p>
                                            <p className="font-mono text-xs font-bold text-rose-500">{comm.referral_code}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] font-black text-gray-400 uppercase mb-1">Status</p>
                                            <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${comm.status === 'available' ? 'bg-emerald-100 text-emerald-600' : comm.status === 'paid' ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-500'}`}>
                                                {comm.status === 'available' ? 'Aprovado' : comm.status === 'paid' ? 'Pago' : comm.status}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4 py-4 border-y border-gray-50">
                                        <div>
                                            <p className="text-[10px] font-black text-gray-400 uppercase">Venda</p>
                                            <p className="font-bold text-gray-600">{formatCurrency(comm.sale_value)}</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black text-gray-400 uppercase">Comissão</p>
                                            <p className="font-black text-emerald-600">{formatCurrency(comm.commission_value)}</p>
                                        </div>
                                    </div>
                                    <div className="pt-2">
                                        {comm.status === 'available' && (
                                            <button
                                                onClick={() => setPayModalData({ id: comm.id, amount: comm.commission_value, code: comm.referral_code })}
                                                className="w-full py-4 bg-gray-900 text-white text-sm font-black rounded-2xl hover:bg-emerald-600 active:scale-[0.98] transition-all shadow-lg"
                                            >
                                                Confirmar Pagamento
                                            </button>
                                        )}
                                        {comm.status === 'paid' && (
                                            <div className="w-full py-3 bg-gray-50 rounded-xl text-center text-xs font-bold text-gray-400 flex items-center justify-center gap-2">
                                                ✔️ Pagamento Realizado
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Desktop Table View */}
                        <div className="hidden sm:block bg-white rounded-2xl border border-gray-100 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left min-w-[800px]">
                                    <thead className="bg-gray-50 border-b border-gray-100">
                                        <tr>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">Comprador</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">Indicação</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">Venda</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">Comissão</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider">Status</th>
                                            <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-wider text-right">Ação</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50">
                                        {filteredCommissions.map((comm) => (
                                            <tr key={comm.id} className="hover:bg-gray-50/50 transition-colors">
                                                <td className="px-6 py-4 font-bold">{comm.buyer_name || 'Usuário Novo'}</td>
                                                <td className="px-6 py-4 font-mono text-xs">{comm.referral_code}</td>
                                                <td className="px-6 py-4">{formatCurrency(comm.sale_value)}</td>
                                                <td className="px-6 py-4 font-bold text-emerald-600 border-l-4 border-emerald-500 pl-4">{formatCurrency(comm.commission_value)}</td>
                                                <td className="px-6 py-4">
                                                    <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${comm.status === 'available' ? 'bg-emerald-100 text-emerald-600' : comm.status === 'paid' ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-500'}`}>
                                                        {comm.status === 'available' ? 'Aprovado' : comm.status === 'paid' ? 'Pago' : comm.status}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    {comm.status === 'available' && (
                                                        <button
                                                            onClick={() => setPayModalData({ id: comm.id, amount: comm.commission_value, code: comm.referral_code })}
                                                            className="px-4 py-2 bg-gray-900 text-white text-xs font-bold rounded-xl hover:bg-emerald-600 transition-all shadow-sm"
                                                        >
                                                            Marcar Pago
                                                        </button>
                                                    )}
                                                    {comm.status === 'paid' && (
                                                        <span className="text-xs font-bold text-gray-400">✔️ Resolvido</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'pins' && (
                    <div className="max-w-md bg-white p-8 rounded-3xl border border-gray-100 shadow-xl space-y-6">
                        <h2 className="text-xl font-black flex items-center gap-2">
                            <Key className="text-rose-500" /> Gerar Licença Manual
                        </h2>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-black text-gray-400 uppercase mb-2">Plano</label>
                                <select
                                    value={newPin.planType}
                                    onChange={(e) => setNewPin({ ...newPin, planType: e.target.value })}
                                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-rose-500 font-bold"
                                >
                                    <option value="monthly">Mensal (30 dias)</option>
                                    <option value="yearly">Anual (365 dias)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-black text-gray-400 uppercase mb-2">Email do Comprador (Opcional)</label>
                                <input
                                    type="email"
                                    value={newPin.buyerEmail}
                                    onChange={(e) => setNewPin({ ...newPin, buyerEmail: e.target.value })}
                                    placeholder="cliente@email.com"
                                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-rose-500 font-bold"
                                />
                            </div>
                            <button
                                onClick={handleGeneratePin}
                                className="w-full bg-rose-500 text-white font-black py-4 rounded-2xl hover:bg-rose-600 transition-all shadow-lg shadow-rose-200"
                            >
                                Gerar Código de Ativação
                            </button>

                            {generatedPin && (
                                <div className="mt-8 p-6 bg-emerald-50 border-2 border-dashed border-emerald-200 rounded-2xl text-center">
                                    <p className="text-emerald-700 text-xs font-bold uppercase mb-2">Código Gerado:</p>
                                    <div className="text-3xl font-black text-emerald-600 tracking-widest">{generatedPin}</div>
                                    <p className="text-[10px] text-emerald-500 mt-2 font-medium">Copie e envie para o cliente ativar o sistema.</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {activeTab === 'whatsapp' && (
                    <div className="max-w-2xl bg-white p-8 rounded-3xl border border-gray-100 shadow-xl space-y-6">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-black flex items-center gap-2">
                                <ShieldCheck className="text-green-500" /> Gerenciar Bot WhatsApp
                            </h2>
                            <span className={`px-3 py-1 rounded-full text-xs font-black uppercase ${whatsappStatus.ready ? 'bg-green-100 text-green-600' : 'bg-amber-100 text-amber-600'}`}>
                                {whatsappStatus.ready ? 'Conectado' : 'Aguardando'}
                            </span>
                        </div>

                        <div className="bg-slate-50 p-6 rounded-2xl border border-dashed border-slate-200 text-center">
                            {whatsappStatus.ready ? (
                                <div className="space-y-4">
                                    <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto">
                                        <ShieldCheck size={32} />
                                    </div>
                                    <p className="font-bold text-gray-700">O WhatsApp Bot está autenticado e operando normalmente.</p>
                                    <p className="text-sm text-gray-500">As notificações de estoque baixo serão enviadas automaticamente.</p>
                                </div>
                            ) : whatsappStatus.qr ? (
                                <div className="space-y-6">
                                    <p className="font-bold text-gray-700">Escaneie o QR Code abaixo para conectar o Bot:</p>
                                    <div className="bg-white p-4 rounded-xl inline-block shadow-sm">
                                        <img
                                            src={`https://api.qrserver.com/v1/create-qr-code/?data=${encodeURIComponent(whatsappStatus.qr)}&size=300x300`}
                                            alt="WhatsApp QR Code"
                                            className="w-64 h-64"
                                        />
                                    </div>
                                    <p className="text-xs text-gray-500 animate-pulse">Este código expira em breve. Mantenha esta página aberta.</p>
                                </div>
                            ) : (
                                <div className="py-8 space-y-4">
                                    <div className="w-10 h-10 border-4 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
                                    <p className="text-gray-500 font-medium">Iniciando servidor de WhatsApp...</p>
                                </div>
                            )}
                        </div>

                        <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl">
                            <h4 className="text-sm font-bold text-blue-900 mb-1">Dicas Importantes:</h4>
                            <ul className="text-xs text-blue-800 space-y-1 list-disc list-inside font-medium">
                                <li>Use um número dedicado para o Bot (confeitaria).</li>
                                <li>Mantenha o celular com internet estável.</li>
                                <li>A autenticação é persistente (LocalAuth).</li>
                            </ul>
                        </div>
                    </div>
                )}
                {activeTab === 'telegram' && (
                    <div className="max-w-2xl bg-white p-8 rounded-3xl border border-gray-100 shadow-xl space-y-6">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-black flex items-center gap-2">
                                <MessageSquare className="text-blue-500" /> Gerenciar Bot Telegram
                            </h2>
                            <span className={`px-3 py-1 rounded-full text-xs font-black uppercase ${telegramConfig.status.initialized ? 'bg-blue-100 text-blue-600' : 'bg-amber-100 text-amber-600'}`}>
                                {telegramConfig.status.initialized ? 'Ativo' : 'Inativo'}
                            </span>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-black text-gray-400 uppercase mb-2">Bot Token (BotFather)</label>
                                {telegramConfig.hasConfiguredToken && (
                                    <p className="text-[11px] text-gray-500 mb-2">
                                        Token atual configurado: <span className="font-mono">{telegramConfig.tokenMasked}</span>
                                    </p>
                                )}
                                <div className="flex flex-col sm:flex-row gap-4">
                                    <input
                                        type="password"
                                        value={telegramTokenInput}
                                        onChange={(e) => setTelegramTokenInput(e.target.value)}
                                        placeholder="0000000000:AAH_xxxxxxxxxxxxxxxxxxxxxxxxxxx"
                                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-4 outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
                                    />
                                    <button
                                        onClick={async () => {
                                            try {
                                                const newToken = telegramTokenInput.trim();
                                                if (!newToken) {
                                                    toast.error('Digite um token antes de salvar.');
                                                    return;
                                                }
                                                const token = localStorage.getItem('token');
                                                await axios.put('/api/admin/telegram/config', { token: newToken }, {
                                                    headers: { Authorization: `Bearer ${token}` }
                                                });
                                                toast.success('Token do Telegram atualizado!');
                                                setTelegramTokenInput('');
                                                await fetchTelegramStatus();
                                            } catch (error) {
                                                toast.error('Erro ao atualizar token');
                                            }
                                        }}
                                        className="w-full sm:w-auto bg-blue-500 text-white px-8 py-4 rounded-2xl font-black hover:bg-blue-600 transition-all shadow-lg shadow-blue-100 active:scale-95 text-base"
                                    >
                                        Salvar Token
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="bg-slate-50 p-6 rounded-2xl border border-dashed border-slate-200">
                            <h4 className="font-bold text-gray-700 mb-2">Como configurar:</h4>
                            <ol className="text-sm text-gray-600 space-y-2 list-decimal list-inside">
                                <li>Fale com o <a href="https://t.me/botfather" target="_blank" rel="noreferrer" className="text-blue-500 underline font-bold">@BotFather</a> no Telegram.</li>
                                <li>Crie um novo bot com <code className="bg-gray-200 px-1 rounded">/newbot</code>.</li>
                                <li>Copie o <strong>API Token</strong> e cole no campo acima.</li>
                                <li>Vá nas configurações da sua conta e clique em **"Ativar no Telegram"**.</li>
                            </ol>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal Add Influencer */}
            <AnimatePresence>
                {showAddInfluencer && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                        onClick={() => setShowAddInfluencer(false)}
                    >
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            onClick={e => e.stopPropagation()}
                            className="bg-white w-full max-w-md rounded-3xl p-8 shadow-2xl space-y-6 max-h-[95vh] flex flex-col overflow-hidden"
                        >
                            <h2 className="text-2xl font-black">Registrar Parceiro</h2>
                            <form onSubmit={handleCreateInfluencer} className="space-y-4 overflow-y-auto overscroll-contain flex-1">
                                <div>
                                    <label className="block text-xs font-black text-gray-400 uppercase mb-2">Selecione o Usuário</label>
                                    <select
                                        required
                                        value={newInfluencer.userId}
                                        onChange={(e) => setNewInfluencer({ ...newInfluencer, userId: e.target.value })}
                                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-rose-500 font-bold"
                                    >
                                        <option value="" disabled>Escolha um usuário registrado</option>
                                        {users.map(u => (
                                            <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-black text-gray-400 uppercase mb-2">Código de Indicação (Slug)</label>
                                    <input
                                        type="text" required
                                        value={newInfluencer.referralCode}
                                        onChange={(e) => setNewInfluencer({ ...newInfluencer, referralCode: e.target.value.toUpperCase() })}
                                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-rose-500 font-bold"
                                        placeholder="EX: CHEFANA"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-black text-gray-400 uppercase mb-2">Comissão (%)</label>
                                    <input
                                        type="number" required
                                        value={newInfluencer.commissionRate}
                                        onChange={(e) => setNewInfluencer({ ...newInfluencer, commissionRate: Number(e.target.value) })}
                                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-rose-500 font-bold"
                                    />
                                </div>
                                <div className="flex gap-4 pt-4 sticky bottom-0 bg-white">
                                    <button type="button" onClick={() => setShowAddInfluencer(false)} className="flex-1 font-bold text-gray-500">Cancelar</button>
                                    <button type="submit" className="flex-2 bg-gray-900 text-white font-black px-6 py-3 rounded-xl hover:bg-gray-800 transition-all">Salvar Parceiro</button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}

                {/* Modal Confirm Pay */}
                {payModalData && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                        onClick={() => setPayModalData(null)}
                    >
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            onClick={e => e.stopPropagation()}
                            className="bg-white w-full max-w-sm rounded-3xl p-8 shadow-2xl space-y-6 text-center"
                        >
                            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                                <DollarSign size={32} />
                            </div>
                            <h2 className="text-2xl font-black">Confirmar Pagamento</h2>
                            <p className="text-gray-600 mb-6">Você tem certeza que já realizou o pagamento via PIX no valor de <strong>{formatCurrency(payModalData.amount)}</strong> para o parceiro <strong>{payModalData.code}</strong>?</p>

                            <div className="flex gap-4 pt-4 border-t border-gray-100">
                                <button type="button" onClick={() => setPayModalData(null)} className="flex-1 py-3 text-gray-500 font-bold hover:bg-gray-100 rounded-xl transition-all">Cancelar</button>
                                <button
                                    onClick={() => {
                                        handlePayCommission(payModalData.id);
                                        setPayModalData(null);
                                    }}
                                    className="flex-1 bg-emerald-500 text-white font-black py-3 rounded-xl hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-200"
                                >
                                    Sim, já paguei
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Modal de Concessão de PRO */}
            <AnimatePresence>
                {grantProModalData && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                    >
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl relative"
                        >
                            <button
                                onClick={() => setGrantProModalData(null)}
                                className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
                            >
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                            </button>
                            
                            <div className="w-16 h-16 bg-amber-100 rounded-2xl flex items-center justify-center mb-6 mx-auto">
                                <Shield className="text-amber-500 w-8 h-8" />
                            </div>
                            
                            <h2 className="text-2xl font-black text-center mb-2">Conceder Acesso PRO</h2>
                            <p className="text-center text-gray-500 mb-8 font-medium">
                                Quantos dias de acesso você deseja conceder para <br/>
                                <strong className="text-gray-900">{grantProModalData.name}</strong>?
                            </p>

                            <div className="space-y-4">
                                <div className="grid grid-cols-3 gap-3">
                                    <button onClick={() => confirmGrantProAccess(7)} className="py-3 px-4 bg-amber-50 text-amber-600 font-bold rounded-xl border border-amber-200 hover:bg-amber-100 transition-colors">
                                        7 Dias
                                    </button>
                                    <button onClick={() => confirmGrantProAccess(30)} className="py-3 px-4 bg-amber-50 text-amber-600 font-bold rounded-xl border border-amber-200 hover:bg-amber-100 transition-colors">
                                        1 Mês
                                    </button>
                                    <button onClick={() => confirmGrantProAccess(365)} className="py-3 px-4 bg-amber-50 text-amber-600 font-bold rounded-xl border border-amber-200 hover:bg-amber-100 transition-colors">
                                        1 Ano
                                    </button>
                                </div>
                                
                                <div className="relative mt-4">
                                    <div className="absolute inset-0 flex items-center" aria-hidden="true">
                                        <div className="w-full border-t border-gray-200" />
                                    </div>
                                    <div className="relative flex justify-center">
                                        <span className="bg-white px-3 text-sm font-medium text-gray-500">ou personalize</span>
                                    </div>
                                </div>

                                <div className="flex gap-3 pt-2">
                                    <input
                                        type="number"
                                        min="1"
                                        max="3650"
                                        value={customProDays}
                                        onChange={(e) => setCustomProDays(e.target.value)}
                                        className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 font-medium outline-none focus:ring-2 focus:ring-amber-500 transition-all text-center"
                                        placeholder="Qtd de dias"
                                    />
                                    <button
                                        onClick={() => confirmGrantProAccess(parseInt(customProDays) || 0)}
                                        className="bg-amber-500 hover:bg-amber-600 text-white px-6 py-3 rounded-xl font-bold transition-colors"
                                    >
                                        Conceder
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

function StatCard({ label, value, icon: Icon, color }: any) {
    const colors: any = {
        rose: 'bg-rose-50 text-rose-500 border-rose-100',
        amber: 'bg-amber-50 text-amber-500 border-amber-100',
        blue: 'bg-blue-50 text-blue-500 border-blue-100',
        purple: 'bg-purple-50 text-purple-500 border-purple-100'
    };

    return (
        <div className={`p-6 rounded-3xl border ${colors[color]} shadow-sm`}>
            <div className="flex items-center justify-between mb-4">
                <div className={`p-2 rounded-xl bg-white shadow-sm`}>
                    <Icon size={24} />
                </div>
            </div>
            <p className="text-gray-500 text-xs font-bold uppercase tracking-wider mb-1">{label}</p>
            <p className="text-2xl font-black text-gray-900">{value}</p>
        </div>
    );
}
