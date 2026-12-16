import { ReactNode, useState, useEffect, startTransition } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import {
  Home,
  Calendar,
  ShoppingBag,
  ChefHat,
  Layers,
  ShoppingCart,
  Boxes,
  Scale,
  BookOpen,
  Wheat,
  BadgeDollarSign,
  Calculator,
  Sparkles,
  Store,
  UtensilsCrossed,
  TicketPercent,
  Users,
  CircleDollarSign,
  TrendingUp,
  Link2,
  FileText,
  Settings,
  Tag,
  GraduationCap,
  HeartHandshake,
  User as UserIcon,
  ShieldCheck,
  LogOut,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeft,
  Plus,
  LucideIcon
} from 'lucide-react';
import { clsx } from 'clsx';
import { motion, AnimatePresence } from 'framer-motion';
import UpdateNotification from './UpdateNotification';
import SystemTour from './SystemTour';
import { CupcakeIcon } from './CupcakeIcon';
import NotificationCenter from './NotificationCenter';
import { useRealtime } from '../hooks/useRealtime';
import AnimatedLucideIcon, { AnimationType } from './ui/AnimatedIcon';
import { resolveSavedMenuOrder } from '../shared/menuConfig';

const currentVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

interface NavItem {
  icon: LucideIcon;
  animation?: AnimationType;
  label: string;
  path?: string;
  onClick?: () => void;
  children?: NavItem[];
  proOnly?: boolean;
}

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    const saved = localStorage.getItem('sidebar-collapsed');
    return saved === 'true';
  });
  const [expandedMenus, setExpandedMenus] = useState<string[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [, setMenuOrderUpdate] = useState(0);

  useEffect(() => {
    const handleMenuOrderChange = () => {
      setMenuOrderUpdate(prev => prev + 1);
    };
    window.addEventListener('menu-order-updated', handleMenuOrderChange);
    return () => window.removeEventListener('menu-order-updated', handleMenuOrderChange);
  }, []);

  useEffect(() => {
    localStorage.setItem('sidebar-collapsed', isCollapsed.toString());
  }, [isCollapsed]);

  // Função para pegar iniciais (primeira letra do nome + primeira letra do sobrenome)
  const getInitials = (name: string) => {
    const parts = name.trim().split(' ');
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  };

  // Buscar contador de pedidos pendentes em tempo real via SSE
  const fetchPendingCount = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get('/api/online-orders/pending-count', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setPendingOrdersCount(response.data.count);
    } catch {
      // silently ignore
    }
  };

  useRealtime({
    order_created: () => fetchPendingCount(),
    order_updated: () => fetchPendingCount()
  });

  useEffect(() => {
    const initialDelay = setTimeout(fetchPendingCount, 2000);
    return () => clearTimeout(initialDelay);
  }, []);

  // Escutar eventos do Tour para abrir/fechar menu no mobile
  useEffect(() => {
    const handleToggleMenu = (e: any) => {
      if (isMobileMenuOpen !== e.detail.open) {
        setIsMobileMenuOpen(e.detail.open);
      }
    };
    window.addEventListener('app-tour-mobile-menu', handleToggleMenu);
    return () => window.removeEventListener('app-tour-mobile-menu', handleToggleMenu);
  }, [isMobileMenuOpen]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    await new Promise(resolve => setTimeout(resolve, 300));
    logout();
    navigate('/login');
  };

  const toggleMenu = (label: string) => {
    setExpandedMenus(prev =>
      prev.includes(label)
        ? prev.filter(item => item !== label)
        : [...prev, label]
    );
  };

  let navItems: NavItem[] = [
    // 1. Início
    { icon: Home, animation: 'bounce', label: 'Início', path: '/' },

    // 2. Custos e Preços (Precificação — primeiro passo da confeiteira)
    {
      icon: Scale,
      animation: 'tilt',
      label: 'Custos e Preços',
      children: [
        { icon: Wheat, animation: 'float', label: 'Ingredientes', path: '/ingredients' },
        { icon: BookOpen, animation: 'wiggle', label: 'Receitas e Preços', path: '/recipes' },
        { icon: BadgeDollarSign, animation: 'bounce', label: 'Meus Custos Fixos', path: '/costs' },
        { icon: Calculator, animation: 'pulse', label: 'Calculadora de Festa', path: '/calculator' },
        { icon: Sparkles, animation: 'spin', label: 'Chefe IA (ajuda com receitas)', path: '/ai-chef', proOnly: true },
      ]
    },

    // 3. Agenda de Encomendas & Pedidos Online
    { icon: Calendar, animation: 'wiggle', label: 'Agenda de Encomendas', path: '/calendar' },
    { icon: ShoppingBag, animation: 'tilt', label: 'Pedidos Online', path: '/online-orders', proOnly: true },

    // 4. Produção do Dia
    {
      icon: ChefHat,
      animation: 'tilt',
      label: 'Produção do Dia',
      children: [
        { icon: Layers, animation: 'pulse', label: 'O que produzir hoje', path: '/production' },
        { icon: ShoppingCart, animation: 'bounce', label: 'Lista de Compras', path: '/shopping-list' },
        { icon: Boxes, animation: 'float', label: 'Estoque', path: '/stock' },
      ]
    },

    // 5. Minha Vitrine
    {
      icon: Store,
      animation: 'bounce',
      label: 'Minha Vitrine',
      children: [
        { icon: UtensilsCrossed, animation: 'tilt', label: 'Meu Cardápio', path: '/menu-builder' },
        { icon: TicketPercent, animation: 'swing', label: 'Cupons de Desconto', path: '/coupons' },
        { icon: Users, animation: 'scale', label: 'Clientes', path: '/clients' },
      ]
    },

    // 6. Meu Dinheiro
    {
      icon: CircleDollarSign,
      animation: 'float',
      label: 'Meu Dinheiro',
      children: [
        { icon: TrendingUp, animation: 'float', label: 'Financeiro', path: '/financial' },
        { icon: Link2, animation: 'tilt', label: 'Cobrar Cliente (link Pix)', path: '/payment-links' },
        { icon: FileText, animation: 'wiggle', label: 'Relatórios', path: '/reports' },
      ]
    },

    // 7. Comunidade, Ajuda, Ajustes e Perfil
    { icon: HeartHandshake, animation: 'pulse', label: 'Comunidade', path: '/community' },
    {
      icon: GraduationCap,
      animation: 'tilt',
      label: 'Ajuda',
      children: [
        { icon: GraduationCap, animation: 'tilt', label: 'Aulas e Dicas', path: '/training' },
      ]
    },
    {
      icon: Settings,
      animation: 'spin',
      label: 'Ajustes',
      children: [
        { icon: Store, animation: 'bounce', label: 'Dados da Loja e Entrega', path: '/store-settings' },
        { icon: Settings, animation: 'spin', label: 'Sistema e Integrações', path: '/settings' },
        { icon: Tag, animation: 'swing', label: 'Categorias', path: '/categories' },
      ]
    },
    { icon: UserIcon, animation: 'float', label: 'Meu Perfil', path: '/profile' },
  ];

  // Reordenar os itens de acordo com o localStorage (preservando personalizações e migrando nomes legados)
  if (user?.id) {
    const savedOrder = resolveSavedMenuOrder(user.id);
    navItems.sort((a, b) => {
      const indexA = savedOrder.indexOf(a.label);
      const indexB = savedOrder.indexOf(b.label);
      if (indexA === -1 && indexB === -1) return 0;
      if (indexA === -1) return 1;
      if (indexB === -1) return -1;
      return indexA - indexB;
    });
  }

  if (user?.is_admin) {
    navItems = [{ icon: ShieldCheck, animation: 'scale', label: 'Painel Admin', path: '/admin' }];
  }

  const getTourId = (label: string) => {
    if (label === 'Início') return 'nav-inicio';
    if (label === 'Custos e Preços') return 'nav-precificacao';
    if (label === 'Calculadora de Festa') return 'nav-calculator';
    if (label === 'Produção do Dia') return 'nav-producao';
    if (label === 'Agenda de Encomendas') return 'nav-agenda';
    if (label === 'Meu Dinheiro') return 'nav-financeiro';
    if (label === 'Relatórios') return 'nav-relatorios';
    if (label === 'Minha Vitrine') return 'nav-loja';
    if (label === 'Ajustes') return 'nav-settings';
    if (label === 'Ajuda') return 'nav-treinamento';
    if (label === 'Comunidade') return 'nav-comunidade';
    if (label === 'Meu Perfil') return 'nav-perfil';
    return undefined;
  };

  const isPathActive = (path: string | undefined): boolean => {
    if (!path) return false;
    return location.pathname === path;
  };

  const hasActiveChild = (item: NavItem): boolean => {
    if (item.children) {
      return item.children.some(child => isPathActive(child.path));
    }
    return false;
  };

  const renderNavItem = (item: NavItem, isChild: boolean = false) => {
    const IconComponent = item.icon;
    const animation = item.animation || 'float';
    const isActive = isPathActive(item.path);
    const hasChildren = !!item.children;
    const isExpanded = expandedMenus.includes(item.label);
    const hasActiveChildren = hasActiveChild(item);
    const showBadge = item.label === 'Pedidos Online' && pendingOrdersCount > 0;

    if (hasChildren) {
      return (
        <div key={item.label} className="my-0.5">
          <button
            onClick={() => !isCollapsed && toggleMenu(item.label)}
            data-tour={getTourId(item.label)}
            title={isCollapsed ? item.label : undefined}
            className={clsx(
              'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[14px] leading-snug font-medium transition-all group select-none',
              hasActiveChildren
                ? 'bg-[var(--ad-primary-light)] text-[var(--ad-primary)] font-semibold shadow-[0_2px_8px_rgba(255,112,160,0.12)]'
                : 'text-[var(--ad-text-secondary)] hover:bg-[var(--ad-surface-alt)] hover:text-[var(--ad-text)]',
              isCollapsed && 'justify-center px-0'
            )}
          >
            <AnimatedLucideIcon
              icon={IconComponent}
              animation={animation}
              size={19}
              strokeWidth={hasActiveChildren ? 2.3 : 1.9}
              isActive={hasActiveChildren}
              className={clsx(
                'flex-shrink-0 transition-colors',
                hasActiveChildren ? 'text-[var(--ad-primary)]' : 'text-[var(--ad-text-muted)] group-hover:text-[var(--ad-text-secondary)]'
              )}
            />
            {!isCollapsed && (
              <>
                <span className="text-left flex-1 tracking-[-0.01em] whitespace-normal">{item.label}</span>
                <div className="ml-auto text-[var(--ad-text-muted)] group-hover:text-[var(--ad-text-secondary)] transition-transform duration-200">
                  {isExpanded ? (
                    <ChevronDown size={15} strokeWidth={2.2} className={hasActiveChildren ? 'text-[var(--ad-primary)]' : ''} />
                  ) : (
                    <ChevronRight size={15} strokeWidth={2.2} className={hasActiveChildren ? 'text-[var(--ad-primary)]' : ''} />
                  )}
                </div>
              </>
            )}
          </button>

          <AnimatePresence>
            {isExpanded && !isCollapsed && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="overflow-hidden"
              >
                <div className="ml-4 mt-1 space-y-0.5 border-l-2 border-[var(--ad-border-subtle)] pl-2.5 py-0.5">
                  {item.children!.map(child => renderNavItem(child, true))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      );
    }

    return (
      <Link
        key={item.path}
        to={item.path!}
        data-tour={getTourId(item.label)}
        title={isCollapsed ? item.label : undefined}
        className={clsx(
          'flex items-center gap-3 px-3 py-2.5 rounded-xl text-[14px] leading-snug transition-all group relative my-0.5 select-none',
          isChild ? 'py-2 text-[13.5px]' : '',
          isActive
            ? 'bg-[var(--ad-primary-light)] text-[var(--ad-primary)] font-semibold shadow-[0_2px_8px_rgba(255,112,160,0.12)]'
            : 'text-[var(--ad-text-secondary)] hover:bg-[var(--ad-surface-alt)] hover:text-[var(--ad-text)] font-normal',
          isCollapsed && !isChild && 'justify-center px-0',
          isCollapsed && isChild && 'hidden'
        )}
      >
        {isActive && !isChild && (
          <motion.div
            layoutId="activeTabIndicator"
            className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-[var(--ad-primary)]"
            transition={{ type: 'spring', stiffness: 350, damping: 25 }}
          />
        )}
        <AnimatedLucideIcon
          icon={IconComponent}
          animation={animation}
          size={isChild ? 17 : 19}
          strokeWidth={isActive ? 2.3 : 1.9}
          isActive={isActive}
          className={clsx(
            'flex-shrink-0 transition-colors',
            isActive ? 'text-[var(--ad-primary)]' : 'text-[var(--ad-text-muted)] group-hover:text-[var(--ad-text-secondary)]'
          )}
        />
        {!isCollapsed && (
          <span className="flex-1 text-left tracking-[-0.01em] whitespace-normal">{item.label}</span>
        )}
        {!isCollapsed && item.proOnly && !user?.is_pro && (
          <span className="ml-auto flex-shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-rose-100 text-rose-700 border border-rose-200">
            PRO
          </span>
        )}
        {showBadge && (
          <span className={clsx(
            "bg-[var(--ad-primary)] text-white text-[10px] font-semibold rounded-full flex items-center justify-center shadow-sm",
            isCollapsed ? "absolute top-1.5 right-1.5 w-4 h-4 text-[9px]" : "ml-auto px-1.5 py-0.5 min-w-[20px] h-5"
          )}>
            {pendingOrdersCount > 9 ? '9+' : pendingOrdersCount}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--ad-bg)] flex flex-col md:flex-row font-sans text-[var(--ad-text)] selection:bg-rose-100 selection:text-rose-900">
      {/* Sidebar Desktop */}
      <aside className={clsx(
        "hidden md:flex flex-col bg-[var(--ad-surface)] border-r border-[var(--ad-border)] z-20 md:sticky md:top-0 md:h-screen transition-all duration-300 ease-in-out shadow-[1px_0_10px_rgba(40,25,15,0.02)]",
        isCollapsed ? "w-20" : "w-72"
      )}>
        <div className={clsx("p-5 shrink-0 flex flex-col gap-4 border-b border-[var(--ad-border-subtle)]", isCollapsed && "items-center !p-3")}>
          <div className="flex items-center justify-between w-full">
            <Link to="/" className="flex items-center gap-3 flex-1 min-w-0 group">
              {isCollapsed ? (
                <div className="w-10 h-10 bg-[var(--ad-primary-light)] border border-[var(--ad-primary-muted)] rounded-2xl flex items-center justify-center text-[var(--ad-primary)] flex-shrink-0 shadow-sm transition-transform group-hover:scale-105">
                  <CupcakeIcon size={24} />
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-[var(--ad-primary-light)] border border-[var(--ad-primary-muted)] rounded-2xl flex items-center justify-center text-[var(--ad-primary)] flex-shrink-0 shadow-sm transition-transform group-hover:scale-105">
                    <CupcakeIcon size={24} />
                  </div>
                  <div className="flex flex-col">
                    <h1 className="text-xl font-bold text-[var(--ad-text)] tracking-tight leading-none flex items-center gap-0.5">
                      App<span className="text-[var(--ad-primary)]">Della</span>
                    </h1>
                    <span className="text-[10px] text-[var(--ad-text-muted)] font-medium tracking-wide uppercase mt-1">Confeitaria Artesanal</span>
                  </div>
                </div>
              )}
            </Link>
          </div>
        </div>

        <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto py-3 custom-scrollbar">
          {navItems.map((item) => renderNavItem(item))}
        </nav>

        <div className={clsx("p-3 m-3 bg-[var(--ad-surface-alt)] rounded-2xl border border-[var(--ad-border-subtle)] shrink-0 shadow-sm", isCollapsed && "m-2 p-2")}>
          {!isCollapsed && (
            <div className="flex items-center gap-3 mb-3">
              <Link
                to="/profile"
                className="w-9 h-9 rounded-full bg-[var(--ad-surface)] border border-[var(--ad-border)] flex items-center justify-center text-[var(--ad-primary)] font-semibold text-xs overflow-hidden flex-shrink-0 hover:border-[var(--ad-primary)] shadow-sm transition-all"
              >
                {user?.profile_image_url ? (
                  <img src={user.profile_image_url} alt={user.name} className="w-full h-full object-cover" />
                ) : (
                  user?.name && getInitials(user.name)
                )}
              </Link>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-[var(--ad-text)] truncate">{user?.name}</p>
                <p className="text-[11px] text-[var(--ad-text-muted)] truncate">{user?.email}</p>
              </div>
            </div>
          )}
          <div className={clsx("flex items-center gap-2", isCollapsed && "flex-col-reverse")}>
            <button
              onClick={handleLogout}
              disabled={isLoggingOut}
              title={isCollapsed ? "Sair" : undefined}
              className={clsx(
                "flex items-center justify-center gap-2 text-xs font-medium text-[var(--ad-text-secondary)] hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all border border-[var(--ad-border)] bg-[var(--ad-surface)] disabled:opacity-70 shadow-sm",
                isCollapsed ? "w-9 h-9 p-0" : "flex-1 px-3 py-2"
              )}
            >
              <AnimatedLucideIcon icon={LogOut} animation="wiggle" size={15} className={isLoggingOut ? 'animate-pulse' : ''} />
              {!isCollapsed && (isLoggingOut ? 'Saindo...' : 'Sair')}
            </button>
            {!isCollapsed && (
              <div className="px-2.5 py-2 text-[10px] font-mono text-[var(--ad-text-muted)] font-medium bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-xl cursor-default shadow-sm" title="Versão atual do sistema">
                v{currentVersion}
              </div>
            )}
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className={clsx(
                "flex items-center justify-center text-[var(--ad-text-muted)] hover:text-[var(--ad-text)] hover:bg-[var(--ad-surface)] rounded-xl transition-all border border-[var(--ad-border)] bg-[var(--ad-surface)] shadow-sm",
                isCollapsed ? "w-9 h-9 p-0" : "w-9 h-9"
              )}
              title={isCollapsed ? "Expandir Menu" : "Recolher Menu"}
            >
              <AnimatedLucideIcon icon={isCollapsed ? PanelLeft : PanelLeftClose} animation="tilt" size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-14 bg-[var(--ad-surface)] border-b border-[var(--ad-border)] flex items-center justify-between px-4 z-40 shadow-sm">
        <div className="flex items-center gap-2">
          <CupcakeIcon size={22} />
          <div className="flex flex-col">
            <h1 className="text-lg font-bold text-[var(--ad-text)] tracking-tight leading-none">
              App<span className="text-[var(--ad-primary)]">Della</span>
            </h1>
            <p className="text-[9px] text-[var(--ad-text-muted)] font-medium tracking-wide uppercase mt-0.5">Confeitaria Artesanal</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <NotificationCenter small={true} />
          <Link
            to="/profile"
            className="w-8 h-8 rounded-full bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] flex items-center justify-center text-[var(--ad-primary)] font-semibold text-xs overflow-hidden"
          >
            {user?.profile_image_url ? (
              <img src={user.profile_image_url} alt={user.name} className="w-full h-full object-cover" />
            ) : (
              user?.name && getInitials(user.name)
            )}
          </Link>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-[var(--ad-surface)] border-t border-[var(--ad-border)] z-40 pb-[env(safe-area-inset-bottom)] shadow-lg">
        <div className={clsx("grid h-16", user?.is_admin ? "grid-cols-3" : "grid-cols-5")}>
          {(user?.is_admin ? [
            { icon: ShieldCheck, animation: 'scale' as AnimationType, label: 'Admin', path: '/admin' },
            { icon: LogOut, animation: 'wiggle' as AnimationType, label: 'Sair', path: '/logout', onClick: handleLogout },
          ] : [
            { icon: Home, animation: 'bounce' as AnimationType, label: 'Início', path: '/' },
            { icon: BookOpen, animation: 'wiggle' as AnimationType, label: 'Receitas', path: '/recipes' },
            { icon: Plus, animation: 'pulse' as AnimationType, label: 'Mais', onClick: () => setIsMobileMenuOpen(true), isSpecial: true },
            { icon: Calendar, animation: 'wiggle' as AnimationType, label: 'Agenda', path: '/calendar' },
            { icon: Boxes, animation: 'float' as AnimationType, label: 'Estoque', path: '/stock' },
          ]).map((item) => {
            const IconComponent = item.icon;
            const animation = item.animation || 'float';
            const isActive = item.path ? location.pathname === item.path : false;

            if (item.isSpecial) {
              return (
                <button
                  key="special-plus"
                  onClick={() => startTransition(() => item.onClick?.())}
                  className="flex flex-col items-center justify-center relative group"
                >
                  <div className="w-11 h-11 bg-[var(--ad-primary)] hover:bg-[var(--ad-primary-hover)] rounded-full flex items-center justify-center text-white shadow-md -mt-4 border-[3px] border-[var(--ad-surface)] transition-transform active:scale-95">
                    <Plus size={22} strokeWidth={2.5} />
                  </div>
                </button>
              );
            }

            const linkContent = (
              <>
                {isActive && (
                  <motion.div
                    layoutId="mobileActiveTab"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] bg-[var(--ad-primary)] rounded-b-full"
                  />
                )}
                <AnimatedLucideIcon
                  icon={IconComponent}
                  animation={animation}
                  size={20}
                  strokeWidth={isActive ? 2.3 : 1.9}
                  isActive={isActive}
                  className={isActive ? 'text-[var(--ad-primary)]' : 'text-[var(--ad-text-muted)]'}
                />
                <span className={clsx("text-[10px] mt-0.5", isActive ? "font-semibold text-[var(--ad-primary)]" : "font-normal text-[var(--ad-text-secondary)]")}>
                  {item.label}
                </span>
              </>
            );

            if (item.onClick) {
              return (
                <button
                  key={item.label}
                  onClick={() => startTransition(() => item.onClick?.())}
                  className="flex flex-col items-center justify-center gap-0.5 transition-colors relative"
                >
                  {linkContent}
                </button>
              );
            }

            return (
              <Link
                key={item.path}
                to={item.path!}
                data-tour={getTourId(item.label)}
                className="flex flex-col items-center justify-center gap-0.5 transition-colors relative"
              >
                {linkContent}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile Drawer Menu for additional items */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="md:hidden fixed inset-0 bg-black/40 backdrop-blur-sm z-50"
              onClick={() => setIsMobileMenuOpen(false)}
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: "spring", damping: 26, stiffness: 220 }}
              className="md:hidden fixed bottom-0 left-0 right-0 bg-[var(--ad-surface)] rounded-t-3xl shadow-2xl z-50 max-h-[82vh] flex flex-col border-t border-[var(--ad-border-subtle)]"
            >
              <div className="p-4 border-b border-[var(--ad-border)] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CupcakeIcon size={20} />
                  <h3 className="text-base font-bold text-[var(--ad-text)]">Todas as Ferramentas</h3>
                </div>
                <div className="w-10 h-1 bg-[var(--ad-text-disabled)] rounded-full mx-auto absolute left-1/2 -translate-x-1/2 top-2"></div>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="text-xs font-semibold text-[var(--ad-text-muted)] hover:text-[var(--ad-text)] px-2 py-1"
                >
                  Fechar
                </button>
              </div>

              <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
                {navItems.map((item) => {
                  if (item.children) {
                    return (
                      <div key={item.label} className="mb-4">
                        <div
                          className="px-3 py-1.5 text-[11px] font-bold text-[var(--ad-text-muted)] uppercase tracking-wider"
                          data-tour={getTourId(item.label)}
                        >
                          {item.label}
                        </div>
                        <div className="space-y-0.5 mt-1">
                          {item.children.map((child) => {
                            const ChildIcon = child.icon;
                            const isActive = isPathActive(child.path);
                            return (
                              <Link
                                key={child.path}
                                to={child.path!}
                                onClick={() => setIsMobileMenuOpen(false)}
                                className={clsx(
                                  'flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm transition-all',
                                  isActive
                                    ? 'bg-[var(--ad-primary-light)] text-[var(--ad-primary)] font-semibold'
                                    : 'text-[var(--ad-text-secondary)] active:bg-[var(--ad-surface-alt)]'
                                )}
                              >
                                <AnimatedLucideIcon
                                  icon={ChildIcon}
                                  animation={child.animation || 'float'}
                                  size={18}
                                  className={isActive ? 'text-[var(--ad-primary)]' : 'text-[var(--ad-text-muted)]'}
                                />
                                {child.label}
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  const IconComponent = item.icon;
                  const isActive = isPathActive(item.path);
                  return (
                    <Link
                      key={item.path}
                      to={item.path!}
                      data-tour={getTourId(item.label)}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={clsx(
                        'flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm transition-all',
                        isActive
                          ? 'bg-[var(--ad-primary-light)] text-[var(--ad-primary)] font-semibold'
                          : 'text-[var(--ad-text-secondary)] active:bg-[var(--ad-surface-alt)]'
                      )}
                    >
                      <AnimatedLucideIcon
                        icon={IconComponent}
                        animation={item.animation || 'float'}
                        size={18}
                        className={isActive ? 'text-[var(--ad-primary)]' : 'text-[var(--ad-text-muted)]'}
                      />
                      {item.label}
                    </Link>
                  );
                })}

                <div className="pt-4 mt-4 border-t border-[var(--ad-border)]">
                  <div className="flex items-center gap-3 px-3.5 py-3 mb-3 bg-[var(--ad-surface-alt)] rounded-2xl border border-[var(--ad-border-subtle)]">
                    <div className="w-10 h-10 rounded-full bg-[var(--ad-surface)] border border-[var(--ad-border)] flex items-center justify-center text-[var(--ad-primary)] font-semibold text-sm overflow-hidden">
                      {user?.profile_image_url ? (
                        <img src={user.profile_image_url} alt={user.name} className="w-full h-full object-cover" />
                      ) : (
                        user?.name && getInitials(user.name)
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[var(--ad-text)]">{user?.name}</p>
                      <p className="text-xs text-[var(--ad-text-muted)]">{user?.email}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-[var(--ad-border-subtle)]">
                    <button
                      onClick={handleLogout}
                      disabled={isLoggingOut}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 active:bg-red-100 transition-colors disabled:opacity-70 border border-red-100"
                    >
                      <LogOut size={16} className={isLoggingOut ? 'animate-pulse' : ''} />
                      {isLoggingOut ? 'Saindo...' : 'Sair da conta'}
                    </button>
                    <div className="text-[10px] font-mono text-[var(--ad-text-muted)] font-medium px-2.5 py-2 bg-[var(--ad-surface-alt)] rounded-xl cursor-default border border-[var(--ad-border-subtle)]">
                      v{currentVersion}
                    </div>
                  </div>
                </div>
              </nav>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <main className="flex-1 pt-14 pb-20 md:pt-0 md:pb-0 overflow-x-hidden w-full relative flex flex-col" data-tour="dashboard">
        {/* Desktop Top Bar: Acolhedora, elegante e humana */}
        <header className="hidden md:flex items-center justify-between pt-6 pb-2 px-6 md:px-8 w-full max-w-7xl mx-auto shrink-0 z-30">
          <div>
            <p className="text-xs font-medium text-[var(--ad-text-muted)] tracking-wide uppercase">
              Ateliê de Confeitaria
            </p>
            <h2 className="text-base font-semibold text-[var(--ad-text)] tracking-tight">
              Olá, {user?.name ? user.name.split(' ')[0] : 'Chef'} ✨
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <NotificationCenter />
          </div>
        </header>

        <div className="p-4 md:p-8 md:pt-2 max-w-7xl mx-auto w-full flex-1">
          {children}
        </div>
      </main>

      {/* Update Notification Component */}
      <UpdateNotification />
      {/* System Tour Component */}
      <SystemTour />
    </div>
  );
}
