import { useEffect, useState, useTransition, lazy, Suspense } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Calendar,
  Layers,
  User,
  BookOpen,
  ShoppingCart,
  ArrowRight,
  AlertTriangle,
  Trophy,
  Boxes,
  Sparkles,
  Clock,
  CheckCircle2,
  LucideIcon
} from 'lucide-react';
import { CupcakeIcon } from '../components/CupcakeIcon';
import AnimatedLucideIcon, { AnimationType } from '../components/ui/AnimatedIcon';

const ResponsiveContainer = lazy(() => import('recharts').then(m => ({ default: m.ResponsiveContainer })));
const AreaChart = lazy(() => import('recharts').then(m => ({ default: m.AreaChart })));
const Area = lazy(() => import('recharts').then(m => ({ default: m.Area })));
const BarChart = lazy(() => import('recharts').then(m => ({ default: m.BarChart })));
const Bar = lazy(() => import('recharts').then(m => ({ default: m.Bar })));
const XAxis = lazy(() => import('recharts').then(m => ({ default: m.XAxis })));
const YAxis = lazy(() => import('recharts').then(m => ({ default: m.YAxis })));
const CartesianGrid = lazy(() => import('recharts').then(m => ({ default: m.CartesianGrid })));
const Tooltip = lazy(() => import('recharts').then(m => ({ default: m.Tooltip })));

import { format, parseISO } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import { ptBR } from 'date-fns/locale';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatQuantity } from '../utils/format';

interface OnlineOrder {
  id: number;
  customer_name: string;
  total: number;
  status: 'pending' | 'confirmed' | 'preparing' | 'ready' | 'shipped' | 'completed' | 'cancelled';
  created_at: string;
}

interface UpcomingOrder {
  id: number;
  delivery_date: string;
  total_amount: number;
  payment_status: 'paid' | 'pending';
  client_name: string;
}

interface DashboardStats {
  recipes: number;
  ingredients: number;
  clients?: number;
  orders?: number;
  stockValue: number;
  lowStock: number;
  pendingOnline: number;
  activeOnline: number;
  chartData: { name: string; value: number; cost: number }[];
  topProducts: any[];
}

