import React, { useEffect, useState, useMemo, useRef } from 'react';
import axios from 'axios';
import { CalendarBlank, Plus, Phone, MapPin, Clock, CheckCircle, XCircle, WarningCircle, CaretLeft, CaretRight, User, Package, CurrencyDollar, FileText, Trash, CreditCard, Copy, ArrowSquareOut, WhatsappLogo, Printer, Download } from '@phosphor-icons/react';
import { format, isSameDay, parseISO, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, addMonths, subMonths, isToday, isSameMonth, isBefore, startOfDay } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import { ptBR } from 'date-fns/locale';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import Select from '../components/ui/Select';
import DatePicker from '../components/ui/DatePicker';
import PageHeader from '../components/ui/PageHeader';
import { technicalPrice } from '../utils/technicalPrice';
import { formatCurrency } from '../utils/format';

interface Client {
  id: number;
  name: string;
  phone: string;
  address: string;
  is_archived?: number | boolean;
}

interface Order {
  id: number;
  client_name: string;
  delivery_date: string;
  status: 'pending' | 'completed' | 'cancelled' | 'orcamento';
  total_amount: number;
  payment_status: 'pending' | 'partial' | 'paid';
  down_payment_amount: number;
  down_payment_status: 'pending' | 'paid';
  notes: string;
}

interface ProductionBatch {
  id: number;
  order_id?: number | null;
  recipe_name: string;
  quantity: number;
  unit: string;
  production_date: string;
  status: 'planejado' | 'em_producao' | 'concluido' | 'cancelado';
}

interface Recipe {
  id: number;
  name: string;
  unit_cost: number;
  profit_margin_percent: number;
}

