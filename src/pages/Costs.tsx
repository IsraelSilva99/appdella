import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import {
    House, ClipboardText, Percent, CurrencyDollar, Clock, CalendarBlank,
    Calculator, Plus, Trash, PencilSimple, X, FloppyDisk, Info, TrendUp,
    Package, Truck, CreditCard, DotsThree, CheckCircle, WarningCircle
} from '@phosphor-icons/react';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';


// ─── Types ────────────────────────────────────────────────────────────────────

interface LaborConfig {
    monthly_salary: number;
    hours_per_day: number;
    days_per_week: number;
}

interface FixedCost {
    id: number;
    name: string;
    amount: number;
    is_active: boolean;
}

interface VariableCosts {
    packaging_percent: number;
    delivery_percent: number;
    payment_fee_percent: number;
    others_percent: number;
}

interface CostsSummary {
    labor: LaborConfig;
    fixed_costs_total: number;
    monthly_hours: number;
    cost_per_hour: number;
    variable_costs: VariableCosts;
    total_variable_percent: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const calcMonthlyHours = (hpd: number, dpw: number) =>
    Math.round(hpd * dpw * (52 / 12) * 10) / 10;

const calcCostPerHour = (salary: number, fixedTotal: number, monthlyHours: number) =>
    monthlyHours > 0 ? Math.round(((salary + fixedTotal) / monthlyHours) * 100) / 100 : 0;

const fmtBRL = (v: number | string) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// ─── Tab Constants ─────────────────────────────────────────────────────────────

const TABS = [
    { id: 'fixed', label: 'Custos Fixos', icon: House, color: 'text-rose-600' },
    { id: 'labor', label: 'Mão de Obra', icon: ClipboardText, color: 'text-green-600' },
    { id: 'variable', label: 'Custos Variáveis', icon: Percent, color: 'text-orange-600' },
] as const;

type TabId = typeof TABS[number]['id'];

// ─── Summary Cards (Inline Metrics Bar) ────────────────────────────────────────

function SummaryCards({ summary }: { summary: CostsSummary | null }) {
    if (!summary) return (
        <div className="bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-lg p-5 animate-pulse mb-8 h-[74px]">
        </div>
    );

    const totalVariable = summary.total_variable_percent;
    const estimatedVariableOnR100 = totalVariable;

    return (
        <div className="bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-lg px-5 py-4 mb-8">
            <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
                <div className="flex items-baseline gap-2" title="Custos Fixos (Mês)">
                    <span className="text-2xl font-semibold text-[var(--ad-text)] tabular-nums">{fmtBRL(summary.fixed_costs_total)}</span>
                    <span className="text-sm text-[var(--ad-text-secondary)] flex items-center gap-1">
                        <House size={14} className="text-rose-500" />
                        fixos/mês
                    </span>
                </div>
                <div className="hidden sm:block w-px h-6 bg-[var(--ad-border-subtle)]"></div>
                <div className="flex items-baseline gap-2" title="Mão de Obra (Mês)">
                    <span className="text-2xl font-semibold text-[var(--ad-text)] tabular-nums">{fmtBRL(summary.labor?.monthly_salary || 0)}</span>
                    <span className="text-sm text-[var(--ad-text-secondary)] flex items-center gap-1">
                        <Calculator size={14} className="text-blue-500" />
                        mão de obra
                    </span>
                </div>
                <div className="hidden sm:block w-px h-6 bg-[var(--ad-border-subtle)]"></div>
                <div className="flex items-baseline gap-2" title={`Custo por Hora (Base: ${summary.monthly_hours}h)`}>
                    <span className="text-2xl font-semibold text-[var(--ad-text)] tabular-nums">{fmtBRL(summary.cost_per_hour)}</span>
                    <span className="text-sm text-[var(--ad-text-secondary)] flex items-center gap-1">
                        <Clock size={14} className="text-[var(--ad-text-muted)]" />
                        por hora
                    </span>
                </div>
                <div className="hidden sm:block w-px h-6 bg-[var(--ad-border-subtle)]"></div>
                <div className="flex items-baseline gap-2" title={`Custos Variáveis (${totalVariable.toFixed(1)}% total)`}>
                    <span className="text-2xl font-semibold text-[var(--ad-text)] tabular-nums">~R$ {estimatedVariableOnR100.toFixed(2)}</span>
                    <span className="text-sm text-[var(--ad-text-secondary)] flex items-center gap-1">
                        <Percent size={14} className="text-orange-500" />
                        var. /R$100
                    </span>
                </div>
            </div>
        </div>
    );
}

// ─── Fixed Costs Tab ──────────────────────────────────────────────────────────

function FixedCostsTab({ summary, onRefresh }: { summary: CostsSummary | null; onRefresh: () => void }) {
    const toast = useToast();
    const [costs, setCosts] = useState<FixedCost[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editItem, setEditItem] = useState<FixedCost | null>(null);
    const [form, setForm] = useState({ name: '', amount: '' });
    const [saving, setSaving] = useState(false);
    const [deleteConfirm, setDeleteConfirm] = useState<FixedCost | null>(null);
    const [deleting, setDeleting] = useState(false);

    const fetchCosts = useCallback(async () => {
        try {
            const res = await axios.get('/api/costs/fixed');
            setCosts(res.data);
        } catch {
            toast.error('Erro ao carregar despesas fixas');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchCosts(); }, [fetchCosts]);

    const openNew = () => { setEditItem(null); setForm({ name: '', amount: '' }); setIsModalOpen(true); };
    const openEdit = (c: FixedCost) => { setEditItem(c); setForm({ name: c.name, amount: String(c.amount) }); setIsModalOpen(true); };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.name.trim() || !form.amount) return toast.error('Preencha todos os campos');
        setSaving(true);
        try {
            if (editItem) {
                await axios.put(`/api/costs/fixed/${editItem.id}`, { name: form.name, amount: Number(form.amount), is_active: editItem.is_active });
                toast.success('Despesa atualizada!');
            } else {
                await axios.post('/api/costs/fixed', { name: form.name, amount: Number(form.amount) });
                toast.success('Despesa adicionada!');
            }
            setIsModalOpen(false);
            fetchCosts();
            onRefresh();
        } catch {
            toast.error('Erro ao salvar despesa');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteConfirm) return;
        setDeleting(true);
        try {
            await axios.delete(`/api/costs/fixed/${deleteConfirm.id}`);
            toast.success('Despesa removida!');
            setDeleteConfirm(null);
            fetchCosts();
            onRefresh();
        } catch {
            toast.error('Erro ao remover despesa');
        } finally {
            setDeleting(false);
        }
    };

