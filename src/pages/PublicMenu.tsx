import { checkoutDeliveryFee, availablePaymentMethods, availableDeliveryTypes } from '../utils/publicCheckout';
import { productAvailable } from '../utils/availability';
import { storeIsOpen } from '../utils/checkoutRules';
import { formatCurrency } from '../utils/format';
import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { CartProvider, useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import {
  Search, ShoppingBag, X, Plus, Minus, UtensilsCrossed, AlertCircle,
  Flame, MapPin, Clock, ChevronRight, CheckCircle,
  Phone, Instagram, ArrowLeft, Bike, Store, QrCode, CreditCard
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Turnstile } from '@marsidev/react-turnstile';
import type { TurnstileInstance } from '@marsidev/react-turnstile';

// --- INTERFACES (Mantidas intactas para integridade do Backend) ---
interface MenuItem {
  is_available?: boolean | number;
  unavailable_reason?: string;
  id: number;
  recipe_id: number;
  recipe_name: string;
  recipe_description: string;
  price: number;
  description_override?: string;
  image_url?: string;
  em_destaque?: boolean;
  category_id?: number;
  category_name?: string;
  em_promocao?: boolean;
  variations?: any;
}

interface MenuSection { id: number; name: string; description?: string; items: MenuItem[]; }
interface Menu { id: number; title: string; description: string; user_id: number; slug?: string; user_name?: string; contact_phone?: string; banner_url?: string; is_active?: boolean; sections: MenuSection[]; featured_items: MenuItem[]; }
interface StoreSettings {
  mp_configured?: boolean;
  loja_online: boolean; mensagem_offline?: string; mostrar_aviso?: boolean; titulo_aviso?: string; texto_aviso?: string;
  horario_abertura: string; horario_fechamento: string; dias_funcionamento: string;
  endereco_completo?: string; cidade?: string; estado?: string; whatsapp?: string; instagram?: string;
  imagem_capa?: string; imagem_perfil?: string; descricao_loja?: string; titulo_loja?: string;
  cor_tema?: string; fonte?: string;
  aceita_dinheiro: boolean; aceita_debito: boolean; aceita_credito: boolean; aceita_pix: boolean; aceita_vale: boolean;
  tempo_preparo_min: number; tempo_preparo_max: number;
}
interface DeliverySettings {
  enable_delivery: boolean; enable_pickup: boolean; delivery_fee: number; free_delivery_above: number;
  min_order_value: number; pickup_instructions: string; delivery_instructions: string;
}

// --- COMPONENTS AUXILIARES DE UI ---
const SkeletonPulse = () => <div className="animate-pulse bg-gray-200 rounded-lg w-full h-full" />;

const LoadingSkeleton = () => (
  <div className="max-w-md mx-auto p-4 space-y-6">
    <div className="h-48 rounded-2xl bg-gray-100 animate-pulse" />
    <div className="flex gap-3 overflow-hidden">
      {[1, 2, 3, 4].map(i => <div key={i} className="w-24 h-8 rounded-full bg-gray-100 animate-pulse flex-shrink-0" />)}
    </div>
    <div className="space-y-4">
      {[1, 2, 3].map(i => (
        <div key={i} className="flex gap-4">
          <div className="w-24 h-24 rounded-xl bg-gray-100 animate-pulse" />
          <div className="flex-1 space-y-2 py-2">
            <div className="w-3/4 h-4 rounded bg-gray-100 animate-pulse" />
            <div className="w-1/2 h-3 rounded bg-gray-100 animate-pulse" />
            <div className="w-1/4 h-4 rounded bg-gray-100 animate-pulse mt-2" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

function PublicMenuContent() {
  const { slug } = useParams();
  const storedCart = useCart();
  const toast = useToast();

  // States de Dados
  const [menu, setMenu] = useState<Menu | null>(null);
  const catalogItem = (item: any) => menu?.sections.flatMap(section => section.items).find(entry => entry.id === item.menu_item_id || (!item.menu_item_id && entry.recipe_id === item.recipe_id));
  const cart = {
    ...storedCart,
    addItem: (item: any) => {
      const current = catalogItem(item);
      if (!current || !productAvailable(current)) return;
      storedCart.addItem({ ...item, is_available: current.is_available });
    },
    updateQuantity: (id: number, quantity: number) => {
      const item = storedCart.items.find(entry => entry.id === id);
      const current = item && catalogItem(item);
      if (item && quantity > item.quantity && (!current || !productAvailable(current))) return;
      storedCart.updateQuantity(id, quantity);
    }
  };
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);
  const [deliverySettings, setDeliverySettings] = useState<DeliverySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // States de UI
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSection, setSelectedSection] = useState('all');
  const [showCart, setShowCart] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);

  // States de Checkout
  const [checkoutStep, setCheckoutStep] = useState(1);
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>('pickup');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [deliveryTime, setDeliveryTime] = useState('12:00');
  const [paymentMethod, setPaymentMethod] = useState('');
  const paymentMethods = availablePaymentMethods(storeSettings);
  const deliveryTypes = availableDeliveryTypes(deliverySettings);
  useEffect(() => {
    if (!paymentMethods.some(method => method.id === paymentMethod)) setPaymentMethod(paymentMethods[0]?.id || '');
  }, [storeSettings, paymentMethod]);
  useEffect(() => {
    if (deliveryTypes.length && !deliveryTypes.includes(deliveryType)) setDeliveryType(deliveryTypes[0] as 'pickup' | 'delivery');
  }, [deliverySettings, deliveryType]);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [orderComplete, setOrderComplete] = useState(false);
  const [orderNumber, setOrderNumber] = useState('');
  const [trackingToken, setTrackingToken] = useState('');
  const [paymentUrl, setPaymentUrl] = useState('');
  const [selectedVariationItem, setSelectedVariationItem] = useState<MenuItem | null>(null);
  const turnstileRef = useRef<TurnstileInstance>(null);
  const [turnstileToken, setTurnstileToken] = useState<string>('');

  const catBarRef = useRef<HTMLDivElement>(null);

  const formatPhone = (value: string) => {
    const numbers = value.replace(/\D/g, '');
    if (numbers.length <= 11) {
      return numbers
        .replace(/^(\d{2})(\d)/g, '($1) $2')
        .replace(/(\d)(\d{4})$/, '$1-$2');
    }
    return numbers.slice(0, 11)
      .replace(/^(\d{2})(\d)/g, '($1) $2')
      .replace(/(\d)(\d{4})$/, '$1-$2');
  };

  const todayDate = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD format

  // --- FETCH DATA ---
  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await axios.get(`/api/menu/${slug}`);
        const menuData = res.data;
        setMenu(menuData);

        // Proteção: Se houver itens no carrinho de OUTRO lojista, limpa o carrinho
        if (cart.items.length > 0 && menuData.user_id) {
          // No CartContext que eu vi, não temos user_id nos itens, mas podemos inferir
          // que se estamos em um menu VALIDO e o carrinho tem itens, eles deveriam ser desta loja.
          // Para ser mais seguro, vamos limpar se o primeiro item tiver um recipe_id 
          // que não pertence a este menu (embora a verificação ideal fosse por user_id no cart).
          // Como o CartProvider é global agora, vamos garantir que a jornada seja limpa.

          // Melhor abordagem: se mudar de slug/loja, limpamos itens antigos para evitar confusão
          const lastSlug = localStorage.getItem('last_visited_slug');
          if (lastSlug && lastSlug !== slug) {
            cart.clearCart();
          }
          localStorage.setItem('last_visited_slug', slug || '');
        } else if (slug) {
          localStorage.setItem('last_visited_slug', slug);
        }

        try { const sr = await axios.get(`/api/store-settings/${slug}`); setStoreSettings(sr.data); } catch { }
        try {
          const dr = await axios.get(`/api/public/delivery-settings/${slug}`);
          setDeliverySettings(dr.data);
          if (dr.data.enable_delivery) setDeliveryType('delivery');
        } catch {
          setDeliverySettings({ enable_delivery: false, enable_pickup: false, delivery_fee: 0, free_delivery_above: 0, min_order_value: 0, pickup_instructions: '', delivery_instructions: '' });
        }
      } catch (err: any) {
        if (err?.response?.status === 403 && err?.response?.data?.error) {
          setErrorMessage(err.response.data.error);
        }
        setError(true);
      } finally { setLoading(false); }
    };
    fetchData();
  }, [slug, cart.items.length]);

  // --- HANDLER: Submit Order ---
  const handleSubmitOrder = async () => {
    setSubmitting(true);
    try {
      if (!paymentMethods.some(method => method.id === paymentMethod)) throw new Error('Nenhuma forma de pagamento disponível. Entre em contato com a loja.');
      if (!deliveryTypes.includes(deliveryType)) throw new Error('Selecione uma modalidade de entrega disponível.');
      const deliveryDateTime = deliveryDate && deliveryTime ? `${deliveryDate}T${deliveryTime}:00` : null;

      const res = await axios.post('/api/online-orders', {
        slug: menu?.slug || slug,
        customer_name: customerName, customer_email: customerEmail, customer_phone: customerPhone,
        delivery_type: deliveryType, delivery_address: deliveryType === 'delivery' ? deliveryAddress : null,
        delivery_date: deliveryDateTime, payment_method: paymentMethod,
        coupon_code: couponCode || null, coupon_discount: couponDiscount || 0, notes: notes || null,
        items: cart.items.map((i: any) => ({
          recipe_id: i.recipe_id,
          menu_item_id: i.menu_item_id || null,
          variation_id: i.variation_id || null,
          recipe_name: i.recipe_name,
          quantity: i.quantity,
          unit_price: i.price,
          notes: i.notes || null
        })),
        turnstileToken: turnstileToken
      });

      setOrderNumber(res.data.order_number);
      setTrackingToken(res.data.tracking_token);
      setPaymentUrl(res.data.init_point || '');
      try { localStorage.setItem('last_order_tracking_token', res.data.tracking_token); } catch {} 
      if (res.data.payment_error) toast.error(res.data.payment_error);
      setOrderComplete(true);
      cart.clearCart();
      setShowCheckout(false);
      resetCheckoutForm();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Erro ao enviar pedido');
    } finally { setSubmitting(false); }
  };

  const resetCheckoutForm = () => {
    setCheckoutStep(1);
    setCustomerName(''); setCustomerPhone(''); setCustomerEmail(''); setDeliveryAddress('');
    setDeliveryDate(''); setDeliveryTime('12:00'); setCouponCode(''); setCouponDiscount(0); setNotes('');
  };

  // --- RENDER CONDITIONALS ---
  if (loading) return <div className="min-h-screen bg-gray-50"><LoadingSkeleton /></div>;

  if (error || !menu) return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 text-gray-400 p-8 text-center">
      <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mb-6">
        <UtensilsCrossed size={40} className="opacity-40" />
      </div>
      <h1 className="text-2xl font-bold text-gray-800 mb-2">
        {errorMessage ? 'Cardápio temporariamente indisponível' : 'Ops! Cardápio não encontrado'}
      </h1>
      <p className="text-gray-500">
        {errorMessage || 'O link pode estar incorreto ou a loja não está mais disponível.'}
      </p>
    </div>
  );

  // --- VARIABLES ---
  const theme = storeSettings?.cor_tema || '#f472b6';

  // Verifica se a loja está aberta agora, considerando: toggle manual, dias de funcionamento e horário (Fuso: America/Sao_Paulo)
  const isOnline = !!storeSettings?.loja_online && storeIsOpen(storeSettings);

  const allItems = menu.sections ? menu.sections.flatMap(s => s?.items || []) : [];
  const sections = menu.sections || [];
  const deliveryFee = checkoutDeliveryFee(cart.total, couponDiscount, deliveryType, deliverySettings);

  const filteredItems = (() => {
    let items = selectedSection === 'all' ? allItems : (sections.find(s => String(s.id) === selectedSection)?.items || []);
    if (searchTerm) items = items.filter(i => i.recipe_name.toLowerCase().includes(searchTerm.toLowerCase()) || (i.description_override || i.recipe_description || '').toLowerCase().includes(searchTerm.toLowerCase()));
    return items;
  })();

  return (
    <div className="min-h-screen bg-gray-50 pb-28 md:pb-0">

      {/* --- HEADER --- */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100 shadow-sm transition-all">
        <div className="max-w-7xl mx-auto px-4 lg:px-8">

          {/* Top row */}
          <div className="flex items-center gap-4 py-3">
            {/* Logo */}
            <div className="relative flex-shrink-0">
              <img
                src={menu?.banner_url || storeSettings?.imagem_perfil || '/logo_perfil_loja.avif'}
                alt="Logo"
                className="w-11 h-11 rounded-xl object-cover border-2 shadow-sm"
                style={{ borderColor: `${theme}50` }}
                loading="eager"
                fetchPriority="high"
              />
              <span className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 border-2 border-white rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-red-500'}`} />
            </div>

            {/* Store info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-lg font-black text-gray-900 truncate">{storeSettings?.titulo_loja || menu.title}</h1>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                  {isOnline ? '● Aberto' : '● Fechado'}
                </span>
                {storeSettings?.horario_abertura && (
                  <span className="hidden md:flex items-center gap-1 text-xs text-gray-400">
                    <Clock size={12} /> {storeSettings.horario_abertura} – {storeSettings.horario_fechamento}
                  </span>
                )}
                {storeSettings?.cidade && (
                  <span className="hidden md:flex items-center gap-1 text-xs text-gray-400">
                    <MapPin size={12} /> {storeSettings.cidade}
                  </span>
                )}
              </div>
              {storeSettings?.descricao_loja && (
                <p className="hidden lg:block text-xs text-gray-400 truncate mt-0.5">{storeSettings.descricao_loja}</p>
              )}
            </div>

            {/* Search Bar (desktop: integrated in header) */}
            <div className="hidden md:flex relative w-72 group">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-gray-600 transition-colors" size={16} />
              <input
                type="text"
                placeholder="Buscar produtos..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-gray-100 border-transparent focus:bg-white focus:border-gray-200 focus:ring-4 focus:ring-gray-100 rounded-xl text-sm transition-all outline-none"
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 p-1 hover:text-gray-600"><X size={14} /></button>
              )}
            </div>

            {/* Cart Button (desktop) */}
            <button
              onClick={() => setShowCart(true)}
              className="hidden md:flex relative items-center gap-2.5 pl-4 pr-5 py-2.5 rounded-xl text-white font-bold text-sm shadow-md transition-all hover:shadow-lg hover:brightness-110 active:scale-95"
              style={{ background: theme }}
            >
              <ShoppingBag size={18} />
              <span>Sacola</span>
              {cart.itemCount > 0 && (
                <span className="bg-white/30 px-2 py-0.5 rounded-lg text-xs font-black">{cart.itemCount}</span>
              )}
              {cart.total > 0 && (
                <span className="font-black">· {formatCurrency(cart.total)}</span>
              )}
            </button>

            {/* Cart icon mobile */}
            <button onClick={() => setShowCart(true)} className="md:hidden relative p-2 rounded-xl hover:bg-gray-100 transition-colors">
              <ShoppingBag size={22} className="text-gray-700" />
              {cart.itemCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-white">
                  {cart.itemCount}
                </span>
              )}
            </button>
          </div>

          {/* Mobile Search */}
          <div className="md:hidden pb-3">
            <div className="relative group">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                placeholder="O que você procura hoje?"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-gray-100 border-transparent focus:bg-white focus:ring-4 focus:ring-gray-100 rounded-xl text-sm transition-all outline-none"
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 p-1"><X size={14} /></button>
              )}
            </div>
          </div>

          {/* Categories strip (mobile only) */}
          {!searchTerm && sections.length > 0 && (
            <div className="md:hidden border-t border-gray-100">
              <div ref={catBarRef} className="flex overflow-x-auto no-scrollbar py-2 gap-2">
                <button
                  onClick={() => setSelectedSection('all')}
                  className={`relative px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors z-10 ${selectedSection === 'all' ? 'text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                >
                  {selectedSection === 'all' && (
                    <motion.div layoutId="activeTab" className="absolute inset-0 rounded-full" style={{ background: theme }} transition={{ type: "spring", bounce: 0.2, duration: 0.6 }} />
                  )}
                  <span className="relative z-10">Todos</span>
                </button>
                {sections.map(s => {
                  const isActive = selectedSection === String(s.id);
                  return (
                    <button
                      key={s.id}
                      onClick={() => setSelectedSection(String(s.id))}
                      className={`relative px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors z-10 ${isActive ? 'text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                    >
                      {isActive && (
                        <motion.div layoutId="activeTab" className="absolute inset-0 rounded-full" style={{ background: theme }} transition={{ type: "spring", bounce: 0.2, duration: 0.6 }} />
                      )}
                      <span className="relative z-10">{s.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* --- BODY: 3-column layout on desktop --- */}
      <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6">
        <div className="flex gap-6">

          {/* === SIDEBAR: Categories (desktop only) === */}
          <aside className="hidden md:flex flex-col w-56 flex-shrink-0">
            <div className="sticky top-28 space-y-1">
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-3 mb-3">Categorias</p>
              <button
                onClick={() => setSelectedSection('all')}
                className={`w-full text-left px-4 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center justify-between group ${selectedSection === 'all'
                  ? 'text-white shadow-sm'
                  : 'text-gray-600 hover:bg-white hover:shadow-sm'
                  }`}
                style={selectedSection === 'all' ? { background: theme } : {}}
              >
                <span>Todos</span>
                <span className={`text-xs font-bold px-1.5 py-0.5 rounded-md ${selectedSection === 'all' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-400'
                  }`}>{allItems.length}</span>
              </button>
              {sections.map(s => {
                const isActive = selectedSection === String(s.id);
                const count = s.items?.length || 0;
                return (
                  <button
                    key={s.id}
                    onClick={() => setSelectedSection(String(s.id))}
                    className={`w-full text-left px-4 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center justify-between ${isActive ? 'text-white shadow-sm' : 'text-gray-600 hover:bg-white hover:shadow-sm'
                      }`}
                    style={isActive ? { background: theme } : {}}
                  >
                    <span className="truncate">{s.name}</span>
                    <span className={`text-xs font-bold px-1.5 py-0.5 rounded-md flex-shrink-0 ml-2 ${isActive ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-400'
                      }`}>{count}</span>
                  </button>
                );
              })}

              {/* Store info block */}
              {(storeSettings?.whatsapp || storeSettings?.instagram) && (
                <div className="mt-6 pt-4 border-t border-gray-100 space-y-2">
                  {storeSettings?.whatsapp && (
                    <a
                      href={`https://wa.me/55${storeSettings.whatsapp.replace(/\D/g, '')}`}
                      target="_blank" rel="noreferrer"
                      className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-emerald-50 hover:text-emerald-700 transition-colors"
                    >
                      <Phone size={14} className="text-emerald-500" /> WhatsApp
                    </a>
                  )}
                  {storeSettings?.instagram && (
                    <a
                      href={`https://instagram.com/${storeSettings.instagram.replace('@', '')}`}
                      target="_blank" rel="noreferrer"
                      className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-pink-50 hover:text-pink-600 transition-colors"
                    >
                      <Instagram size={14} className="text-pink-500" /> Instagram
                    </a>
                  )}
                </div>
              )}
            </div>
          </aside>

          {/* === MAIN: Products === */}
          <main className="flex-1 min-w-0 space-y-6">

            {/* Hero Banner */}
            {!searchTerm && selectedSection === 'all' && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="relative rounded-3xl overflow-hidden shadow-lg h-48 md:h-64 lg:h-72 group">
                <img
                  src={storeSettings?.imagem_capa || '/imagem_background_loja.jpg'}
                  alt="Capa"
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  loading="eager"
                  fetchPriority="high"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
                  <h2 className="text-xl md:text-2xl font-black mb-1">{storeSettings?.titulo_loja || menu.title}</h2>
                  {storeSettings?.descricao_loja && <p className="text-sm text-gray-200 line-clamp-2 mb-3">{storeSettings.descricao_loja}</p>}
                  <div className="flex flex-wrap gap-2">
                    {storeSettings?.tempo_preparo_min && (
                      <span className="px-2.5 py-1 rounded-lg bg-black/40 backdrop-blur-sm text-xs font-medium flex items-center gap-1.5 border border-white/10">
                        <Clock size={12} className="text-yellow-400" /> {storeSettings.tempo_preparo_min}–{storeSettings.tempo_preparo_max} min
                      </span>
                    )}
                    {storeSettings?.cidade && (
                      <span className="px-2.5 py-1 rounded-lg bg-black/40 backdrop-blur-sm text-xs font-medium flex items-center gap-1.5 border border-white/10">
                        <MapPin size={12} className="text-red-400" /> {storeSettings.cidade}
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* Alert: Loja fechada */}
            <AnimatePresence>
              {!isOnline && storeSettings?.mensagem_offline && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="bg-red-50 border border-red-100 rounded-2xl p-4 flex gap-3 overflow-hidden">
                  <div className="bg-red-100 p-2 rounded-full h-fit"><AlertCircle size={18} className="text-red-500" /></div>
                  <div>
                    <h3 className="font-bold text-red-800 text-sm">Loja Temporariamente Fechada</h3>
                    <p className="text-red-600 text-xs mt-0.5">{storeSettings.mensagem_offline}</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Section title + description */}
            {(() => {
              const activeSection = selectedSection !== 'all' ? sections.find(s => String(s.id) === selectedSection) : null;
              return (
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-black text-gray-900">
                      {searchTerm ? `Resultados para "${searchTerm}"` : selectedSection === 'all' ? 'Cardápio Completo' : activeSection?.name}
                    </h2>
                    <span className="text-xs font-medium text-gray-400 bg-gray-100 px-3 py-1 rounded-full">{filteredItems.length} {filteredItems.length === 1 ? 'item' : 'itens'}</span>
                  </div>
                  {activeSection?.description && (
                    <p className="text-sm text-gray-500 mt-1 leading-relaxed">{activeSection.description}</p>
                  )}
                </div>
              );
            })()}

            {/* Product Grid */}
            {filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mb-4 text-gray-300">
                  <Search size={32} />
                </div>
                <p className="font-bold text-gray-500 text-lg">Nenhum produto encontrado</p>
                <p className="text-gray-400 text-sm mt-1">Tente outro termo ou categoria</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-2 gap-4 pb-20 md:pb-0">
                {filteredItems.map(item => (
                  <ProductCard key={item.id} item={item} cart={cart} isOnline={isOnline} theme={theme} onSelectVariation={setSelectedVariationItem} />
                ))}
              </div>
            )}
          </main>

          {/* === SIDEBAR: Cart (desktop only) === */}
          {cart.itemCount > 0 && (
            <aside className="hidden lg:flex flex-col w-80 flex-shrink-0">
              <div className="sticky top-28 bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden flex flex-col max-h-[calc(100vh-8rem)]">
                <div className="p-5 border-b border-gray-100 flex items-center justify-between">
                  <h3 className="font-black text-gray-900 flex items-center gap-2">
                    <ShoppingBag size={18} style={{ color: theme }} /> Sacola
                  </h3>
                  <span className="text-xs font-bold px-2 py-1 rounded-full text-white" style={{ background: theme }}>{cart.itemCount}</span>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {cart.items.map((item: any, idx: number) => (
                    <div key={idx} className="flex gap-3 py-2">
                      <div className="w-14 h-14 bg-gray-100 rounded-xl overflow-hidden flex-shrink-0">
                        <img
                          src={item.image_url || 'https://static.vecteezy.com/system/resources/thumbnails/018/931/449/small/spoon-fork-and-knife-icon-png.png'}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-gray-800 truncate">{item.recipe_name}</p>
                        <p className="text-xs font-black mt-0.5" style={{ color: theme }}>{formatCurrency(Number(item.price) * item.quantity)}</p>
                        <div className="flex items-center gap-2 mt-1.5">
                          <button onClick={() => { if (item.quantity > 1) cart.updateQuantity(item.id, item.quantity - 1); else cart.removeItem(item.id); }} className="w-6 h-6 rounded-lg flex items-center justify-center bg-gray-100 text-gray-500 hover:bg-red-50 hover:text-red-500 transition-colors">
                            <Minus size={12} />
                          </button>
                          <span className="text-sm font-bold w-4 text-center text-gray-800">{item.quantity}</span>
                          <button onClick={() => cart.addItem(item)} className="w-6 h-6 rounded-lg flex items-center justify-center text-white transition-colors" style={{ background: theme }}>
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-5 border-t border-gray-100 bg-gray-50/50">
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-gray-500 font-medium text-sm">Total</span>
                    <span className="font-black text-xl text-gray-900">{formatCurrency(cart.total)}</span>
                  </div>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    onClick={() => { setShowCheckout(true); resetCheckoutForm(); }}
                    className="w-full py-4 rounded-2xl text-white font-black text-sm shadow-md flex items-center justify-center gap-2 hover:brightness-110 transition-all"
                    style={{ background: theme }}
                  >
                    Finalizar Pedido <ChevronRight size={18} />
                  </motion.button>
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>


      {/* --- FLOATING CART BUTTON (mobile only) --- */}
      <AnimatePresence>
        {cart.itemCount > 0 && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-4 left-4 right-4 z-40 lg:hidden"
          >
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={() => setShowCart(true)}
              className="w-full flex items-center justify-between px-5 py-4 rounded-2xl shadow-xl text-white overflow-hidden relative group"
              style={{ background: theme }}
            >
              <div className="absolute inset-0 bg-gradient-to-r from-black/0 via-white/10 to-black/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
              <div className="flex items-center gap-3">
                <div className="bg-white/20 w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm">
                  {cart.itemCount}
                </div>
                <div className="text-left leading-tight">
                  <p className="font-bold text-sm">Ver sacola</p>
                  <p className="text-xs opacity-90">Finalizar pedido</p>
                </div>
              </div>
              <span className="font-bold text-base">{formatCurrency(cart.total)}</span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* --- MODALS / DRAWERS --- */}
      <AnimatePresence>
        {showCart && (
          <CartDrawer
            cart={cart}
            theme={theme}
            onClose={() => setShowCart(false)}
            onCheckout={() => { setShowCart(false); setShowCheckout(true); resetCheckoutForm(); }}
          />
        )}
        {showCheckout && (
          <CheckoutDrawer
            mpConfigured={!!storeSettings?.mp_configured}
            paymentMethods={paymentMethods} deliveryTypes={deliveryTypes}
            cart={cart} theme={theme} checkoutStep={checkoutStep} setCheckoutStep={setCheckoutStep}
            deliveryType={deliveryType} setDeliveryType={setDeliveryType}
            customerName={customerName} setCustomerName={setCustomerName}
            customerPhone={customerPhone} setCustomerPhone={setCustomerPhone}
            customerEmail={customerEmail} setCustomerEmail={setCustomerEmail}
            deliveryAddress={deliveryAddress} setDeliveryAddress={setDeliveryAddress}
            deliveryDate={deliveryDate} setDeliveryDate={setDeliveryDate}
            deliveryTime={deliveryTime} setDeliveryTime={setDeliveryTime}
            paymentMethod={paymentMethod} setPaymentMethod={setPaymentMethod}
            couponCode={couponCode} setCouponCode={setCouponCode}
            couponDiscount={couponDiscount} setCouponDiscount={setCouponDiscount}
            notes={notes} setNotes={setNotes}
            submitting={submitting} deliveryFee={deliveryFee}
            userId={menu?.user_id} onSubmit={handleSubmitOrder}
            onClose={() => setShowCheckout(false)}
            deliverySettings={deliverySettings}
            todayDate={todayDate}
            formatPhone={formatPhone}
          />
        )}
        {orderComplete && <OrderSuccessModal trackingToken={trackingToken} paymentUrl={paymentUrl} orderNumber={orderNumber} theme={theme} onClose={() => { setOrderComplete(false); setOrderNumber(''); }} />}
        {selectedVariationItem && (
          <VariationDrawer
            item={selectedVariationItem}
            theme={theme}
            onClose={() => setSelectedVariationItem(null)}
            onAddToCart={(cartItem: any) => {
              cart.addItem(cartItem);
              setSelectedVariationItem(null);
              toast.success('Adicionado à sacola!');
            }}
          />
        )}
      </AnimatePresence>

      <div>
        <Turnstile
          ref={turnstileRef}
          siteKey={import.meta.env.VITE_TURNSTILE_SITE_KEY}
          onSuccess={(token) => setTurnstileToken(token)}
          options={{
            theme: 'light',
            size: 'invisible'
          }}
        />
      </div>
    </div>
  );
}



// --- PRODUCT CARD COMPONENT ---
function ProductCard({ item, cart, isOnline, theme, onSelectVariation }: { item: MenuItem; cart: any; isOnline: boolean; theme: string; onSelectVariation: (item: MenuItem) => void }) {
  const available = productAvailable(item);
  const inCart = cart.items.find((ci: any) => ci.recipe_id === item.recipe_id && !ci.notes?.includes('Tamanho:'));
  const hasImage = Boolean(item.image_url);

  let parsedVariations = item.variations;
  if (typeof parsedVariations === 'string') {
    try { parsedVariations = JSON.parse(parsedVariations); } catch (e) { parsedVariations = null; }
  }
  const hasVariations = parsedVariations?.enabled && parsedVariations?.options?.length > 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.98 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      className="bg-white rounded-2xl p-2 sm:p-3 shadow-sm border border-gray-100 flex gap-3 sm:gap-4 overflow-hidden relative"
    >
      {/* Image */}
      <div className="w-20 h-20 sm:w-28 sm:h-28 flex-shrink-0 bg-gray-100 rounded-xl overflow-hidden relative">
        <img
          src={item.image_url || 'https://static.vecteezy.com/system/resources/thumbnails/018/931/449/small/spoon-fork-and-knife-icon-png.png'}
          alt={item.recipe_name}
          className="w-full h-full object-cover"
          loading="lazy"
          decoding="async"
        />
        {Boolean(item.em_destaque) && <span className="absolute top-0 left-0 bg-yellow-400 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-br-lg">TOP</span>}
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex-1">
          <div className="flex justify-between items-start gap-2">
            <h3 className="font-bold text-gray-800 text-sm leading-snug line-clamp-2">{item.recipe_name}</h3>
            {Boolean(item.em_promocao) && <Flame size={14} className="text-red-500 flex-shrink-0" />}
          </div>
          {!available && item.unavailable_reason && <p className="text-gray-400 text-xs mt-1">{item.unavailable_reason}</p>}
          {(item.description_override || item.recipe_description) && (
            <p className="text-gray-400 text-xs mt-1 line-clamp-2 leading-relaxed">{item.description_override || item.recipe_description}</p>
          )}
        </div>

        <div className="flex items-end justify-between mt-2 sm:mt-3">
          <div className="flex flex-col">
            {Boolean(item.em_promocao) && <span className="text-[9px] sm:text-[10px] text-gray-400 line-through">{formatCurrency(Number(item.price) * 1.2)}</span>}
            <span className="font-black text-sm sm:text-base" style={{ color: theme }}>{formatCurrency(Number(item.price))}</span>
          </div>

          {!available ? (
            <button disabled className="text-[10px] font-medium text-gray-400 bg-gray-100 px-2 py-1 rounded">Indisponível</button>
          ) : isOnline ? (
            hasVariations ? (
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={() => onSelectVariation({ ...item, variations: parsedVariations })}
                className="h-8 sm:h-9 w-14 sm:w-16 rounded-lg flex items-center justify-center text-white shadow-sm text-[10px] font-bold tracking-widest uppercase transition-colors"
                style={{ background: theme }}
              >
                Opções
              </motion.button>
            ) : inCart ? (
              <div className="flex items-center bg-white rounded-lg shadow-sm border border-gray-100 h-9">
                <button
                  onClick={() => { if (inCart.quantity > 1) cart.updateQuantity(inCart.id, inCart.quantity - 1); else cart.removeItem(inCart.id); }}
                  className="w-8 h-full flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-l-lg transition-colors"
                >
                  <Minus size={14} />
                </button>
                <span className="w-6 text-center text-sm font-bold text-gray-800">{inCart.quantity}</span>
                <button
                  onClick={() => cart.addItem({ ...item, recipe_id: item.recipe_id, menu_item_id: item.id, menu_id: (item as any).menu_id || item.id, recipe_name: item.recipe_name })}
                  className="w-8 h-full flex items-center justify-center text-white rounded-r-lg transition-colors"
                  style={{ background: theme }}
                >
                  <Plus size={14} />
                </button>
              </div>
            ) : (
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={() => cart.addItem({ ...item, recipe_id: item.recipe_id, menu_item_id: item.id, menu_id: (item as any).menu_id || item.id, recipe_name: item.recipe_name })}
                className="h-8 sm:h-9 w-8 sm:w-9 rounded-lg flex items-center justify-center text-white shadow-sm"
                style={{ background: theme }}
              >
                <Plus size={20} />
              </motion.button>
            )
          ) : (
            <span className="text-[10px] font-medium text-gray-400 bg-gray-100 px-2 py-1 rounded">Indisponível</span>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// --- CART DRAWER ---
function CartDrawer({ cart, theme, onClose, onCheckout }: any) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end justify-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: "spring", damping: 25, stiffness: 300 }}
        className="bg-white w-full max-w-lg rounded-t-3xl shadow-2xl max-h-[90vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <ShoppingBag size={20} style={{ color: theme }} /> Sua Sacola
          </h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200"><X size={16} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {cart.items.length === 0 ? (
            <div className="text-center py-10 opacity-50">
              <ShoppingBag size={48} className="mx-auto mb-2 text-gray-300" />
              <p>Sua sacola está vazia</p>
            </div>
          ) : cart.items.map((item: any, idx: number) => (
            <div key={idx} className="flex gap-3">
              <div className="w-16 h-16 bg-gray-100 rounded-lg overflow-hidden flex-shrink-0">
                <img
                  src={item.image_url || 'https://static.vecteezy.com/system/resources/thumbnails/018/931/449/small/spoon-fork-and-knife-icon-png.png'}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1">
                <p className="font-bold text-gray-800 text-sm">{item.recipe_name}</p>
                <p className="text-gray-400 text-xs mt-0.5">Un: {formatCurrency(Number(item.price))}</p>
                <div className="flex justify-between items-end mt-2">
                  <p className="font-bold text-sm" style={{ color: theme }}>{formatCurrency(Number(item.price) * item.quantity)}</p>
                  <div className="flex items-center bg-gray-50 rounded-lg border border-gray-200 h-7">
                    <button onClick={() => { if (item.quantity > 1) cart.updateQuantity(item.id, item.quantity - 1); else cart.removeItem(item.id); }} className="w-7 h-full flex items-center justify-center text-gray-500 hover:text-red-500"><Minus size={12} /></button>
                    <span className="text-xs font-bold w-4 text-center">{item.quantity}</span>
                    <button onClick={() => cart.addItem(item)} className="w-7 h-full flex items-center justify-center text-gray-500 hover:text-green-500"><Plus size={12} /></button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {cart.items.length > 0 && (
          <div className="p-5 border-t border-gray-100 bg-gray-50 pb-8 md:pb-5">
            <div className="flex justify-between items-center mb-4">
              <span className="text-gray-500 font-medium">Total do pedido</span>
              <span className="text-xl font-black text-gray-900">{formatCurrency(cart.total)}</span>
            </div>
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={onCheckout}
              className="w-full py-3.5 rounded-xl text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2"
              style={{ background: theme }}
            >
              Continuar para Entrega <ChevronRight size={16} />
            </motion.button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

// --- FORM INPUT (must be outside CheckoutDrawer to avoid remounting on each render) ---
function FormInput({ label, theme, ...p }: any) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-bold text-gray-500 uppercase tracking-wider ml-1">{label}</label>
      <input
        className="w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 focus:bg-white focus:ring-2 outline-none text-sm transition-all"
        style={{ '--tw-ring-color': `${theme}40` } as any}
        {...p}
      />
    </div>
  );
}

// --- CHECKOUT DRAWER ---
function CheckoutDrawer(props: any) {
  const {
    theme, checkoutStep, setCheckoutStep, deliveryType, setDeliveryType,
    cart, couponDiscount, deliveryFee, submitting, onSubmit, onClose
  } = props;

  const toast = useToast();

  const [cep, setCep] = useState('');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');

  useEffect(() => {
    if (deliveryType === 'delivery') {
      const parts = [];
      if (street) parts.push(street);
      if (number) parts.push(number);
      if (neighborhood) parts.push(neighborhood);
      if (city) parts.push(`${city} - ${state}`);
      if (cep) parts.push(`CEP: ${cep}`);
      const compStr = complement ? ` (${complement})` : '';
      props.setDeliveryAddress(parts.join(', ') + compStr);
    }
  }, [street, number, complement, neighborhood, city, state, cep, deliveryType, props]);

  const fetchCEP = async (val: string) => {
    const cleanCep = val.replace(/\D/g, '');
    setCep(cleanCep);
    if (cleanCep.length === 8) {
      try {
        const res = await axios.get(`https://viacep.com.br/ws/${cleanCep}/json/`);
        if (!res.data.erro) {
          setStreet(res.data.logradouro || '');
          setNeighborhood(res.data.bairro || '');
          setCity(res.data.localidade || '');
          setState(res.data.uf || '');
        } else {
          toast.error("CEP não encontrado");
        }
      } catch (e) {
        toast.error("Erro ao buscar CEP");
      }
    }
  };

  const validateCoupon = async () => {
    if (!props.couponCode) return;
    try {
      const r = await axios.post('/api/coupons/validate', { code: props.couponCode, user_id: props.userId, order_value: cart.total });
      props.setCouponDiscount(r.data.discount);
      toast.success("Cupom aplicado com sucesso!");
    } catch (e) {
      props.setCouponDiscount(0);
      toast.error("Cupom inválido");
    }
  };

  const nextStep = () => {
    if (checkoutStep === 1) {
      if (!props.paymentMethods.some(m => m.id === props.paymentMethod)) return toast.error('Selecione uma forma de pagamento disponível');
      setCheckoutStep(2);
    } else if (checkoutStep === 2) {
      if (!props.customerName || !props.customerPhone) return toast.error("Preencha seus dados");
      if (!props.deliveryTypes.includes(deliveryType)) return toast.error('Selecione uma modalidade disponível');
      if (deliveryType === 'delivery' && !props.deliveryAddress) return toast.error("Preencha o endereço");
      if (!props.deliveryDate || !props.deliveryTime) return toast.error("Defina a data/hora");
      setCheckoutStep(3);
    }
  };


  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-end justify-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: "spring", damping: 25 }}
        className="bg-white w-full max-w-lg rounded-t-3xl shadow-2xl h-[95vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <button onClick={checkoutStep > 1 ? () => setCheckoutStep(s => s - 1) : onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-600">
            {checkoutStep > 1 ? <ArrowLeft size={18} /> : <X size={18} />}
          </button>
          <h2 className="font-bold text-gray-800">
            {checkoutStep === 1 ? 'Pagamento' : checkoutStep === 2 ? 'Entrega' : 'Revisão'}
          </h2>
          <div className="w-8" />
        </div>

        {/* Steps Indicator */}
        <div className="px-6 py-2 flex gap-2">
          {[1, 2, 3].map(step => (
            <div key={step} className="h-1 flex-1 rounded-full transition-all duration-300" style={{ background: step <= checkoutStep ? theme : '#f3f4f6' }} />
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* STEP 1: PAGAMENTO & CUPOM */}
          {checkoutStep === 1 && (
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-6">
              <div>
                <h3 className="font-bold text-gray-800 mb-3">Tem um cupom?</h3>
                <div className="flex gap-2">
                  <input
                    placeholder="Código"
                    value={props.couponCode}
                    onChange={e => props.setCouponCode(e.target.value.toUpperCase())}
                    className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm uppercase"
                  />
                  <button onClick={validateCoupon} className="px-4 font-bold text-xs rounded-xl text-white" style={{ background: theme }}>APLICAR</button>
                </div>
              </div>

              <div>
                <h3 className="font-bold text-gray-800 mb-3">Como deseja pagar?</h3>
                {!props.paymentMethods.length && <p role="alert">Nenhuma forma de pagamento disponível. Entre em contato com a loja.</p>}
                {!props.deliveryTypes.length && <p role="alert">A loja não possui entrega ou retirada disponível no momento.</p>}
                <div className="space-y-2">
                  {props.paymentMethods.map(m => (
                    <button
                      key={m.id}
                      onClick={() => props.setPaymentMethod(m.id)}
                      className={`w-full flex items-center gap-3 p-4 rounded-xl border-2 transition-all text-left ${props.paymentMethod === m.id ? 'bg-white shadow-md' : 'bg-transparent border-transparent hover:bg-gray-50'}`}
                      style={{ borderColor: props.paymentMethod === m.id ? theme : 'transparent' }}
                    >
                      <div className="w-8 flex justify-center text-gray-400" style={{ color: props.paymentMethod === m.id ? theme : undefined }}><CreditCard size={26} strokeWidth={1.5} /></div>
                      <div className="flex-1">
                        <p className="font-bold text-sm text-gray-800">{m.label}</p>
                        <p className="text-xs text-gray-400">{m.sub}</p>
                      </div>
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${props.paymentMethod === m.id ? 'border-transparent' : 'border-gray-300'}`} style={{ background: props.paymentMethod === m.id ? theme : 'transparent' }}>
                        {props.paymentMethod === m.id && <div className="w-2 h-2 bg-white rounded-full" />}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 2: DADOS DE ENTREGA */}
          {checkoutStep === 2 && (
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-6">
              <div className="bg-gray-50 p-1 rounded-xl flex">
                {[{ id: 'pickup', label: 'Retirada', icon: Store }, { id: 'delivery', label: 'Delivery', icon: Bike }].filter(type => props.deliveryTypes.includes(type.id)).map(type => (
                  <button
                    key={type.id}
                    onClick={() => setDeliveryType(type.id)}
                    className={`flex-1 py-2.5 text-sm font-bold rounded-lg flex items-center justify-center gap-2 transition-all ${deliveryType === type.id ? 'bg-white shadow-sm text-gray-800' : 'text-gray-400'}`}
                  >
                    <type.icon size={16} /> {type.label}
                  </button>
                ))}
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <FormInput theme={theme} label="Seu Nome *" placeholder="Ex: João Silva" value={props.customerName} onChange={(e: any) => props.setCustomerName(e.target.value)} />
                  <FormInput theme={theme} label="Telefone *" placeholder="(00) 00000-0000" type="tel" value={props.customerPhone} onChange={(e: any) => props.setCustomerPhone(props.formatPhone(e.target.value))} />
                </div>
                <FormInput theme={theme} label="Email (Opcional)" placeholder="seu@email.com" type="email" value={props.customerEmail} onChange={(e: any) => props.setCustomerEmail(e.target.value)} />

                {deliveryType === 'delivery' && (
                  <div className="animate-in fade-in slide-in-from-top-2 space-y-4">
                    <FormInput theme={theme} label="CEP *" placeholder="00000-000" value={cep} onChange={(e: any) => fetchCEP(e.target.value)} maxLength={9} />
                    <FormInput theme={theme} label="Endereço *" placeholder="Rua, Avenida..." value={street} onChange={(e: any) => setStreet(e.target.value)} />
                    <div className="grid grid-cols-2 gap-4">
                      <FormInput theme={theme} label="Número *" placeholder="123" value={number} onChange={(e: any) => setNumber(e.target.value)} />
                      <FormInput theme={theme} label="Bairro *" placeholder="Centro" value={neighborhood} onChange={(e: any) => setNeighborhood(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <FormInput theme={theme} label="Cidade *" placeholder="Sua Cidade" value={city} onChange={(e: any) => setCity(e.target.value)} />
                      <FormInput theme={theme} label="UF *" placeholder="SP" value={state} onChange={(e: any) => setState(e.target.value)} />
                    </div>
                    <FormInput theme={theme} label="Complemento (Opcional)" placeholder="Apto, Casa 2, Proximo a..." value={complement} onChange={(e: any) => setComplement(e.target.value)} />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-gray-100">
                  <FormInput theme={theme} label="Data *" type="date" value={props.deliveryDate} min={props.todayDate} onChange={(e: any) => props.setDeliveryDate(e.target.value)} />
                  <FormInput theme={theme} label="Horário *" type="time" value={props.deliveryTime} onChange={(e: any) => props.setDeliveryTime(e.target.value)} />
                </div>
                <p className="text-[10px] text-gray-400 text-center bg-yellow-50 p-2 rounded-lg text-yellow-700">⚠️ Pedidos sujeitos a disponibilidade de agenda.</p>
              </div>
            </motion.div>
          )}

          {/* STEP 3: RESUMO */}
          {checkoutStep === 3 && (
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-5">
              <div className="bg-gray-50 rounded-2xl p-5 space-y-3">
                <h3 className="font-bold text-gray-900 text-sm mb-2">Resumo de valores</h3>
                <div className="flex justify-between text-sm text-gray-600"><span>Subtotal</span><span>{formatCurrency(cart.total)}</span></div>
                {couponDiscount > 0 && <div className="flex justify-between text-sm text-green-600"><span>Desconto</span><span>- {formatCurrency(couponDiscount)}</span></div>}
                {deliveryType === 'delivery' && <div className="flex justify-between text-sm text-gray-600"><span>Frete</span><span>{deliveryFee === 0 ? 'Grátis' : formatCurrency(deliveryFee)}</span></div>}
                <div className="border-t border-gray-200 pt-3 flex justify-between items-center">
                  <span className="font-bold text-gray-800">Total Final</span>
                  <span className="font-black text-xl" style={{ color: theme }}>{formatCurrency(Math.max(0, cart.total - couponDiscount) + deliveryFee)}</span>
                </div>
              </div>

              <div className="border border-gray-100 rounded-2xl p-4">
                <div className="flex items-start gap-3 mb-3">
                  <div className="bg-gray-100 p-2 rounded-lg"><MapPin size={16} className="text-gray-600" /></div>
                  <div>
                    <p className="font-bold text-sm text-gray-800">{deliveryType === 'delivery' ? 'Entrega em' : 'Retirada na Loja'}</p>
                    <p className="text-xs text-gray-500">{deliveryType === 'delivery' ? props.deliveryAddress : 'Busque no balcão'}</p>
                    <p className="text-xs text-gray-500 mt-1">{new Date(props.deliveryDate).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} às {props.deliveryTime}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="bg-gray-100 p-2 rounded-lg"><CheckCircle size={16} className="text-gray-600" /></div>
                  <div>
                    <p className="font-bold text-sm text-gray-800">Pagamento</p>
                    <p className="text-xs text-gray-500 capitalize">{props.paymentMethods.find(m => m.id === props.paymentMethod)?.label} — {props.paymentMethods.find(m => m.id === props.paymentMethod)?.sub}</p>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-500 uppercase ml-1">Observações do pedido</label>
                <textarea
                  rows={2}
                  className="w-full mt-1 p-3 bg-gray-50 rounded-xl border border-gray-200 text-sm focus:bg-white outline-none resize-none"
                  placeholder="Ex: Tocar a campainha, retirar cebola..."
                  value={props.notes}
                  onChange={e => props.setNotes(e.target.value)}
                />
              </div>
            </motion.div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="p-5 border-t border-gray-100">
          {checkoutStep < 3 ? (
            <button onClick={nextStep} disabled={!props.paymentMethods.length || !props.deliveryTypes.length} className="w-full py-4 rounded-xl text-white font-bold shadow-lg active:scale-95 transition-transform" style={{ background: theme }}>
              Continuar
            </button>
          ) : (
            <button onClick={onSubmit} disabled={submitting || !props.paymentMethods.some(m => m.id === props.paymentMethod) || !props.deliveryTypes.includes(deliveryType)} className="w-full py-4 rounded-xl text-white font-bold shadow-lg active:scale-95 transition-transform disabled:opacity-70 disabled:scale-100 flex items-center justify-center gap-2" style={{ background: theme }}>
              {submitting ? 'Processando...' : <>Confirmar Pedido <CheckCircle size={18} /></>}
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

function OrderSuccessModal({ orderNumber, trackingToken, paymentUrl, theme, onClose }: any) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white rounded-3xl p-8 max-w-sm w-full text-center relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 left-0 w-full h-2" style={{ background: theme }}></div>
        <div className="w-20 h-20 bg-green-50 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6"><CheckCircle size={40} /></div>
        <h2 className="text-2xl font-black text-gray-900 mb-2">Pedido Recebido!</h2>
        <p className="text-gray-500 text-sm mb-6">Sua solicitação foi enviada para a cozinha. Anote o número do seu pedido:</p>
        <div className="bg-gray-50 rounded-2xl p-4 mb-8">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Nº do Pedido</p>
          <p className="text-3xl font-black tracking-tight" style={{ color: theme }}>#{orderNumber}</p>
        </div>
        {paymentUrl && <a href={paymentUrl} className="block py-3 font-bold" style={{ color: theme }}>Pagar pedido</a>}
        {trackingToken && <a href={`/tracking/${trackingToken}`} className="block py-3 font-bold" style={{ color: theme }}>Acompanhar pedido</a>}
        <button onClick={onClose} className="w-full py-4 bg-gray-900 hover:bg-black text-white rounded-xl font-bold shadow-lg transition-all active:scale-95">Concluir</button>
      </motion.div>
    </motion.div>
  );
}

function VariationDrawer({ item, theme, onClose, onAddToCart }: any) {
  const variations = item.variations;
  const [selectedOption, setSelectedOption] = useState<any>(
    variations.options.length > 0 ? variations.options[0] : null
  );

  const handleAdd = () => {
    if (!selectedOption) return;
    onAddToCart({
      recipe_id: item.recipe_id,
      menu_id: item.menu_id || item.id, // Em alguns endpoints menu_id pode vir junto, se não pegarremos no back
      menu_item_id: item.id,
      variation_id: selectedOption.id,
      recipe_name: `${item.recipe_name} - ${selectedOption.name}`,
      price: selectedOption.price,
      image_url: item.image_url,
      notes: `Tamanho: ${selectedOption.name}`,
      quantity: 1
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-end justify-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: "spring", damping: 25, stiffness: 300 }}
        className="bg-white w-full max-w-md rounded-t-3xl shadow-2xl flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-3xl">
          <h3 className="font-bold text-gray-900 text-sm flex items-center gap-2">
            Escolha sua opção
          </h3>
          <button onClick={onClose} className="w-8 h-8 flex justify-center items-center rounded-full bg-white shadow-sm text-gray-400 hover:text-gray-600">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto max-h-[60vh]">
          <div className="flex gap-4 mb-6">
            {item.image_url && (
              <img src={item.image_url} alt={item.recipe_name} className="w-20 h-20 rounded-xl object-cover shadow-sm" />
            )}
            <div>
              <h4 className="font-black text-gray-800 leading-tight">{item.recipe_name}</h4>
              <p className="text-gray-400 text-xs mt-1 line-clamp-2">{item.description_override || item.recipe_description}</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <p className="font-bold text-xs uppercase tracking-widest text-gray-500 mb-3">{variations.name || 'Tamanhos'}</p>
              <div className="space-y-2">
                {variations.options.map((opt: any) => (
                  <label
                    key={opt.id}
                    onClick={() => setSelectedOption(opt)}
                    className={`flex items-center justify-between p-4 rounded-xl border-2 cursor-pointer transition-all ${selectedOption?.id === opt.id ? 'border-rose-500 bg-rose-50' : 'border-gray-100 hover:border-gray-200'}`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${selectedOption?.id === opt.id ? 'border-rose-500' : 'border-gray-300'}`}>
                        {selectedOption?.id === opt.id && <div className="w-2.5 h-2.5 rounded-full bg-rose-500" />}
                      </div>
                      <span className="font-bold text-gray-800 text-sm">{opt.name}</span>
                    </div>
                    <span className="font-black text-rose-500">{formatCurrency(Number(opt.price))}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="p-5 border-t border-gray-100 bg-white">
          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={handleAdd}
            disabled={!selectedOption}
            className="w-full py-4 rounded-xl text-white font-bold shadow-lg flex items-center justify-center gap-2 transition-all disabled:opacity-50"
            style={{ background: theme }}
          >
            Adicionar <ChevronRight size={18} />
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}
export default function PublicMenu() {
  return (
    <CartProvider>
      <PublicMenuContent />
    </CartProvider>
  );
}