export default function Calendar() {
  const toast = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [direction, setDirection] = useState<'left' | 'right'>('right');
  const [confirmComplete, setConfirmComplete] = useState<Order | null>(null);
  const [completionPaymentAction, setCompletionPaymentAction] = useState<'full' | 'balance' | 'none'>('none');
  const [confirmRefund, setConfirmRefund] = useState<Order | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [payingOrderId, setPayingOrderId] = useState<number | null>(null);
  const payingOrderRef = useRef<Set<number>>(new Set());
  const submittingActionRef = useRef(false);
  const [confirmCancel, setConfirmCancel] = useState<{ id: number; name: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string } | null>(null);

  // Payment Links State
  const [generatingLink, setGeneratingLink] = useState<number | null>(null);
  const [paymentLinks, setPaymentLinks] = useState<{ [key: number]: string }>({});
  const [sharingBudget, setSharingBudget] = useState<number | null>(null);
  const [visibleUpcoming, setVisibleUpcoming] = useState(10);

  // New Order Form
  const [orderForm, setOrderForm] = useState({
    client_id: '',
    delivery_date: '',
    time: '12:00',
    notes: '',
    is_budget: false,
    use_down_payment: false,
    down_payment_type: 'percent' as 'percent' | 'fixed',
    down_payment_value: '50',
    items: [] as { recipe_id: number; quantity: number; unit_price: number }[]
  });

  const fetchData = async (targetMonth: Date) => {
    try {
      const start = format(startOfWeek(startOfMonth(targetMonth)), 'yyyy-MM-dd');
      const end = format(endOfWeek(endOfMonth(targetMonth)), 'yyyy-MM-dd');

      const [ordersRes, batchesRes, clientsRes, recipesRes] = await Promise.all([
        axios.get(`/api/orders?start=${start}&end=${end}`),
        axios.get(`/api/production/batches?start=${start}&end=${end}`),
        axios.get('/api/clients'),
        axios.get('/api/recipes')
      ]);
      setOrders(ordersRes.data);
      setBatches(batchesRes.data);
      setClients(clientsRes.data);
      setRecipes(recipesRes.data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const ordersByDay = useMemo(() => {
    const map: Record<string, any[]> = {};
    orders.forEach(order => {
      const date = order.delivery_date.split('T')[0];
      if (!map[date]) map[date] = [];
      map[date].push(order);
    });
    return map;
  }, [orders]);

  const batchesByDay = useMemo(() => {
    const map: Record<string, any[]> = {};
    batches.forEach(batch => {
      const date = batch.production_date.split('T')[0];
      if (!map[date]) map[date] = [];
      map[date].push(batch);
    });
    return map;
  }, [batches]);

  useEffect(() => {
    fetchData(currentMonth);
    const interval = setInterval(() => {
      fetchData(currentMonth);
    }, 15000);
    return () => clearInterval(interval);
  }, [currentMonth]);

  useEffect(() => {
    if (!isOrderModalOpen && !confirmComplete && !confirmCancel && !confirmDelete && !confirmRefund) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submittingAction) {
        if (confirmRefund) setConfirmRefund(null);
        else if (confirmComplete) setConfirmComplete(null);
        else if (confirmCancel) setConfirmCancel(null);
        else if (confirmDelete) setConfirmDelete(null);
        else if (isOrderModalOpen) closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOrderModalOpen, confirmComplete, confirmCancel, confirmDelete, confirmRefund, submittingAction]);

  useEffect(() => {
    if (isOrderModalOpen || confirmComplete || confirmCancel || confirmDelete) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOrderModalOpen, confirmComplete, confirmCancel, confirmDelete]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const deliveryDateTime = `${orderForm.delivery_date}T${orderForm.time}:00`;
      const total = orderForm.items.reduce((acc, item) => acc + (item.quantity * item.unit_price), 0);
      let calculatedDownPayment = 0;
      if (orderForm.use_down_payment) {
        if (orderForm.down_payment_type === 'percent') {
          calculatedDownPayment = (total * Number(orderForm.down_payment_value)) / 100;
        } else {
          calculatedDownPayment = Number(orderForm.down_payment_value);
        }
      }

      await axios.post('/api/orders', {
        ...orderForm,
        delivery_date: deliveryDateTime,
        status: orderForm.is_budget ? 'orcamento' : 'pending',
        down_payment_amount: calculatedDownPayment
      });
      closeModal();
      fetchData(currentMonth);
      toast.success('Encomenda criada com sucesso!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      toast.error('Erro ao criar pedido');
    }
  };

  const updateOrderStatus = async (id: number, status: string, payment_action?: 'full' | 'balance' | 'none') => {
    if (submittingActionRef.current) return;
    submittingActionRef.current = true;
    setSubmittingAction(true);
    try {
      await axios.put(`/api/orders/${id}/status`, status === 'completed' ? { status, payment_action: payment_action || 'none' } : { status });
      await fetchData(currentMonth);
      setConfirmComplete(null);
      setConfirmCancel(null);

      if (status === 'completed') {
        toast.success('Encomenda concluída com sucesso.');
      } else if (status === 'cancelled') {
        toast.success('Pedido cancelado com sucesso!');
      }
    } catch (error: any) {
      console.error(error);
      toast.error(error?.response?.data?.error || 'Erro ao atualizar pedido');
    } finally {
      submittingActionRef.current = false;
      setSubmittingAction(false);
    }
  };

  const handleRefundOrder = async (order: Order) => {
    if (submittingActionRef.current) return;
    submittingActionRef.current = true;
    setSubmittingAction(true);
    try {
      await axios.post(`/api/orders/${order.id}/refund`);
      toast.success('Encomenda estornada com sucesso! Lançamentos financeiros e estoque revertidos.');
      setConfirmRefund(null);
      await fetchData(currentMonth);
    } catch (error: any) {
      console.error(error);
      toast.error(error?.response?.data?.error || 'Erro ao estornar encomenda');
    } finally {
      submittingActionRef.current = false;
      setSubmittingAction(false);
    }
  };

  const markOrderPaid = async (id: number, targetStatus: 'partial' | 'paid' = 'paid') => {
    if (payingOrderRef.current.has(id)) return;
    payingOrderRef.current.add(id);
    setPayingOrderId(id);
    try {
      await axios.put(`/api/orders/${id}/status`, { payment_status: targetStatus });
      toast.success(targetStatus === 'partial' ? 'Sinal registrado com sucesso.' : 'Pagamento registrado com sucesso.');
      await fetchData(currentMonth);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || 'Erro ao registrar pagamento.');
    } finally {
      payingOrderRef.current.delete(id);
      setPayingOrderId(null);
    }
  };

  const handleDeleteOrder = async (id: number) => {
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`/api/orders/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchData(currentMonth);
      setConfirmDelete(null);
      toast.success('Encomenda excluída permanentemente!');
    } catch (error: any) {
      console.error(error);
      toast.error(error.response?.data?.error || 'Erro ao excluir encomenda');
    }
  };

  const handleGeneratePaymentLink = async (order: Order, type: 'down_payment' | 'full' = 'full') => {
    setGeneratingLink(order.id);
    try {
      const token = localStorage.getItem('token');
      const amount = type === 'down_payment'
        ? Number(order.down_payment_amount)
        : (order.payment_status === 'partial'
          ? Number(order.total_amount) - Number(order.down_payment_amount)
          : Number(order.total_amount));
      const title = type === 'down_payment'
        ? `Sinal Encomenda - ${order.client_name}`
        : (order.payment_status === 'partial' ? `Saldo Encomenda - ${order.client_name}` : `Encomenda - ${order.client_name}`);

      const res = await axios.post('/api/payments/preference', {
        orderId: order.id,
        title: title,
        unit_price: amount,
        quantity: 1,
        payment_type: type
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setPaymentLinks(prev => ({
        ...prev,
        [order.id]: res.data.init_point
      }));
      toast.success('Link de pagamento gerado com sucesso!');
    } catch (error: any) {
      console.error(error);
      const msg = error.response?.data?.error || 'Erro ao gerar link de pagamento';
      toast.error(msg);
    } finally {
      setGeneratingLink(null);
    }
  };

  const handleCompleteClick = (order: Order) => {
    setCompletionPaymentAction('none');
    setConfirmComplete(order);
  };

  const addItemToOrder = () => {
    if (recipes.length === 0) {
      toast.error('Você precisa cadastrar pelo menos uma receita antes de criar uma encomenda!');
      return;
    }
    const recipe = recipes[0];
    const price = Number(technicalPrice(Number(recipe.unit_cost), Number(recipe.profit_margin_percent), Number((recipe as any).tax_percentage || 0)).toFixed(2));
    setOrderForm(prev => ({
      ...prev,
      items: [...prev.items, { recipe_id: recipe.id, quantity: 1, unit_price: price }]
    }));
  };

  const updateOrderItem = (index: number, field: string, value: any) => {
    const newItems = [...orderForm.items];
    const item = newItems[index];

    if (field === 'recipe_id') {
      const recipe = recipes.find(r => r.id === Number(value));
      if (recipe) {
        item.recipe_id = recipe.id;
        item.unit_price = Number(technicalPrice(Number(recipe.unit_cost), Number(recipe.profit_margin_percent), Number((recipe as any).tax_percentage || 0)).toFixed(2));
      }
    } else {
      (item as any)[field] = value;
    }

    setOrderForm(prev => ({ ...prev, items: newItems }));
  };

  const removeOrderItem = (index: number) => {
    setOrderForm(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  };

  const handleShareBudget = async (order: Order) => {
    setSharingBudget(order.id);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`/api/orders/${order.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      let fullOrder = res.data;
      if (!fullOrder) return;

      if (fullOrder['0'] && !fullOrder.client_name) {
        fullOrder = { ...fullOrder['0'], items: fullOrder.items };
      }

      let phone = (fullOrder.client_phone || '').replace(/\D/g, '');
      if (phone.length > 0 && !phone.startsWith('55')) {
        phone = '55' + phone;
      }

      const itemsList = fullOrder.items
        ?.map((i: any) => `• *${Number(i.quantity)}x ${i.recipe_name}* - R$ ${(Number(i.quantity) * Number(i.unit_price)).toFixed(2)}`)
        .join('\n') || '';

      let dDate = new Date();
      if (fullOrder.delivery_date) {
        if (fullOrder.delivery_date instanceof Date) {
          dDate = fullOrder.delivery_date;
        } else {
          const sDate = String(fullOrder.delivery_date);
          const pDate = parseISO(sDate);
          dDate = isNaN(pDate.getTime()) ? new Date(sDate) : pDate;
        }
      }

      const formattedDate = format(dDate, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });

      let paymentInfo = '';
      if (fullOrder.down_payment_amount > 0) {
        paymentInfo = `\n*Sinal solicitado:* R$ ${Number(fullOrder.down_payment_amount).toFixed(2)}\n*Saldo restante:* R$ ${(Number(fullOrder.total_amount) - Number(fullOrder.down_payment_amount)).toFixed(2)}\n`;
      }

      const message = `Olá *${fullOrder.client_name}*! 🌸\n\nSegue o orçamento do seu pedido:\n\n*Pedido:* #${fullOrder.id}\n*Data:* ${formattedDate}\n\n*Itens:*\n${itemsList}\n\n*Valor Total:* R$ ${Number(fullOrder.total_amount).toFixed(2)}\n${paymentInfo}\n${fullOrder.notes ? `*Observações:*\n${fullOrder.notes}\n\n` : ''}Podemos confirmar este pedido? 😊`;

      const encodedMessage = encodeURIComponent(message);
      window.open(`https://wa.me/${phone}?text=${encodedMessage}`, '_blank');
      toast.success('WhatsApp aberto!');
    } catch (error) {
      console.error('Erro ao compartilhar:', error);
      toast.error('Erro ao preparar compartilhamento do orçamento');
    } finally {
      setSharingBudget(null);
    }
  };

  const handleDownloadBudgetPDF = async (order: Order) => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`/api/orders/${order.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      let fullOrder = res.data;
      if (!fullOrder) return;
      if (fullOrder['0'] && !fullOrder.client_name) {
        fullOrder = { ...fullOrder['0'], items: fullOrder.items };
      }

      const itemsHtml = fullOrder.items
        ?.map((i: any) => `
          <tr>
            <td style="padding: 12px; border-bottom: 1px solid #eee;">${Number(i.quantity)}x ${i.recipe_name}</td>
            <td style="padding: 12px; border-bottom: 1px solid #eee; text-align: right;">R$ ${Number(i.unit_price).toFixed(2)}</td>
            <td style="padding: 12px; border-bottom: 1px solid #eee; text-align: right; font-weight: bold;">R$ ${(Number(i.quantity) * Number(i.unit_price)).toFixed(2)}</td>
          </tr>
        `).join('') || '';

      const dDate = fullOrder.delivery_date ? parseISO(String(fullOrder.delivery_date)) : new Date();
      const formattedDate = format(dDate, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });

      const printWindow = window.open('', '_blank');
      if (!printWindow) return;

      printWindow.document.write(`
        <html>
          <head>
            <title>Orçamento #${fullOrder.id} - ${fullOrder.client_name}</title>
            <style>
              body { font-family: sans-serif; color: #333; line-height: 1.6; padding: 40px; }
              .header { text-align: center; margin-bottom: 40px; border-bottom: 2px solid #fecdd3; padding-bottom: 20px; }
              .title { font-size: 24px; font-weight: bold; color: #e11d48; margin-bottom: 5px; }
              .info { margin-bottom: 30px; display: grid; grid-template-cols: 1fr 1fr; gap: 20px; }
              .info-box { background: #f9fafb; padding: 15px; border-radius: 8px; }
              .info-label { font-size: 12px; color: #666; font-weight: bold; text-transform: uppercase; margin-bottom: 5px; }
              table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
              th { background: #f9fafb; padding: 12px; text-align: left; font-size: 12px; text-transform: uppercase; color: #666; }
              .total { text-align: right; font-size: 20px; font-weight: black; color: #000; margin-top: 20px; }
              .notes { margin-top: 40px; padding: 20px; background: #fffbeb; border: 1px solid #fef3c7; border-radius: 8px; font-size: 14px; }
              .footer { margin-top: 60px; text-align: center; font-size: 12px; color: #999; }
              @media print { .no-print { display: none; } }
            </style>
          </head>
          <body>
            <div class="header">
              <div class="title">ORÇAMENTO DE ENCOMENDA</div>
              <div>#${fullOrder.id}</div>
            </div>
            
            <div class="info">
              <div class="info-box">
                <div class="info-label">Cliente</div>
                <div style="font-weight: bold; font-size: 18px;">${fullOrder.client_name}</div>
                <div style="font-size: 14px; color: #666;">${fullOrder.client_phone || ''}</div>
              </div>
              <div class="info-box">
                <div class="info-label">Entrega Prevista</div>
                <div style="font-weight: bold; font-size: 18px;">${formattedDate}</div>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Descrição do Item</th>
                  <th style="text-align: right;">Unitário</th>
                  <th style="text-align: right;">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                ${itemsHtml}
              </tbody>
            </table>

            <div class="total">
              TOTAL ESTIMADO: <span style="color: #e11d48;">R$ ${Number(fullOrder.total_amount).toFixed(2)}</span>
            </div>

            ${fullOrder.notes ? `
              <div class="notes">
                <div class="info-label" style="color: #b45309;">Observações Gerais</div>
                ${fullOrder.notes.replace(/\n/g, '<br>')}
              </div>
            ` : ''}

            <div class="footer">
              Este é um orçamento preliminar sujeito a confirmação de disponibilidade.<br>
              © ${new Date().getFullYear()} - Gerado via Sistema
            </div>
          </body>
        </html>
      `);
      printWindow.document.close();
      setTimeout(() => {
        printWindow.print();
      }, 500);

    } catch (error) {
      console.error(error);
      toast.error('Erro ao gerar PDF');
    }
  };

  const pendingOrders = useMemo(() => orders.filter(o => o.status === 'pending'), [orders]);
  const upcomingOrders = useMemo(() => pendingOrders.slice(0, visibleUpcoming), [pendingOrders, visibleUpcoming]);
  const budgetOrders = useMemo(() => orders.filter(o => o.status === 'orcamento').slice(0, 15), [orders]);
  const completedOrders = useMemo(() => orders.filter(o => o.status === 'completed').slice(0, 30), [orders]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 0 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 0 });

    const days: Date[] = [];
    let day = startDate;
    while (day <= endDate) {
      days.push(day);
      day = addDays(day, 1);
    }
    return days;
  }, [currentMonth]);

  const previousMonth = () => {
    setDirection('left');
    setCurrentMonth(subMonths(currentMonth, 1));
  };

  const nextMonth = () => {
    setDirection('right');
    setCurrentMonth(addMonths(currentMonth, 1));
  };

  const handleDayClick = (day: Date) => {
    const today = startOfDay(new Date());
    const clickedDay = startOfDay(day);

    if (isBefore(clickedDay, today)) {
      toast.error('Não é possível criar encomendas em datas passadas');
      return;
    }

    if (isSameMonth(day, currentMonth)) {
      setSelectedDate(day);
      setOrderForm({
        ...orderForm,
        delivery_date: formatInTimeZone(day, 'America/Sao_Paulo', 'yyyy-MM-dd')
      });
      setIsOrderModalOpen(true);
    }
  };

  const closeModal = () => {
    setIsOrderModalOpen(false);
    setSelectedDate(null);
    setOrderForm({
      client_id: '',
      delivery_date: '',
      time: '12:00',
      notes: '',
      is_budget: false,
      use_down_payment: false,
      down_payment_type: 'percent',
      down_payment_value: '50',
      items: []
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agenda de Encomendas"
        subtitle="Gerencie seus pedidos e entregas"
        action={{
          label: "Nova Encomenda",
          onClick: () => setIsOrderModalOpen(true),
          icon: Plus
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Column */}
        <div className="lg:col-span-9 space-y-6">
          {/* Calendar View */}
          <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] p-4 sm:p-6 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between mb-4 sm:mb-6">
              <h3 className="font-semibold text-[var(--ad-text)] text-lg capitalize">
                {formatInTimeZone(currentMonth, 'America/Sao_Paulo', "MMMM 'de' yyyy", { locale: ptBR })}
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={previousMonth}
                  className="p-2 hover:bg-[var(--ad-surface-alt)] rounded-md border border-[var(--ad-border)] text-[var(--ad-text-secondary)] transition-colors"
                >
                  <CaretLeft size={16} />
                </button>
                <button
                  onClick={nextMonth}
                  className="p-2 hover:bg-[var(--ad-surface-alt)] rounded-md border border-[var(--ad-border)] text-[var(--ad-text-secondary)] transition-colors"
                >
                  <CaretRight size={16} />
                </button>
              </div>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={formatInTimeZone(currentMonth, 'America/Sao_Paulo', 'yyyy-MM')}
                initial={{ opacity: 0, x: direction === 'right' ? 20 : -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction === 'right' ? -20 : 20 }}
                transition={{ duration: 0.2 }}
              >
                {/* Mobile Compact Calendar */}
                <div className="md:hidden">
                  <div className="grid grid-cols-7 gap-1 mb-2">
                    {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((day, idx) => (
                      <div key={idx} className="text-center text-[10px] font-semibold text-[var(--ad-text-muted)] py-1">
                        {day}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {calendarDays.map((day, i) => {
                      const dateKey = format(day, 'yyyy-MM-dd');
                      const dayOrders = (ordersByDay[dateKey] || []).filter(order => order.status === 'pending');
                      const dayBatches = (batchesByDay[dateKey] || []).filter(batch => batch.status === 'planejado' || batch.status === 'em_producao');
                      const hasOrders = dayOrders.length > 0;
                      const hasBatches = dayBatches.length > 0;
                      const dayIsToday = isToday(day);
                      const isCurrentMonth = isSameMonth(day, currentMonth);
                      const isPast = isBefore(startOfDay(day), startOfDay(new Date()));

                      return (
                        <motion.div
                          key={i}
                          whileTap={{ scale: isPast || !isCurrentMonth ? 1 : 0.95 }}
                          onClick={() => !isPast && isCurrentMonth && handleDayClick(day)}
                          className={`relative p-2 rounded-md text-center transition-all min-h-[40px] flex flex-col items-center justify-center
                            ${isPast ? 'opacity-30 cursor-not-allowed' : isCurrentMonth ? 'cursor-pointer' : 'cursor-default opacity-30'}
                            ${dayIsToday ? 'bg-[var(--ad-primary)] text-white' : 'bg-[var(--ad-surface-alt)]'}
                            ${(hasOrders || hasBatches) && !isPast && !dayIsToday && 'bg-rose-100 border border-rose-200'}
                          `}
                        >
                          <div className={`text-xs font-semibold ${dayIsToday ? 'text-white' : hasOrders ? 'text-rose-700' : 'text-[var(--ad-text)]'}`}>
                            {formatInTimeZone(day, 'America/Sao_Paulo', 'd')}
                          </div>
                          <div className="flex justify-center gap-0.5 mt-0.5">
                            {hasOrders && <div className={`w-1 h-1 rounded-full ${dayIsToday ? 'bg-white' : 'bg-rose-500'}`}></div>}
                            {hasBatches && <div className={`w-1 h-1 rounded-full ${dayIsToday ? 'bg-white' : 'bg-blue-500'}`}></div>}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>

                {/* Desktop Calendar */}
                <div className="hidden md:block">
                  <div className="grid grid-cols-7 gap-2 mb-2">
                    {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day) => (
                      <div key={day} className="text-center text-[11px] font-semibold text-[var(--ad-text-muted)] uppercase py-2">
                        {day}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-2">
                    {calendarDays.map((day, i) => {
                      const dateKey = format(day, 'yyyy-MM-dd');
                      const dayOrders = (ordersByDay[dateKey] || []).filter(order => order.status === 'pending');
                      const dayBatches = (batchesByDay[dateKey] || []).filter(batch => batch.status === 'planejado' || batch.status === 'em_producao');
                      const hasOrders = dayOrders.length > 0;
                      const hasBatches = dayBatches.length > 0;
                      const dayIsToday = isToday(day);
                      const isCurrentMonth = isSameMonth(day, currentMonth);
                      const isPast = isBefore(startOfDay(day), startOfDay(new Date()));

                      return (
                        <motion.div
                          key={i}
                          onClick={() => !isPast && handleDayClick(day)}
                          className={`relative p-2 rounded-md border text-center transition-colors min-h-[70px] flex flex-col items-center justify-start
                            ${isPast ? 'opacity-30 cursor-not-allowed border-[var(--ad-border-subtle)] bg-[var(--ad-surface-alt)]' : 'cursor-pointer hover:bg-[var(--ad-surface-alt)]'}
                            ${dayIsToday ? 'border-[var(--ad-primary)] bg-[var(--ad-surface)]' : 'border-[var(--ad-border)] bg-[var(--ad-surface)]'}
                            ${!isCurrentMonth && 'opacity-40'}
                          `}
                        >
                          <div className={`text-xs font-semibold ${dayIsToday ? 'text-[var(--ad-primary)]' : 'text-[var(--ad-text)]'}`}>
                            {formatInTimeZone(day, 'America/Sao_Paulo', 'd')}
                          </div>
                          <div className="flex flex-col items-center w-full mt-1 gap-1">
                            {hasOrders && (
                              <div className="w-full flex items-center justify-center gap-1 bg-rose-50 px-1 py-0.5 rounded text-[9px] font-medium text-rose-700 truncate">
                                <span>{dayOrders.length} {dayOrders.length === 1 ? 'Pedido' : 'Pedidos'}</span>
                              </div>
                            )}
                            {hasBatches && (
                              <div className="w-full flex items-center justify-center gap-1 bg-blue-50 px-1 py-0.5 rounded text-[9px] font-medium text-blue-700 truncate mt-0.5">
                                <span>{dayBatches.length} {dayBatches.length === 1 ? 'Lote' : 'Lotes'}</span>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Upcoming Orders */}
          <div className="space-y-4">
            <h3 className="font-semibold text-[var(--ad-text)] text-sm flex items-center gap-2">
              <Clock size={16} className="text-[var(--ad-text-secondary)]" /> Próximas Entregas
            </h3>

            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1 custom-scrollbar">
              {upcomingOrders.length === 0 ? (
                <div className="bg-[var(--ad-surface)] p-8 rounded-lg border border-[var(--ad-border)] text-center">
                  <CalendarBlank size={32} className="mx-auto mb-3 text-[var(--ad-text-disabled)]" />
                  <p className="text-[var(--ad-text-secondary)] text-sm font-medium">Nenhuma encomenda pendente.</p>
                </div>
              ) : (
                upcomingOrders.map(order => (
                  <div key={order.id} className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] overflow-hidden flex flex-col sm:flex-row hover:border-[var(--ad-border-hover)] transition-colors">
                    {/* Info */}
                    <div className="p-4 sm:w-[65%] flex flex-col justify-between border-b sm:border-b-0 sm:border-r border-[var(--ad-border-subtle)]">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-3">
                          <span className="bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)] text-[10px] font-medium px-2 py-1 rounded border border-[var(--ad-border)] flex items-center gap-1">
                            <CalendarBlank size={12} />
                            {formatInTimeZone(parseISO(order.delivery_date), 'America/Sao_Paulo', "dd 'de' MMM", { locale: ptBR })}
                          </span>
                          <span className="bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)] text-[10px] font-medium px-2 py-1 rounded border border-[var(--ad-border)] flex items-center gap-1">
                            <Clock size={12} />
                            {formatInTimeZone(parseISO(order.delivery_date), 'America/Sao_Paulo', "HH:mm")}
                          </span>
                          <button
                            onClick={() => setConfirmDelete({ id: order.id, name: order.client_name })}
                            className="ml-auto text-[var(--ad-text-muted)] hover:text-red-600 p-1 rounded hover:bg-red-50 transition-colors"
                            title="Excluir encomenda"
                          >
                            <Trash size={14} />
                          </button>
                        </div>

                        <h4 className="text-sm font-semibold text-[var(--ad-text)] truncate">{order.client_name}</h4>
                        
                        {/* Status Produção */}
                        {(() => {
                          const orderBatch = batches.find(b => b.order_id === order.id);
                          if (!orderBatch) return null;
                          return (
                            <div className="mt-2 flex items-center gap-2 bg-[var(--ad-surface-alt)] p-2 rounded-md border border-[var(--ad-border-subtle)]">
                              <span className="text-[10px] font-semibold text-[var(--ad-text-muted)] uppercase tracking-wider">Cozinha:</span>
                              {orderBatch.status === 'concluido' ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-green-100 text-green-700">
                                  Finalizada
                                </span>
                              ) : orderBatch.status === 'em_producao' ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-700">
                                  Produzindo...
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-[var(--ad-surface)] text-[var(--ad-text-secondary)] border border-[var(--ad-border)]">
                                  Aguardando Lote
                                </span>
                              )}
                            </div>
                          );
                        })()}

                        {order.notes && (
                          <div className="bg-amber-50 rounded-md p-2 mt-3 border border-amber-100">
                            <p className="text-amber-800 text-[11px] leading-relaxed flex items-start gap-1.5">
                              <FileText size={14} className="shrink-0 text-amber-500 mt-0.5" />
                              <span>{order.notes}</span>
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Ações */}
                    <div className="p-4 sm:w-[35%] flex flex-col items-center justify-center bg-[var(--ad-surface-alt)]">
                      <div className="text-center w-full mb-3">
                        <span className="text-[9px] font-bold text-[var(--ad-text-muted)] uppercase tracking-wider mb-0.5 block">Total</span>
                        <span className="text-lg font-semibold text-[var(--ad-text)] tabular-nums">
                          {formatCurrency(Number(order.total_amount || 0))}
                        </span>
                        
                        {order.down_payment_amount > 0 && order.payment_status !== 'paid' && (
                          <div className="mt-2 flex justify-between items-center bg-[var(--ad-surface)] px-2 py-1.5 rounded border border-[var(--ad-border-subtle)]">
                            <span className="text-[9px] text-[var(--ad-text-secondary)] font-medium">
                              {order.payment_status === 'partial' ? 'Falta (saldo):' : 'Sinal (entrada):'}
                            </span>
                            <span className="text-[10px] font-semibold text-[var(--ad-text)] tabular-nums">
                              {formatCurrency(order.payment_status === 'partial'
                                ? (Number(order.total_amount) - Number(order.down_payment_amount))
                                : Number(order.down_payment_amount))}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col w-full gap-1.5">
                        {['pending', 'partial'].includes(order.payment_status) && order.status !== 'cancelled' && order.status !== 'orcamento' && (
                          Number(order.down_payment_amount) > 0 ? (
                            <div className="flex w-full gap-1.5">
                              {order.payment_status === 'pending' ? (
                                <button
                                  type="button"
                                  disabled={payingOrderId === order.id}
                                  onClick={() => markOrderPaid(order.id, 'partial')}
                                  className="flex-1 py-1.5 rounded border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 text-[10px] font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {payingOrderId === order.id ? 'Salvando...' : 'Marcar Sinal Pago'}
                                </button>
                              ) : (
                                <span className="flex-1 py-1.5 rounded border border-emerald-200 bg-emerald-50/60 text-emerald-700 text-[10px] font-semibold text-center select-none cursor-default">
                                  Sinal Pago ✓
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={payingOrderId === order.id}
                                onClick={() => markOrderPaid(order.id, 'paid')}
                                className="flex-1 py-1.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-[10px] font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {payingOrderId === order.id
                                  ? 'Salvando...'
                                  : order.payment_status === 'partial'
                                    ? 'Marcar Saldo Pago'
                                    : 'Marcar Total Pago'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={payingOrderId === order.id}
                              onClick={() => markOrderPaid(order.id, 'paid')}
                              className="py-1.5 rounded border text-xs font-medium hover:bg-[var(--ad-surface)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {payingOrderId === order.id ? 'Salvando...' : 'Marcar como Pago'}
                            </button>
                          )
                        )}
                        <div className="flex w-full gap-1.5">
                          {order.payment_status === 'pending' && order.down_payment_amount > 0 && (
                            <button
                              onClick={() => handleGeneratePaymentLink(order, 'down_payment')}
                              disabled={generatingLink === order.id}
                              className="flex-1 py-1.5 rounded bg-[var(--ad-surface)] text-[var(--ad-text-secondary)] border border-[var(--ad-border)] text-[10px] font-medium hover:bg-[var(--ad-surface-alt)] transition-colors flex items-center justify-center gap-1"
                            >
                              <CurrencyDollar size={12} /> Cobrar Sinal
                            </button>
                          )}
                          <button
                            onClick={() => handleGeneratePaymentLink(order, 'full')}
                            disabled={generatingLink === order.id}
                            className="flex-1 py-1.5 rounded bg-[var(--ad-surface)] text-[var(--ad-primary)] border border-[var(--ad-primary)] text-[10px] font-medium hover:bg-rose-50 transition-colors flex items-center justify-center gap-1"
                          >
                            <CurrencyDollar size={12} /> {order.payment_status === 'partial' ? 'Cobrar Saldo' : 'Cobrar Total'}
                          </button>
                        </div>
                        <div className="flex w-full gap-1.5">
                          <button
                            onClick={() => setConfirmCancel({ id: order.id, name: order.client_name })}
                            className="w-1/3 py-1.5 text-[10px] font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded transition-colors"
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={() => handleCompleteClick(order)}
                            className="w-2/3 py-1.5 bg-green-600 text-white text-[10px] font-medium rounded hover:bg-green-700 transition-colors flex items-center justify-center gap-1"
                          >
                            <CheckCircle size={12} /> Concluir
                          </button>
                        </div>
                      </div>

                      {paymentLinks[order.id] && (
                        <div className="mt-3 w-full bg-[var(--ad-surface)] p-2 rounded border border-blue-100 flex flex-col gap-1.5">
                          <span className="text-[9px] font-bold text-blue-600 uppercase tracking-wider">Link Gerado</span>
                          <div className="flex gap-1">
                            <input
                              type="text"
                              value={paymentLinks[order.id]}
                              readOnly
                              className="w-full text-[10px] p-1 bg-[var(--ad-surface-alt)] border border-[var(--ad-border-subtle)] rounded text-[var(--ad-text)] outline-none"
                            />
                            <button
                              onClick={() => { navigator.clipboard.writeText(paymentLinks[order.id]); toast.success('Link copiado!'); }}
                              className="p-1.5 bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)] rounded hover:bg-gray-200 transition-colors"
                            >
                              <Copy size={12} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
              {pendingOrders.length > visibleUpcoming && (
                <div className="flex justify-center pt-2">
                  <button
                    onClick={() => setVisibleUpcoming(prev => prev + 5)}
                    className="text-xs font-medium text-[var(--ad-text-secondary)] hover:text-[var(--ad-primary)] transition-colors"
                  >
                    Ver mais {pendingOrders.length - visibleUpcoming > 5 ? '5' : pendingOrders.length - visibleUpcoming} pedidos
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Orçamentos */}
          {budgetOrders.length > 0 && (
            <div className="space-y-4 pt-4 border-t border-[var(--ad-border-subtle)]">
              <h3 className="font-semibold text-[var(--ad-text)] text-sm flex items-center gap-2">
                <FileText size={16} className="text-[var(--ad-text-secondary)]" /> Orçamentos Pendentes
              </h3>

              <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1 custom-scrollbar">
                {budgetOrders.map(order => (
                  <div key={order.id} className="bg-[var(--ad-surface)] rounded-lg border border-amber-200 overflow-hidden flex flex-col sm:flex-row hover:border-amber-300 transition-colors">
                    <div className="p-4 sm:w-[65%] flex flex-col justify-between border-b sm:border-b-0 sm:border-r border-amber-100">
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="bg-amber-100 text-amber-800 text-[10px] font-medium px-2 py-0.5 rounded uppercase tracking-wider">Orçamento</span>
                          <span className="text-[10px] text-[var(--ad-text-secondary)]">{formatInTimeZone(parseISO(order.delivery_date), 'America/Sao_Paulo', "dd/MM/yyyy HH:mm")}</span>
                        </div>
                        <h4 className="text-sm font-semibold text-[var(--ad-text)]">{order.client_name}</h4>
                        {order.notes && <p className="text-[11px] text-[var(--ad-text-secondary)] mt-1 truncate">{order.notes}</p>}
                      </div>
                    </div>
                    <div className="p-4 sm:w-[35%] flex flex-col items-center justify-center bg-amber-50/50">
                      <span className="text-sm font-semibold text-[var(--ad-text)] tabular-nums mb-3">{formatCurrency(Number(order.total_amount || 0))}</span>
                      <div className="flex w-full gap-1.5 flex-wrap">
                        <button onClick={() => handleDownloadBudgetPDF(order)} className="flex-1 py-1.5 bg-[var(--ad-surface)] border border-amber-200 text-amber-700 rounded text-[10px] font-medium hover:bg-amber-100 transition-colors flex items-center justify-center gap-1">
                          <Printer size={12} /> PDF
                        </button>
                        <button onClick={() => handleShareBudget(order)} disabled={sharingBudget === order.id} className="flex-1 py-1.5 bg-[#25D366] text-white rounded text-[10px] font-medium hover:bg-[#1DA851] transition-colors flex items-center justify-center gap-1">
                          <WhatsappLogo size={12} weight="fill" /> Enviar
                        </button>
                        <div className="w-full flex gap-1.5 mt-1">
                          <button onClick={() => setConfirmCancel({ id: order.id, name: order.client_name })} className="w-1/3 py-1.5 text-[10px] font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded transition-colors">Recusar</button>
                          <button onClick={() => updateOrderStatus(order.id, 'pending')} className="w-2/3 py-1.5 bg-amber-500 text-white text-[10px] font-medium rounded hover:bg-amber-600 transition-colors">Aprovar Orçamento</button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Encomendas Concluídas */}
          {completedOrders.length > 0 && (
            <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] overflow-hidden">
              <div className="p-4 border-b border-[var(--ad-border)] flex items-center justify-between bg-[var(--ad-surface-alt)]">
                <div className="flex items-center gap-2">
                  <CheckCircle size={18} className="text-emerald-600" />
                  <h3 className="text-sm font-semibold text-[var(--ad-text)]">Concluídas ({completedOrders.length})</h3>
                </div>
                <span className="text-[11px] text-[var(--ad-text-secondary)]">Estorne para reverter financeiro e estoque</span>
              </div>
              <div className="divide-y divide-[var(--ad-border-subtle)]">
                {completedOrders.map(order => (
                  <div key={order.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--ad-surface-alt)]/50 transition-colors">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[var(--ad-text)] truncate">{order.client_name}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          order.payment_status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : order.payment_status === 'partial'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                        }`}>
                          {order.payment_status === 'paid' ? 'Pago' : order.payment_status === 'partial' ? 'Sinal Pago' : 'Pagamento Pendente'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--ad-text-secondary)] mt-0.5">
                        #{order.id} · Entrega: {format(parseISO(order.delivery_date), 'dd/MM/yyyy')} · Total: R$ {Number(order.total_amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {order.payment_status !== 'paid' && (
                        <button
                          onClick={() => markOrderPaid(order.id)}
                          className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                        >
                          Marcar Pago
                        </button>
                      )}
                      <button
                        onClick={() => setConfirmRefund(order)}
                        className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-colors"
                      >
                        Estornar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar Summary */}
        <div className="lg:col-span-3 space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
            <div className="bg-[var(--ad-surface)] rounded-lg p-4 border border-[var(--ad-border)] text-center">
              <span className="text-[10px] font-bold text-[var(--ad-text-secondary)] uppercase tracking-wider block mb-1">Entregas do Mês</span>
              <span className="text-xl font-semibold text-[var(--ad-text)] tabular-nums">
                {orders.filter(o => (o.status === 'pending' || o.status === 'completed') && isSameMonth(parseISO(o.delivery_date), currentMonth)).length}
              </span>
              <span className="text-[10px] text-[var(--ad-text-muted)] block mt-0.5">
                {orders.filter(o => o.status === 'completed' && isSameMonth(parseISO(o.delivery_date), currentMonth)).length} concluída(s)
              </span>
            </div>
            <div className="bg-[var(--ad-surface)] rounded-lg p-4 border border-[var(--ad-border)] text-center">
              <span className="text-[10px] font-bold text-[var(--ad-text-secondary)] uppercase tracking-wider block mb-1">Orçamentos</span>
              <span className="text-xl font-semibold text-[var(--ad-text)] tabular-nums">
                {budgetOrders.length}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <AnimatePresence>
        {isOrderModalOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[100] p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[var(--ad-surface)] w-full max-w-lg rounded-xl shadow-xl flex flex-col max-h-[90vh]"
            >
              <div className="flex-shrink-0 flex items-center justify-between p-5 border-b border-[var(--ad-border)]">
                <div>
                  <h3 className="text-base font-semibold text-[var(--ad-text)]">Nova Encomenda</h3>
                  <p className="text-[11px] text-[var(--ad-text-muted)] mt-0.5">{selectedDate ? formatInTimeZone(selectedDate, 'America/Sao_Paulo', "dd 'de' MMMM", { locale: ptBR }) : 'Preencha os dados do pedido'}</p>
                </div>
                <button onClick={closeModal} className="p-1.5 hover:bg-[var(--ad-surface-alt)] rounded-md text-[var(--ad-text-muted)] transition-colors"><XCircle size={18} /></button>
              </div>

              <div className="overflow-y-auto p-5 custom-scrollbar">
                <form id="new-order-form" onSubmit={handleCreateOrder} className="space-y-5">
                  <div className="space-y-3">
                    <Select
                      label="Cliente"
                      required
                      value={orderForm.client_id}
                      onChange={(value) => setOrderForm({ ...orderForm, client_id: value })}
                      options={[
                        { value: 'balcao', label: 'Venda Rápida (Balcão)' },
                        ...clients.filter(c => !c.is_archived && !c.name.includes('Balcão') && !c.name.includes('Balcao')).map(c => ({ value: c.id.toString(), label: c.name }))
                      ]}
                      placeholder="Selecione o cliente..."
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <DatePicker
                          label="Data"
                          required
                          value={orderForm.delivery_date}
                          onChange={(value) => setOrderForm({ ...orderForm, delivery_date: value })}
                          minDate={format(new Date(), 'yyyy-MM-dd')}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Hora *</label>
                        <input
                          type="time"
                          value={orderForm.time}
                          onChange={(e) => setOrderForm({ ...orderForm, time: e.target.value })}
                          className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] focus:border-[var(--ad-primary)] outline-none text-sm font-medium transition-colors"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[var(--ad-border-subtle)] pt-4">
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="text-xs font-semibold text-[var(--ad-text-secondary)] uppercase tracking-wider">Itens</h4>
                      <button type="button" onClick={addItemToOrder} className="text-[11px] font-medium text-[var(--ad-primary)] hover:text-[var(--ad-primary-hover)] flex items-center gap-1">
                        <Plus size={12} weight="bold" /> Adicionar
                      </button>
                    </div>

                    <div className="space-y-3">
                      {orderForm.items.map((item, index) => (
                        <div key={index} className="bg-[var(--ad-surface-alt)] p-3 rounded-md border border-[var(--ad-border-subtle)] flex gap-2 items-start">
                          <div className="flex-1 space-y-2">
                            <Select
                              label="Receita"
                              value={item.recipe_id.toString()}
                              onChange={(value) => updateOrderItem(index, 'recipe_id', value)}
                              options={recipes.map(r => ({ value: r.id.toString(), label: r.name }))}
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-[10px] text-[var(--ad-text-secondary)] mb-0.5 block">Qtd.</label>
                                <input type="number" min="1" value={item.quantity} onChange={(e) => updateOrderItem(index, 'quantity', e.target.value)} className="w-full p-1.5 text-xs border border-[var(--ad-border)] rounded bg-[var(--ad-surface)] outline-none" />
                              </div>
                              <div>
                                <label className="text-[10px] text-[var(--ad-text-secondary)] mb-0.5 block">Preço (R$)</label>
                                <input type="number" step="0.01" value={item.unit_price} onChange={(e) => updateOrderItem(index, 'unit_price', e.target.value)} className="w-full p-1.5 text-xs border border-[var(--ad-border)] rounded bg-[var(--ad-surface)] outline-none" />
                              </div>
                            </div>
                          </div>
                          <button type="button" onClick={() => removeOrderItem(index)} className="p-1.5 text-red-500 hover:bg-red-50 rounded mt-5">
                            <Trash size={14} />
                          </button>
                        </div>
                      ))}
                      {orderForm.items.length === 0 && (
                        <p className="text-[11px] text-[var(--ad-text-muted)] text-center py-4 bg-[var(--ad-surface-alt)] rounded-md border border-dashed border-[var(--ad-border)]">Nenhum item adicionado.</p>
                      )}
                    </div>
                    {orderForm.items.length > 0 && (
                      <div className="mt-3 flex justify-between items-center font-semibold text-[var(--ad-text)] text-sm">
                        <span>Total:</span>
                        <span>{formatCurrency(orderForm.items.reduce((a, b) => a + (b.quantity * b.unit_price), 0))}</span>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-[var(--ad-border-subtle)] pt-4 space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-[var(--ad-text-secondary)] mb-1">Observações</label>
                      <textarea value={orderForm.notes || ''} onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })} rows={2} className="w-full px-3 py-2 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] outline-none resize-none text-xs" />
                    </div>
                    
                    <label className="flex items-center gap-2 cursor-pointer bg-[var(--ad-surface-alt)] p-2 rounded-md border border-[var(--ad-border-subtle)]">
                      <input type="checkbox" checked={orderForm.is_budget} onChange={(e) => setOrderForm({ ...orderForm, is_budget: e.target.checked })} className="w-3.5 h-3.5 rounded text-[var(--ad-primary)]" />
                      <span className="text-[11px] font-medium text-[var(--ad-text)]">Salvar apenas como Orçamento</span>
                    </label>

                    <div className="bg-[var(--ad-surface-alt)] p-3 rounded-md border border-[var(--ad-border-subtle)]">
                      <label className="flex items-center gap-2 cursor-pointer mb-2">
                        <input type="checkbox" checked={orderForm.use_down_payment} onChange={(e) => setOrderForm({ ...orderForm, use_down_payment: e.target.checked })} className="w-3.5 h-3.5 rounded text-amber-500" />
                        <span className="text-[11px] font-medium text-[var(--ad-text)]">Solicitar Sinal (entrada)</span>
                      </label>
                      {orderForm.use_down_payment && (
                        <div className="flex gap-2 mt-2 pt-2 border-t border-[var(--ad-border)]">
                          <select value={orderForm.down_payment_type} onChange={(e) => setOrderForm({ ...orderForm, down_payment_type: e.target.value as any })} className="text-xs p-1.5 border border-[var(--ad-border)] rounded bg-[var(--ad-surface)] outline-none">
                            <option value="percent">%</option>
                            <option value="fixed">R$</option>
                          </select>
                          <input type="number" value={orderForm.down_payment_value} onChange={(e) => setOrderForm({ ...orderForm, down_payment_value: e.target.value })} className="flex-1 text-xs p-1.5 border border-[var(--ad-border)] rounded bg-[var(--ad-surface)] outline-none" />
                        </div>
                      )}
                    </div>
                  </div>
                </form>
              </div>

              <div className="flex-shrink-0 p-4 border-t border-[var(--ad-border)] flex gap-3">
                <button type="button" onClick={closeModal} className="flex-1 py-2 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded-md font-medium text-xs hover:bg-[var(--ad-surface-alt)] transition-colors">Cancelar</button>
                <button type="submit" form="new-order-form" disabled={orderForm.items.length === 0 || !orderForm.client_id} className="flex-1 py-2 bg-[var(--ad-primary)] text-white rounded-md font-medium text-xs hover:bg-[var(--ad-primary-hover)] transition-colors disabled:opacity-50">Agendar Encomenda</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmComplete && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[200] p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-[var(--ad-surface)] rounded-xl w-full max-w-md shadow-xl p-6">
              <div className="text-center mb-4">
                <CheckCircle size={32} className="text-green-500 mx-auto mb-2" />
                <h3 className="text-base font-semibold text-[var(--ad-text)]">Concluir Encomenda #{confirmComplete.id}</h3>
                <p className="text-sm text-[var(--ad-text-secondary)] mt-1">
                  Cliente: <strong>{confirmComplete.client_name}</strong> · Total: <strong>R$ {Number(confirmComplete.total_amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong>
                </p>
              </div>

              {confirmComplete.payment_status === 'paid' ? (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-center mb-4">
                  Esta encomenda já está marcada como paga.
                </p>
              ) : (
                <div className="space-y-2 mb-5">
                  <p className="text-xs font-semibold text-[var(--ad-text)]">Como ficou o recebimento desta encomenda?</p>
                  {(() => {
                    const total = Number(confirmComplete.total_amount) || 0;
                    const down = Number(confirmComplete.down_payment_amount) || 0;
                    const balance = down > 0 ? Math.max(0, total - down) : total;
                    const options: Array<{ id: 'full' | 'balance' | 'none'; label: string; desc: string }> = [
                      {
                        id: 'full',
                        label: 'Recebi o total',
                        desc: `Registra receita integral (R$ ${total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}) e marca como pago`,
                      },
                      {
                        id: 'balance',
                        label: 'Recebi só o saldo',
                        desc: down > 0
                          ? `Registra o saldo restante (R$ ${balance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}) e marca como pago`
                          : `Registra o valor restante (R$ ${total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}) e marca como pago`,
                      },
                      {
                        id: 'none',
                        label: 'Ainda não recebi',
                        desc: 'Conclui a entrega e baixa estoque sem lançar receita (pagamento segue pendente)',
                      },
                    ];
                    return options.map(opt => (
                      <label
                        key={opt.id}
                        className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                          completionPaymentAction === opt.id
                            ? 'border-[var(--ad-primary)] bg-rose-50/50'
                            : 'border-[var(--ad-border)] hover:bg-[var(--ad-surface-alt)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="completionPaymentAction"
                          value={opt.id}
                          checked={completionPaymentAction === opt.id}
                          onChange={() => setCompletionPaymentAction(opt.id)}
                          className="mt-0.5 accent-[var(--ad-primary)]"
                        />
                        <div className="text-left">
                          <span className="block text-xs font-semibold text-[var(--ad-text)]">{opt.label}</span>
                          <span className="block text-[11px] text-[var(--ad-text-secondary)]">{opt.desc}</span>
                        </div>
                      </label>
                    ));
                  })()}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmComplete(null)}
                  disabled={submittingAction}
                  className="flex-1 py-2.5 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded-md text-xs font-medium disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => updateOrderStatus(confirmComplete.id, 'completed', confirmComplete.payment_status === 'paid' ? 'none' : completionPaymentAction)}
                  disabled={submittingAction}
                  className="flex-1 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-md text-xs font-semibold disabled:opacity-50"
                >
                  {submittingAction ? 'Concluindo...' : 'Confirmar Conclusão'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmRefund && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[200] p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-[var(--ad-surface)] rounded-xl w-full max-w-sm shadow-xl p-6 text-center">
              <WarningCircle size={32} className="text-amber-500 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-[var(--ad-text)]">Estornar Encomenda #{confirmRefund.id}?</h3>
              <p className="text-xs text-[var(--ad-text-secondary)] mt-2">
                Isso vai reverter os lançamentos financeiros (receita e custo direto), devolver o estoque baixado e reabrir a encomenda de <strong>{confirmRefund.client_name}</strong> como pendente.
              </p>
              <div className="flex gap-3 mt-6">
                <button onClick={() => setConfirmRefund(null)} disabled={submittingAction} className="flex-1 py-2 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded-md text-xs font-medium">Cancelar</button>
                <button onClick={() => handleRefundOrder(confirmRefund)} disabled={submittingAction} className="flex-1 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-xs font-semibold disabled:opacity-50">
                  {submittingAction ? 'Estornando...' : 'Confirmar Estorno'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmCancel && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[200] p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-[var(--ad-surface)] rounded-xl w-full max-w-sm shadow-xl p-6 text-center">
              <XCircle size={32} className="text-red-500 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-[var(--ad-text)]">Cancelar Encomenda?</h3>
              <p className="text-sm text-[var(--ad-text-secondary)] mt-1">Pedido de <strong>{confirmCancel.name}</strong></p>
              <div className="flex gap-3 mt-6">
                <button onClick={() => setConfirmCancel(null)} className="flex-1 py-2 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded-md text-xs font-medium">Voltar</button>
                <button onClick={() => updateOrderStatus(confirmCancel.id, 'cancelled')} className="flex-1 py-2 bg-red-600 text-white rounded-md text-xs font-medium">Cancelar Pedido</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDelete && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[200] p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-[var(--ad-surface)] rounded-xl w-full max-w-sm shadow-xl p-6 text-center">
              <Trash size={32} className="text-red-500 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-[var(--ad-text)]">Excluir Encomenda?</h3>
              <p className="text-sm text-[var(--ad-text-secondary)] mt-1">Excluir <strong>{confirmDelete.name}</strong> definitivamente?</p>
              <div className="flex gap-3 mt-6">
                <button onClick={() => setConfirmDelete(null)} className="flex-1 py-2 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded-md text-xs font-medium">Voltar</button>
                <button onClick={() => handleDeleteOrder(confirmDelete.id)} className="flex-1 py-2 bg-red-600 text-white rounded-md text-xs font-medium">Excluir</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