    const toggleActive = async (c: FixedCost) => {
        try {
            await axios.put(`/api/costs/fixed/${c.id}`, { ...c, is_active: !c.is_active });
            fetchCosts();
            onRefresh();
        } catch {
            toast.error('Erro ao atualizar status');
        }
    };

    const activeCosts = costs.filter(c => c.is_active);
    const inactiveCosts = costs.filter(c => !c.is_active);
    const activeTotal = activeCosts.reduce((s, c) => s + Number(c.amount), 0);

    return (
        <div className="space-y-6">
            {/* Info Card */}
            <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] p-6">
                <div className="flex items-start gap-4 mb-6">
                    <div className="p-2 border border-[var(--ad-border)] bg-[var(--ad-surface-alt)] rounded-md">
                        <House size={20} className="text-rose-500" />
                    </div>
                    <div>
                        <h3 className="text-base font-semibold text-[var(--ad-text)] mb-1">Gestão de Custos Fixos</h3>
                        <p className="text-sm text-[var(--ad-text-secondary)] max-w-2xl">
                            Gerencie seus custos fixos mensais (como Aluguel, Internet, Energia) e despesas recorrentes.
                            Esses custos são somados ao seu salário e divididos pelas horas trabalhadas, compondo o <strong>custo-hora</strong> na precificação das receitas.
                        </p>
                    </div>
                </div>