interface ShortcutItem {
  label: string;
  icon: LucideIcon;
  animation: AnimationType;
  path: string;
  badge?: number;
  accentBg: string;
  accentColor: string;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [upcomingOrders, setUpcomingOrders] = useState<UpcomingOrder[]>([]);
  const [activeOnlineOrders, setActiveOnlineOrders] = useState<OnlineOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMounted, setIsMounted] = useState(false);
  const [, startTransition] = useTransition();
  const navigate = useNavigate();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await axios.get('/api/dashboard/stats');
        startTransition(() => {
          setStats(res.data);
        });
      } catch (error) {
        console.error('Erro ao buscar estatísticas:', error);
      } finally {
        setLoading(false);
      }
    };

    const fetchUpcomingOrders = async () => {
      try {
        const res = await axios.get('/api/dashboard/upcoming');
        startTransition(() => {
          setUpcomingOrders(Array.isArray(res.data) ? res.data : []);
        });
      } catch (error) {
        console.error('Erro ao buscar encomendas:', error);
        setUpcomingOrders([]);
      }
    };

    const fetchActiveOnlineOrders = async () => {
      try {
        const res = await axios.get('/api/online-orders');
        startTransition(() => {
          const rawData = res.data?.data || (Array.isArray(res.data) ? res.data : []);
          const active = rawData.filter((o: OnlineOrder) =>
            ['pending', 'confirmed', 'preparing'].includes(o.status)
          );
          setActiveOnlineOrders(active);
        });
      } catch (error) {
        console.error('Erro ao buscar pedidos online:', error);
        setActiveOnlineOrders([]);
      }
    };

    fetchStats();
    fetchUpcomingOrders();
    fetchActiveOnlineOrders();
  }, []);

  const SkeletonMetrics = () => (
    <div className="bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-2xl p-5 animate-pulse shadow-sm">
      <div className="flex items-center gap-6">
        <div className="h-6 bg-[var(--ad-surface-alt)] rounded-xl w-24"></div>
        <div className="h-6 bg-[var(--ad-surface-alt)] rounded-xl w-28"></div>
        <div className="h-6 bg-[var(--ad-surface-alt)] rounded-xl w-32"></div>
        <div className="h-6 bg-[var(--ad-surface-alt)] rounded-xl w-20"></div>
      </div>
    </div>
  );

  const SkeletonOrder = () => (
    <div className="flex items-center justify-between py-3.5 animate-pulse">
      <div className="flex items-center gap-3 flex-1">
        <div className="space-y-2 flex-1">
          <div className="h-4 bg-[var(--ad-surface-alt)] rounded-md w-1/3"></div>
          <div className="h-3 bg-[var(--ad-surface-alt)] rounded-md w-1/4"></div>
        </div>
      </div>
      <div className="w-14 h-5 bg-[var(--ad-surface-alt)] rounded-full"></div>
    </div>
  );

  const shortcuts: ShortcutItem[] = [
    {
      label: 'Pedidos Online',
      icon: ShoppingBag,
      animation: 'tilt',
      path: '/online-orders',
      badge: stats?.pendingOnline,
      accentBg: 'bg-rose-50 text-[var(--ad-primary)]',
      accentColor: 'text-[var(--ad-primary)]'
    },
    {
      label: 'Nova Encomenda',
      icon: Calendar,
      animation: 'wiggle',
      path: '/calendar',
      accentBg: 'bg-amber-50 text-amber-700',
      accentColor: 'text-amber-600'
    },
    {
      label: 'Lotes de Produção',
      icon: Layers,
      animation: 'pulse',
      path: '/production',
      accentBg: 'bg-purple-50 text-purple-700',
      accentColor: 'text-purple-600'
    },
    {
      label: 'Cadastrar Cliente',
      icon: User,
      animation: 'scale',
      path: '/clients',
      accentBg: 'bg-blue-50 text-blue-700',
      accentColor: 'text-blue-600'
    },
    {
      label: 'Fichas & Receitas',
      icon: BookOpen,
      animation: 'wiggle',
      path: '/recipes',
      accentBg: 'bg-emerald-50 text-emerald-700',
      accentColor: 'text-emerald-600'
    },
    {
      label: 'Lista de Compras',
      icon: ShoppingCart,
      animation: 'bounce',
      path: '/shopping-list',
      accentBg: 'bg-orange-50 text-orange-700',
      accentColor: 'text-orange-600'
    },
  ];

  const chartData = stats?.chartData || [
    { name: 'Jan', value: 0, cost: 0 },
    { name: 'Fev', value: 0, cost: 0 },
    { name: 'Mar', value: 0, cost: 0 },
    { name: 'Abr', value: 0, cost: 0 },
    { name: 'Mai', value: 0, cost: 0 },
    { name: 'Jun', value: 0, cost: 0 },
  ];

  const topProducts: any[] = stats?.topProducts || [];

  const onboardingSteps = [
    {
      id: 'ingredients',
      title: '1. Cadastre seus ingredientes',
      desc: 'Coloque o que você compra (farinha, açúcar, chocolate, embalagens) para o sistema calcular o custo certinho.',
      done: (stats?.ingredients || 0) > 0,
      cta: 'Ir para Ingredientes',
      path: '/ingredients',
    },
    {
      id: 'recipes',
      title: '2. Monte uma receita e veja o preço',
      desc: 'Escolha os ingredientes usados e descubra na hora quanto custa fazer e por quanto vender.',
      done: (stats?.recipes || 0) > 0,
      cta: 'Ir para Receitas',
      path: '/recipes',
    },
    {
      id: 'clients',
      title: '3. Cadastre uma cliente',
      desc: 'Salve o nome e o WhatsApp da sua cliente para acompanhar pedidos e entregas.',
      done: (stats?.clients || 0) > 0,
      cta: 'Ir para Clientes',
      path: '/clients',
    },
    {
      id: 'orders',
      title: '4. Crie sua primeira encomenda',
      desc: 'Agende a entrega, combine o sinal (entrada) e controle tudo sem esquecer nenhuma data.',
      done: (stats?.orders || 0) > 0,
      cta: 'Criar Encomenda',
      path: '/calendar',
    },
  ];
  const completedOnboardingCount = onboardingSteps.filter(s => s.done).length;
  const showOnboarding = !loading && !!stats && completedOnboardingCount < onboardingSteps.length;
  const hasRecipes = (stats?.recipes || 0) > 0;

  return (
    <div className="space-y-6">
      {/* Header Aconchegante */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ad-text)] tracking-tight">
            Visão Geral
          </h2>
          <p className="text-sm text-[var(--ad-text-secondary)] mt-0.5">
            {formatInTimeZone(new Date(), 'America/Sao_Paulo', "EEEE, d 'de' MMMM", { locale: ptBR })}
          </p>
        </div>
        {!loading && (
          <Link
            to={hasRecipes ? '/calendar' : '/ingredients'}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--ad-primary)] hover:bg-[var(--ad-primary-hover)] text-white font-semibold text-sm shadow-sm transition-colors self-start sm:self-auto"
          >
            {hasRecipes ? <Calendar size={16} /> : <Boxes size={16} />}
            {hasRecipes ? 'Nova Encomenda' : 'Cadastrar ingredientes'}
            <ArrowRight size={15} />
          </Link>
        )}
      </div>

      {/* Checklist Primeiros Passos (some automaticamente ao completar tudo) */}
      {showOnboarding && (
        <div className="bg-[var(--ad-surface)] border-2 border-rose-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-600">
                <Sparkles size={14} /> Primeiros Passos
              </span>
              <h3 className="text-lg font-bold text-[var(--ad-text)] mt-0.5">
                Vamos deixar sua cozinha pronta em 4 passos simples
              </h3>
            </div>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 self-start sm:self-auto">
              {completedOnboardingCount} de {onboardingSteps.length} concluídos
            </span>
          </div>

          <div className="w-full h-2 bg-rose-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--ad-primary)] transition-all duration-500 rounded-full"
              style={{ width: `${(completedOnboardingCount / onboardingSteps.length) * 100}%` }}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {onboardingSteps.map((step) => (
              <div
                key={step.id}
                className={`flex flex-col justify-between gap-3 p-4 rounded-xl border transition-all ${
                  step.done
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-[var(--ad-surface-alt)] border-[var(--ad-border)]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${
                    step.done ? 'bg-emerald-500 text-white' : 'bg-white border-2 border-rose-300 text-rose-500'
                  }`}>
                    {step.done ? <CheckCircle2 size={15} /> : <span className="w-2 h-2 rounded-full bg-rose-400" />}
                  </div>
                  <div>
                    <p className={`text-sm font-bold ${step.done ? 'text-emerald-800 line-through' : 'text-[var(--ad-text)]'}`}>
                      {step.title}
                    </p>
                    <p className="text-xs text-[var(--ad-text-secondary)] mt-0.5 leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                </div>
                {!step.done && (
                  <Link
                    to={step.path}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--ad-primary)] hover:bg-[var(--ad-primary-hover)] text-white text-xs font-semibold transition-colors self-start"
                  >
                    {step.cta} <ArrowRight size={14} />
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Métricas Principais com Estilo Aconchegante */}
      {loading ? (
        <SkeletonMetrics />
      ) : (
        <div data-tour="dashboard-stats" className="bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-2xl p-5 shadow-[0_2px_12px_rgba(40,25,15,0.03)]">
          <div className="flex flex-wrap items-center gap-x-6 sm:gap-x-10 gap-y-4">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold text-[var(--ad-text)] tabular-nums">
                {stats?.recipes || 0}
              </span>
              <span className="text-xs sm:text-sm text-[var(--ad-text-secondary)] font-medium">receitas cadastradas</span>
            </div>

            <div className="hidden sm:block w-px h-7 bg-[var(--ad-border-subtle)]"></div>

            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold text-[var(--ad-text)] tabular-nums">
                {stats?.ingredients || 0}
              </span>
              <span className="text-xs sm:text-sm text-[var(--ad-text-secondary)] font-medium">insumos ativos</span>
            </div>

            <div className="hidden sm:block w-px h-7 bg-[var(--ad-border-subtle)]"></div>

            <div className="flex items-baseline gap-2">
              <span
                className="text-2xl sm:text-3xl font-bold text-[var(--ad-text)] tabular-nums"
                title={formatCurrency(stats?.stockValue)}
              >
                {formatCurrency(stats?.stockValue)}
              </span>
              <span className="text-xs sm:text-sm text-[var(--ad-text-secondary)] font-medium">em estoque</span>
            </div>

            {(stats?.lowStock || 0) > 0 && (
              <>
                <div className="hidden sm:block w-px h-7 bg-[var(--ad-border-subtle)]"></div>
                <Link
                  to="/ingredients"
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200/60 hover:bg-amber-100/70 transition-colors shadow-xs"
                >
                  <AnimatedLucideIcon icon={AlertTriangle} animation="wiggle" size={16} className="text-amber-600" />
                  <span className="text-xs sm:text-sm font-semibold tabular-nums">
                    {stats?.lowStock} em estoque crítico
                  </span>
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      {/* Atalhos de Acesso Rápido com Ícones Lucide Animados */}
      <div>
        <h3 className="text-sm font-bold text-[var(--ad-text)] uppercase tracking-wider mb-3">
          Ações Rápidas do Ateliê
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {shortcuts.map((shortcut, i) => (
            <Link
              key={i}
              to={shortcut.path}
              className="flex flex-col items-center justify-center gap-2 p-3.5 bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-2xl text-center group hover:border-[var(--ad-primary)]/40 hover:bg-[var(--ad-surface-alt)] hover:shadow-md transition-all relative select-none"
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 shadow-xs ${shortcut.accentBg}`}>
                <AnimatedLucideIcon
                  icon={shortcut.icon}
                  animation={shortcut.animation}
                  size={20}
                  className={shortcut.accentColor}
                />
              </div>
              <span className="text-xs font-semibold text-[var(--ad-text)] tracking-tight">
                {shortcut.label}
              </span>
              {Boolean(shortcut.badge && shortcut.badge > 0) && (
                <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full bg-[var(--ad-primary)] text-white text-[9px] font-bold shadow-xs">
                  {shortcut.badge}
                </span>
              )}
            </Link>
          ))}
        </div>
      </div>

      {/* Agenda & Pedidos Online — Lado a Lado */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Agendamentos */}
        <div className="bg-[var(--ad-surface)] rounded-2xl border border-[var(--ad-border)] p-6 flex flex-col shadow-[0_2px_12px_rgba(40,25,15,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-[var(--ad-text)] flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-rose-50 flex items-center justify-center text-[var(--ad-primary)]">
                <AnimatedLucideIcon icon={Calendar} animation="wiggle" size={17} />
              </div>
              Próximos Agendamentos
            </h3>
            <Link
              to="/calendar"
              className="text-[var(--ad-primary)] text-xs font-semibold hover:text-[var(--ad-primary-hover)] flex items-center gap-1 transition-colors"
            >
              Ver agenda completa <ArrowRight size={13} />
            </Link>
          </div>

          <div className="flex-1">
            {loading ? (
              <div className="space-y-1 divide-y divide-[var(--ad-border-subtle)]">
                <SkeletonOrder />
                <SkeletonOrder />
              </div>
            ) : upcomingOrders.length === 0 ? (
              <div className="text-center py-10 bg-[var(--ad-surface-alt)] rounded-2xl">
                <Calendar size={32} className="mx-auto text-[var(--ad-text-disabled)] mb-2" />
                <p className="text-sm font-medium text-[var(--ad-text-muted)]">Nenhuma encomenda para os próximos dias</p>
                <p className="text-xs text-[var(--ad-text-disabled)] mt-0.5">Cadastre uma nova encomenda pela Agenda</p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--ad-border-subtle)]">
                {upcomingOrders.map((order) => {
                  const deliveryDate = parseISO(order.delivery_date);
                  const orderDateStr = formatInTimeZone(deliveryDate, 'America/Sao_Paulo', 'yyyy-MM-dd');
                  const todayStr = formatInTimeZone(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
                  const tomorrowStr = formatInTimeZone(new Date(Date.now() + 86400000), 'America/Sao_Paulo', 'yyyy-MM-dd');

                  const isToday = orderDateStr === todayStr;
                  const isTomorrow = orderDateStr === tomorrowStr;

                  let dateLabel = formatInTimeZone(deliveryDate, 'America/Sao_Paulo', "dd 'de' MMMM", { locale: ptBR });
                  if (isToday) dateLabel = 'Hoje';
                  if (isTomorrow) dateLabel = 'Amanhã';

                  return (
                    <div
                      key={order.id}
                      onClick={() => navigate('/calendar')}
                      className="flex items-center justify-between py-3.5 hover:bg-[var(--ad-surface-alt)] -mx-3 px-3 rounded-xl cursor-pointer transition-colors"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-[var(--ad-text)]">
                          {order.client_name?.split(' ').slice(0, 2).join(' ')}
                        </p>
                        <p className="text-xs text-[var(--ad-text-secondary)] mt-0.5">
                          <span className={isToday ? 'text-[var(--ad-primary)] font-semibold' : ''}>{dateLabel}</span> · <span className="tabular-nums font-medium">{formatCurrency(order.total_amount)}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${order.payment_status === 'paid'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                          {order.payment_status === 'paid' ? 'Pago' : 'Pendente'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Pedidos Online */}
        <div className="bg-[var(--ad-surface)] rounded-2xl border border-[var(--ad-border)] p-6 flex flex-col shadow-[0_2px_12px_rgba(40,25,15,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
                <AnimatedLucideIcon icon={ShoppingBag} animation="tilt" size={17} />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--ad-text)]">
                  Pedidos da Vitrine Online
                </h3>
                {activeOnlineOrders.length > 0 && (
                  <p className="text-xs text-[var(--ad-text-muted)] mt-0.5 font-medium">{activeOnlineOrders.length} em andamento</p>
                )}
              </div>
            </div>
            <Link
              to="/online-orders"
              className="text-emerald-600 text-xs font-semibold hover:text-emerald-700 flex items-center gap-1 transition-colors"
            >
              Ver vitrine <ArrowRight size={13} />
            </Link>
          </div>

          <div className="flex-1">
            {loading ? (
              <div className="space-y-1 divide-y divide-[var(--ad-border-subtle)]">
                <SkeletonOrder />
                <SkeletonOrder />
              </div>
            ) : activeOnlineOrders.length === 0 ? (
              <div className="text-center py-10 bg-[var(--ad-surface-alt)] rounded-2xl">
                <ShoppingBag size={32} className="mx-auto text-[var(--ad-text-disabled)] mb-2" />
                <p className="text-sm font-medium text-[var(--ad-text-muted)]">Nenhum pedido online em aberto no momento</p>
                <p className="text-xs text-[var(--ad-text-disabled)] mt-0.5">Novos pedidos feitos pelo seu cardápio entrarão aqui</p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--ad-border-subtle)]">
                {activeOnlineOrders.map((order) => (
                  <div
                    key={order.id}
                    onClick={() => navigate('/online-orders')}
                    className="flex items-center justify-between py-3.5 hover:bg-[var(--ad-surface-alt)] -mx-3 px-3 rounded-xl cursor-pointer transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-[var(--ad-text)]">{order.customer_name?.split(' ')[0]}</p>
                      <p className="text-xs text-[var(--ad-text-secondary)] mt-0.5 font-medium">
                        {format(parseISO(order.created_at), 'HH:mm')} · <span className="tabular-nums">{formatCurrency(order.total)}</span>
                      </p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${order.status === 'pending' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                      order.status === 'preparing' ? 'bg-purple-50 text-purple-700 border-purple-200' :
                        order.status === 'ready' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                          'bg-blue-50 text-blue-700 border-blue-200'
                      }`}>
                      {order.status === 'pending' ? 'Novo' :
                        order.status === 'preparing' ? 'Em Preparo' :
                          order.status === 'ready' ? 'Pronto' : 'Aprovado'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Gráficos de Evolução & Rentabilidade — Cores Aconchegantes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[var(--ad-surface)] p-6 rounded-2xl border border-[var(--ad-border)] shadow-[0_2px_12px_rgba(40,25,15,0.03)]">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-bold text-[var(--ad-text)]">Evolução de Custos</h3>
              <p className="text-xs text-[var(--ad-text-muted)] mt-0.5 font-medium">Comportamento dos custos ao longo dos meses</p>
            </div>
            <button
              onClick={() => navigate('/reports')}
              className="text-[var(--ad-primary)] text-xs font-semibold hover:text-[var(--ad-primary-hover)] flex items-center gap-1 transition-colors"
            >
              Relatório detalhado <ArrowRight size={13} />
            </button>
          </div>
          {(!chartData || chartData.length === 0 || chartData.every(d => d.value === 0)) ? (
            <div className="h-64 flex items-center justify-center bg-[var(--ad-surface-alt)] rounded-2xl">
              <div className="text-center">
                <Boxes size={36} className="mx-auto mb-2 text-[var(--ad-text-disabled)]" />
                <p className="text-sm font-medium text-[var(--ad-text-muted)]">Cadastre receitas e registre encomendas</p>
                <p className="text-xs text-[var(--ad-text-disabled)] mt-0.5">para acompanhar a evolução dos custos</p>
              </div>
            </div>
          ) : (
            <div className="h-64 w-full">
              {isMounted && (
                <Suspense fallback={<div className="w-full h-full bg-[var(--ad-surface-alt)] animate-pulse rounded-2xl" />}>
                  <ResponsiveContainer width="100%" height={256}>
                    <AreaChart data={chartData}>
                      <defs>
                        <linearGradient id="warmBerryGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#FF70A0" stopOpacity={0.2} />
                          <stop offset="95%" stopColor="#FF70A0" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--ad-border-subtle)" vertical={false} />
                      <XAxis dataKey="name" stroke="var(--ad-text-muted)" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke="var(--ad-text-muted)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(val) => `R$${val}`} />
                      <Tooltip
                        formatter={(val: number) => [formatCurrency(val), 'Valor']}
                        contentStyle={{ borderRadius: '14px', border: '1px solid var(--ad-border)', backgroundColor: '#FFFFFF', boxShadow: '0 8px 20px rgba(40,25,15,0.08)', fontSize: '12px', fontWeight: 600 }}
                      />
                      <Area type="monotone" dataKey="value" name="Valor" stroke="#FF70A0" strokeWidth={2.5} fillOpacity={1} fill="url(#warmBerryGradient)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </Suspense>
              )}
            </div>
          )}
        </div>

        <div className="bg-[var(--ad-surface)] p-6 rounded-2xl border border-[var(--ad-border)] shadow-[0_2px_12px_rgba(40,25,15,0.03)]">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-bold text-[var(--ad-text)]">Rentabilidade</h3>
              <p className="text-xs text-[var(--ad-text-muted)] mt-0.5 font-medium">Comparativo entre custos e faturamento</p>
            </div>
            <button
              onClick={() => navigate('/reports')}
              className="text-[var(--ad-primary)] text-xs font-semibold hover:text-[var(--ad-primary-hover)] flex items-center gap-1 transition-colors"
            >
              Ver mais <ArrowRight size={13} />
            </button>
          </div>
          {chartData.every(d => d.value === 0 && d.cost === 0) ? (
            <div className="h-64 flex items-center justify-center bg-[var(--ad-surface-alt)] rounded-2xl">
              <div className="text-center">
                <CupcakeIcon size={36} className="mx-auto mb-2 text-[var(--ad-text-disabled)]" />
                <p className="text-sm font-medium text-[var(--ad-text-muted)]">Registre encomendas para visualizar</p>
                <p className="text-xs text-[var(--ad-text-disabled)] mt-0.5">a rentabilidade do seu negócio</p>
              </div>
            </div>
          ) : (
            <div className="h-64 w-full">
              {isMounted && (
                <Suspense fallback={<div className="w-full h-full bg-[var(--ad-surface-alt)] animate-pulse rounded-2xl" />}>
                  <ResponsiveContainer width="100%" height={256}>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--ad-border-subtle)" vertical={false} />
                      <XAxis dataKey="name" stroke="var(--ad-text-muted)" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke="var(--ad-text-muted)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(val) => `R$${val}`} />
                      <Tooltip
                        formatter={(val: number) => formatCurrency(val)}
                        cursor={{ fill: 'var(--ad-surface-alt)' }}
                        contentStyle={{ borderRadius: '14px', border: '1px solid var(--ad-border)', backgroundColor: '#FFFFFF', boxShadow: '0 8px 20px rgba(40,25,15,0.08)', fontSize: '12px', fontWeight: 600 }}
                      />
                      <Bar dataKey="cost" fill="#D97706" radius={[4, 4, 0, 0]} stackId="a" name="Custos" />
                      <Bar dataKey="value" fill="#FF70A0" radius={[4, 4, 0, 0]} stackId="a" name="Receita" />
                    </BarChart>
                  </ResponsiveContainer>
                </Suspense>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Top Produtos Artesanais Mais Vendidos */}
      <div className="bg-[var(--ad-surface)] p-6 rounded-2xl border border-[var(--ad-border)] shadow-[0_2px_12px_rgba(40,25,15,0.03)]">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <AnimatedLucideIcon icon={Trophy} animation="bounce" size={17} />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--ad-text)]">
                Doces & Bolos Campeões de Venda
              </h3>
              <p className="text-xs text-[var(--ad-text-muted)] mt-0.5 font-medium">Os queridinhos dos seus clientes</p>
            </div>
          </div>
          <Link
            to="/calendar"
            className="text-[var(--ad-primary)] text-xs font-semibold hover:text-[var(--ad-primary-hover)] flex items-center gap-1 transition-colors"
          >
            Ver encomendas <ArrowRight size={13} />
          </Link>
        </div>

        {topProducts.length === 0 ? (
          <div className="text-center py-10 bg-[var(--ad-surface-alt)] rounded-2xl">
            <Trophy size={32} className="mx-auto text-[var(--ad-text-disabled)] mb-2" />
            <p className="text-sm font-medium text-[var(--ad-text-muted)]">Registre encomendas na agenda para ver</p>
            <p className="text-xs text-[var(--ad-text-disabled)] mt-0.5">quais são os seus produtos de maior sucesso</p>
          </div>
        ) : (
          <div className="space-y-4">
            {topProducts.map((product: any, i: number) => {
              const maxQty = Number(topProducts[0]?.total_qty) || 1;
              const percentage = Math.round((Number(product.total_qty) / maxQty) * 100);
              return (
                <div key={i} className="flex items-center gap-4">
                  <span className="text-xs font-bold text-[var(--ad-text-muted)] w-5 text-right tabular-nums">
                    {i + 1}.
                  </span>
                  <div className="flex-1">
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="font-semibold text-sm text-[var(--ad-text)]">{product.name}</span>
                      <span className="text-xs text-[var(--ad-text-secondary)] font-medium tabular-nums">
                        {formatQuantity(product.total_qty)} un · {formatCurrency(product.total_revenue)}
                      </span>
                    </div>
                    <div className="h-2 bg-[var(--ad-surface-alt)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-rose-400 to-[var(--ad-primary)] rounded-full transition-all duration-700"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