                {/* Summary panel */}
                <div className="bg-[var(--ad-surface-alt)] rounded-lg border border-[var(--ad-border-subtle)] p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <TrendUp size={20} className="text-[var(--ad-text-muted)]" />
                        <div>
                            <p className="font-medium text-[var(--ad-text)] text-sm">Despesas Recorrentes Ativas</p>
                            <p className="text-xs text-[var(--ad-text-secondary)]">{activeCosts.length} {activeCosts.length === 1 ? 'item configurado' : 'itens configurados'}</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <p className="text-[10px] font-semibold text-[var(--ad-text-muted)] uppercase tracking-widest mb-0.5">TOTAL MENSAL</p>
                        <p className="text-xl font-bold text-[var(--ad-text)] tabular-nums">{fmtBRL(activeTotal)}</p>
                    </div>
                </div>
            </div>

            {/* List */}
            <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] overflow-hidden">
                <div className="flex items-center justify-between p-5 border-b border-[var(--ad-border)]">
                    <div>
                        <p className="text-[10px] font-bold text-[var(--ad-text-muted)] uppercase tracking-widest mb-0.5">DESPESAS RECORRENTES</p>
                        <h4 className="font-medium text-[var(--ad-text)] text-sm">{costs.length} {costs.length === 1 ? 'item' : 'itens'} cadastrados</h4>
                    </div>
                    <button
                        onClick={openNew}
                        className="flex items-center gap-2 bg-[var(--ad-primary)] text-white px-3 py-2 rounded-md hover:bg-[var(--ad-primary-hover)] transition-colors font-medium text-sm"
                    >
                        <Plus size={16} weight="bold" />
                        Adicionar
                    </button>
                </div>

                {loading ? (
                    <div className="p-8 text-center text-[var(--ad-text-muted)] animate-pulse">Carregando...</div>
                ) : costs.length === 0 ? (
                    <div className="p-12 text-center">
                        <House size={40} className="mx-auto text-[var(--ad-text-disabled)] mb-3" weight="duotone" />
                        <p className="font-medium text-[var(--ad-text-secondary)]">Nenhuma despesa fixa cadastrada</p>
                        <p className="text-sm text-[var(--ad-text-muted)] mt-1">Adicione seu aluguel, internet, energia elétrica...</p>
                    </div>
                ) : (
                    <div className="divide-y divide-[var(--ad-border-subtle)]">
                        {activeCosts.map((cost, i) => (
                            <motion.div key={cost.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}
                                className="flex items-center justify-between px-5 py-3 hover:bg-[var(--ad-surface-alt)] transition-colors"
                            >
                                <div className="flex items-center gap-3">
                                    <button onClick={() => toggleActive(cost)} className="w-5 h-5 rounded-full bg-emerald-50 border border-emerald-500 flex items-center justify-center flex-shrink-0">
                                        <CheckCircle size={14} className="text-emerald-500" weight="fill" />
                                    </button>
                                    <span className="font-medium text-[var(--ad-text)] text-sm">{cost.name}</span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="font-medium text-[var(--ad-text)] text-sm tabular-nums">{fmtBRL(Number(cost.amount))}<span className="text-xs text-[var(--ad-text-muted)] font-normal ml-1">/ mês</span></span>
                                    <button onClick={() => openEdit(cost)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-md transition-colors">
                                        <PencilSimple size={16} />
                                    </button>
                                    <button onClick={() => setDeleteConfirm(cost)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-md transition-colors">
                                        <Trash size={16} />
                                    </button>
                                </div>
                            </motion.div>
                        ))}
                        {inactiveCosts.length > 0 && (
                            <>
                                <div className="px-5 py-2 bg-[var(--ad-surface-alt)] border-y border-[var(--ad-border-subtle)]">
                                    <p className="text-[10px] text-[var(--ad-text-muted)] font-semibold uppercase tracking-wider">Inativas</p>
                                </div>
                                {inactiveCosts.map(cost => (
                                    <div key={cost.id} className="flex items-center justify-between px-5 py-3 opacity-60 hover:bg-[var(--ad-surface-alt)] transition-colors">
                                        <div className="flex items-center gap-3">
                                            <button onClick={() => toggleActive(cost)} className="w-5 h-5 rounded-full border-2 border-[var(--ad-text-disabled)] flex-shrink-0 bg-[var(--ad-surface)]" />
                                            <span className="text-[var(--ad-text-secondary)] line-through text-sm">{cost.name}</span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-[var(--ad-text-secondary)] line-through text-sm tabular-nums">{fmtBRL(Number(cost.amount))}</span>
                                            <button onClick={() => setDeleteConfirm(cost)} className="p-1.5 text-[var(--ad-text-muted)] hover:text-red-500 rounded-md transition-colors">
                                                <Trash size={16} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </>
                        )}
                    </div>
                )}
            </div>

            {/* Modal Novo/Editar */}
            <AnimatePresence>
                {isModalOpen && (
                    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
                        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-[var(--ad-surface)] rounded-xl w-full max-w-sm p-6 shadow-xl"
                        >
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-lg font-semibold text-[var(--ad-text)]">{editItem ? 'Editar Despesa' : 'Nova Despesa Fixa'}</h3>
                                <button onClick={() => setIsModalOpen(false)} className="p-1.5 text-[var(--ad-text-muted)] hover:bg-[var(--ad-surface-alt)] rounded-md"><X size={18} /></button>
                            </div>
                            <form onSubmit={handleSave} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Nome da Despesa</label>
                                    <input
                                        type="text" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
                                        placeholder="Ex: Aluguel, Internet, Energia..."
                                        className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-1.5">Valor Mensal (R$)</label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ad-text-muted)] font-medium text-sm">R$</span>
                                        <input
                                            type="number" step="0.01" min="0" value={form.amount}
                                            onChange={e => setForm({ ...form, amount: e.target.value })}
                                            className="w-full pl-9 pr-3 py-2 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-1 focus:ring-[var(--ad-primary)] outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] text-sm tabular-nums"
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="flex gap-3 pt-4 border-t border-[var(--ad-border)]">
                                    <button type="button" onClick={() => setIsModalOpen(false)}
                                        className="flex-1 px-4 py-2 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md hover:bg-[var(--ad-surface-alt)] font-medium transition-colors text-sm">
                                        Cancelar
                                    </button>
                                    <button type="submit" disabled={saving}
                                        className="flex-1 px-4 py-2 text-white bg-[var(--ad-primary)] rounded-md hover:bg-[var(--ad-primary-hover)] font-medium transition-colors disabled:opacity-60 flex items-center justify-center gap-2 text-sm">
                                        <FloppyDisk size={16} />
                                        {saving ? 'Salvando...' : 'Salvar'}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Delete Confirmation Modal */}
            <AnimatePresence>
                {deleteConfirm && (
                    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            transition={{ duration: 0.15 }}
                            className="bg-[var(--ad-surface)] rounded-xl w-full max-w-sm p-6 shadow-xl text-center"
                        >
                            <div className="flex flex-col items-center gap-4 mb-5">
                                <div className="w-12 h-12 bg-red-50 border border-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                                    <WarningCircle size={24} className="text-red-500" />
                                </div>
                                <div>
                                    <h3 className="text-base font-semibold text-[var(--ad-text)] mb-1">Excluir despesa?</h3>
                                    <p className="text-sm text-[var(--ad-text-secondary)]">
                                        Tem certeza que deseja excluir <strong>"{deleteConfirm.name}"</strong>? Esta ação não pode ser desfeita.
                                    </p>
                                </div>
                            </div>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setDeleteConfirm(null)}
                                    disabled={deleting}
                                    className="flex-1 px-4 py-2 text-[var(--ad-text-secondary)] bg-[var(--ad-surface)] border border-[var(--ad-border)] hover:bg-[var(--ad-surface-alt)] rounded-md font-medium transition-colors disabled:opacity-50 text-sm"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={handleDelete}
                                    disabled={deleting}
                                    className="flex-1 px-4 py-2 text-white bg-red-600 hover:bg-red-700 rounded-md font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2 text-sm"
                                >
                                    <Trash size={16} />
                                    {deleting ? 'Excluindo...' : 'Sim, excluir'}
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}

// ─── Labor Tab ────────────────────────────────────────────────────────────────

function LaborTab({ onRefresh }: { onRefresh: () => void }) {
    const toast = useToast();
    const [config, setConfig] = useState<LaborConfig>({ monthly_salary: 0, hours_per_day: 8, days_per_week: 5 });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [salaryInput, setSalaryInput] = useState('');

    useEffect(() => {
        axios.get('/api/costs/labor').then(res => {
            const d = res.data;
            setConfig(d);
            setSalaryInput(String(d.monthly_salary));
        }).catch(() => toast.error('Erro ao carregar mão de obra')).finally(() => setLoading(false));
    }, []);

    const monthlyHours = calcMonthlyHours(config.hours_per_day, config.days_per_week);
    const hourlyRate = monthlyHours > 0 ? Number(config.monthly_salary) / monthlyHours : 0;
    const dailyRate = hourlyRate * Number(config.hours_per_day);
    const weeklyHours = Number(config.hours_per_day) * Number(config.days_per_week);

    const handleSave = async () => {
        setSaving(true);
        try {
            await axios.put('/api/costs/labor', { ...config, monthly_salary: Number(salaryInput) || 0 });
            toast.success('Configuração de mão de obra salva!');
            onRefresh();
        } catch {
            toast.error('Erro ao salvar');
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] p-12 text-center animate-pulse text-[var(--ad-text-muted)]">Carregando...</div>;

    return (
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] p-6">
            <div className="flex items-start gap-4 mb-6">
                <div className="p-2 border border-[var(--ad-border)] bg-[var(--ad-surface-alt)] rounded-md">
                    <ClipboardText size={20} className="text-blue-500" />
                </div>
                <div>
                    <h3 className="text-base font-semibold text-[var(--ad-text)] mb-1">Configuração de Mão de Obra</h3>
                    <p className="text-sm text-[var(--ad-text-secondary)]">Define o valor do seu trabalho e sua disponibilidade mensal</p>
                </div>
            </div>

            {/* Salary Input */}
            <div className="mb-6">
                <label className="block text-sm font-medium text-[var(--ad-text-secondary)] mb-2 flex items-center gap-2">
                    <CurrencyDollar size={16} className="text-blue-500" />
                    Quanto desejo ganhar no mês?
                </label>
                <div className="relative max-w-xs">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--ad-text-muted)] font-medium text-lg">R$</span>
                    <input
                        type="number" step="0.01" min="0"
                        value={salaryInput}
                        onChange={e => { setSalaryInput(e.target.value); setConfig(c => ({ ...c, monthly_salary: Number(e.target.value) })); }}
                        onFocus={e => { if (salaryInput === '0') { setSalaryInput(''); e.target.value = ''; } }}
                        onBlur={() => { if (salaryInput === '' || salaryInput === undefined) { setSalaryInput('0'); setConfig(c => ({ ...c, monthly_salary: 0 })); } }}
                        className="w-full pl-12 pr-4 py-3 text-xl font-bold rounded-lg border border-[var(--ad-border)] focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all text-[var(--ad-text)] bg-[var(--ad-surface-alt)] tabular-nums"
                        placeholder="Ex: 4000,00"
                    />
                </div>
            </div>

            {/* Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 mb-8">
                {/* Hours per day */}
                <div>
                    <div className="flex items-center justify-between mb-3">
                        <label className="text-sm font-medium text-[var(--ad-text-secondary)] flex items-center gap-2">
                            <Clock size={16} className="text-[var(--ad-text-muted)]" />
                            Horas por dia
                        </label>
                        <span className="text-lg font-semibold text-[var(--ad-text)]">{config.hours_per_day}h</span>
                    </div>
                    <input
                        type="range" min="1" max="24" step="0.5"
                        value={config.hours_per_day}
                        onChange={e => setConfig(c => ({ ...c, hours_per_day: Number(e.target.value) }))}
                        className="w-full accent-blue-500"
                    />
                    <div className="flex justify-between text-xs text-[var(--ad-text-muted)] mt-1 font-medium">
                        <span>1h</span><span>24h</span>
                    </div>
                </div>

                {/* Days per week */}
                <div>
                    <div className="flex items-center justify-between mb-3">
                        <label className="text-sm font-medium text-[var(--ad-text-secondary)] flex items-center gap-2">
                            <CalendarBlank size={16} className="text-[var(--ad-text-muted)]" />
                            Dias por semana
                        </label>
                        <span className="text-lg font-semibold text-[var(--ad-text)]">{config.days_per_week} dias</span>
                    </div>
                    <input
                        type="range" min="1" max="7" step="1"
                        value={config.days_per_week}
                        onChange={e => setConfig(c => ({ ...c, days_per_week: Number(e.target.value) }))}
                        className="w-full accent-blue-500"
                    />
                    <div className="flex justify-between text-xs text-[var(--ad-text-muted)] mt-1 font-medium">
                        <span>1 dia</span><span>7 dias</span>
                    </div>
                </div>
            </div>

            {/* Results Panel */}
            <div className="bg-[var(--ad-surface-alt)] rounded-lg border border-[var(--ad-border)] p-5 mb-6">
                <h4 className="flex items-center gap-2 font-semibold text-[var(--ad-text)] mb-4 text-sm">
                    <Calculator size={16} className="text-[var(--ad-text-muted)]" />
                    Resultado dos Cálculos
                </h4>
                <div className="flex flex-col sm:flex-row gap-6 items-start">
                    <div className="flex-1">
                        <p className="text-[10px] text-[var(--ad-text-muted)] font-bold uppercase tracking-wider mb-1">Valor da sua Hora</p>
                        <p className="text-3xl font-bold text-[var(--ad-text)] tabular-nums">{fmtBRL(hourlyRate)}</p>
                        <p className="text-xs text-[var(--ad-text-secondary)] mt-1">Baseado em {monthlyHours}h mensais</p>
                    </div>
                    <div className="flex-1 space-y-3 w-full sm:w-auto">
                        <div className="flex justify-between items-center border-b border-[var(--ad-border-subtle)] pb-2">
                            <span className="text-sm text-[var(--ad-text-secondary)]">Valor do Dia</span>
                            <span className="font-semibold text-[var(--ad-text)] tabular-nums">{fmtBRL(dailyRate)}</span>
                        </div>
                        <div className="flex justify-between items-center border-b border-[var(--ad-border-subtle)] pb-2">
                            <span className="text-sm text-[var(--ad-text-secondary)] flex items-center gap-1">
                                Carga Horária Mensal
                                <span title="horas/dia × dias/semana × 4,33 semanas"><Info size={12} className="text-[var(--ad-text-muted)]" /></span>
                            </span>
                            <span className="font-semibold text-[var(--ad-text)] tabular-nums">{monthlyHours}h</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-sm text-[var(--ad-text-secondary)]">Carga Horária Semanal</span>
                            <span className="font-semibold text-[var(--ad-text)] tabular-nums">{weeklyHours}h</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Actions */}
            <div className="flex justify-end pt-4 border-t border-[var(--ad-border)]">
                <button
                    onClick={handleSave}
                    disabled={saving}
                    className="flex items-center gap-2 bg-[var(--ad-primary)] text-white px-4 py-2 rounded-md hover:bg-[var(--ad-primary-hover)] font-medium transition-colors disabled:opacity-60 text-sm"
                >
                    <FloppyDisk size={16} />
                    {saving ? 'Salvando...' : 'Salvar Configuração'}
                </button>
            </div>
        </div>
    );
}

// ─── Variable Costs Tab ────────────────────────────────────────────────────────

function VariableCostsTab({ onRefresh }: { onRefresh: () => void }) {
    const toast = useToast();
    const [costs, setCosts] = useState<VariableCosts>({ packaging_percent: 0, delivery_percent: 0, payment_fee_percent: 0, others_percent: 0 });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        axios.get('/api/costs/variable').then(res => setCosts(res.data)).catch(() => toast.error('Erro ao carregar custos variáveis')).finally(() => setLoading(false));
    }, []);

    const totalPercent = Number(costs.packaging_percent) + Number(costs.delivery_percent) + Number(costs.payment_fee_percent) + Number(costs.others_percent);
    const onR100 = totalPercent;

    const handleSave = async () => {
        setSaving(true);
        try {
            await axios.put('/api/costs/variable', costs);
            toast.success('Custos variáveis salvos!');
            onRefresh();
        } catch {
            toast.error('Erro ao salvar');
        } finally {
            setSaving(false);
        }
    };

    const fields = [
        { key: 'packaging_percent' as keyof VariableCosts, label: 'Embalagens', icon: Package, desc: 'Caixas, sacos, fitas, etiquetas...' },
        { key: 'delivery_percent' as keyof VariableCosts, label: 'Entrega / Frete', icon: Truck, desc: 'Motoboy, combustível, plataformas...' },
        { key: 'payment_fee_percent' as keyof VariableCosts, label: 'Taxas de Pagamento', icon: CreditCard, desc: 'Maquininha, Pix, cartão de crédito...' },
        { key: 'others_percent' as keyof VariableCosts, label: 'Outros Custos', icon: DotsThree, desc: 'Marketing, plataformas, outros...' },
    ];

    if (loading) return <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] p-12 text-center animate-pulse text-[var(--ad-text-muted)]">Carregando...</div>;

    return (
        <div className="space-y-6">
            {/* Explanation */}
            <div className="bg-[var(--ad-surface-alt)] rounded-lg border border-[var(--ad-border)] p-5 flex items-start gap-4">
                <div className="p-2 bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md flex-shrink-0">
                    <Info size={20} className="text-orange-500" />
                </div>
                <div>
                    <h4 className="font-semibold text-[var(--ad-text)] mb-1 text-sm">O que são Custos Variáveis?</h4>
                    <p className="text-sm text-[var(--ad-text-secondary)]">
                        São percentuais aplicados sobre cada receita/venda. Na precificação, eles compõem o
                        campo <strong>"Margem %"</strong> junto com os lucros. Configure aqui e as
                        novas receitas serão calculadas com base nestes valores.
                    </p>
                </div>
            </div>

            {/* Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fields.map(field => {
                    const Icon = field.icon;
                    const val = Number(costs[field.key]);
                    return (
                        <div key={field.key} className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] p-5">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-8 h-8 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] rounded-md flex items-center justify-center">
                                    <Icon size={16} className="text-orange-500" />
                                </div>
                                <div>
                                    <p className="font-medium text-[var(--ad-text)] text-sm">{field.label}</p>
                                    <p className="text-xs text-[var(--ad-text-muted)]">{field.desc}</p>
                                </div>
                                <span className="ml-auto text-lg font-bold text-[var(--ad-text)] tabular-nums">{val.toFixed(1)}%</span>
                            </div>
                            <input
                                type="range" min="0" max="30" step="0.5"
                                value={val}
                                onChange={e => setCosts(c => ({ ...c, [field.key]: Number(e.target.value) }))}
                                className="w-full accent-orange-500"
                            />
                            <div className="flex justify-between items-center text-xs text-[var(--ad-text-muted)] mt-2 font-medium">
                                <span>0%</span>
                                <input
                                    type="number" step="0.1" min="0" max="100"
                                    value={val}
                                    onChange={e => setCosts(c => ({ ...c, [field.key]: Number(e.target.value) }))}
                                    className="w-16 text-center text-xs border border-[var(--ad-border)] rounded-md px-2 py-1 focus:border-orange-400 outline-none bg-[var(--ad-surface)] text-[var(--ad-text)] tabular-nums"
                                />
                                <span>30%</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Simulation panel */}
            <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] p-6">
                <h4 className="font-semibold text-[var(--ad-text)] mb-4 flex items-center gap-2 text-sm">
                    <Calculator size={16} className="text-[var(--ad-text-muted)]" />
                    Simulação de Impacto
                </h4>
                <div className="flex flex-col sm:flex-row gap-4 items-center">
                    <div className="flex-1 bg-[var(--ad-surface-alt)] border border-[var(--ad-border-subtle)] rounded-lg p-4 text-center">
                        <p className="text-[10px] text-[var(--ad-text-muted)] font-bold uppercase mb-1">Receita com custo base de</p>
                        <p className="text-xl font-bold text-[var(--ad-text)] tabular-nums">R$ 100,00</p>
                    </div>
                    <div className="text-xl text-[var(--ad-text-disabled)] font-light">+</div>
                    <div className="flex-1 bg-orange-50 border border-orange-100 rounded-lg p-4 text-center">
                        <p className="text-[10px] text-orange-600 font-bold uppercase mb-1">Custo variável total ({totalPercent.toFixed(1)}%)</p>
                        <p className="text-xl font-bold text-orange-600 tabular-nums">R$ {onR100.toFixed(2)}</p>
                    </div>
                    <div className="text-xl text-[var(--ad-text-disabled)] font-light">=</div>
                    <div className="flex-1 bg-[var(--ad-surface)] border-2 border-[var(--ad-border)] rounded-lg p-4 text-center">
                        <p className="text-[10px] text-[var(--ad-text)] font-bold uppercase mb-1">Custo Total Real</p>
                        <p className="text-xl font-bold text-[var(--ad-text)] tabular-nums">R$ {(100 + onR100).toFixed(2)}</p>
                    </div>
                </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-[var(--ad-border)]">
                <button
                    onClick={handleSave}
                    disabled={saving}
                    className="flex items-center gap-2 bg-[var(--ad-primary)] text-white px-4 py-2 rounded-md hover:bg-[var(--ad-primary-hover)] font-medium transition-colors disabled:opacity-60 text-sm"
                >
                    <FloppyDisk size={16} />
                    {saving ? 'Salvando...' : 'Salvar Custos Variáveis'}
                </button>
            </div>
        </div>
    );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function Costs() {
    const [activeTab, setActiveTab] = useState<TabId>('fixed');
    const [summary, setSummary] = useState<CostsSummary | null>(null);

    const fetchSummary = useCallback(async () => {
        try {
            const res = await axios.get('/api/costs/summary');
            setSummary(res.data);
        } catch {
            console.error('Error fetching costs summary');
        }
    }, []);

    useEffect(() => { fetchSummary(); }, [fetchSummary]);

    return (
        <div className="space-y-6">
            <PageHeader
                title="Gestão de Custos"
                subtitle="Configure seus custos fixos e variáveis para uma precificação precisa"
            />

            {/* Summary Cards */}
            <SummaryCards summary={summary} />

            {/* Tabs — simple borders, no exaggerated pill */}
            <div className="flex border-b border-[var(--ad-border)] mb-6">
                {TABS.map(tab => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors relative ${isActive ? 'text-[var(--ad-primary)]' : 'text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)] hover:bg-[var(--ad-surface-alt)]'}`}
                        >
                            <Icon size={16} />
                            <span className="hidden sm:inline">{tab.label}</span>
                            {isActive && (
                                <motion.div
                                    layoutId="costs-tab-indicator"
                                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--ad-primary)]"
                                    transition={{ duration: 0.2 }}
                                />
                            )}
                        </button>
                    );
                })}
            </div>

            {/* Tab Content */}
            <div className={activeTab === 'fixed' ? 'animate-fadeIn' : 'hidden'}>
                <FixedCostsTab summary={summary} onRefresh={fetchSummary} />
            </div>
            <div className={activeTab === 'labor' ? 'animate-fadeIn' : 'hidden'}>
                <LaborTab onRefresh={fetchSummary} />
            </div>
            <div className={activeTab === 'variable' ? 'animate-fadeIn' : 'hidden'}>
                <VariableCostsTab onRefresh={fetchSummary} />
            </div>
        </div>
    );
}
