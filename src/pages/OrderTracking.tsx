import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import { Package, Clock, CheckCircle2, AlertCircle, ChefHat, Loader2, ArrowLeft } from 'lucide-react';
import { formatCurrency } from '../utils/format';

interface TrackingData {
  order_number: string;
  status: string;
  payment_status: string;
  mp_init_point?: string;
  created_at: string;
  total: number;
  subtotal: number;
  delivery_fee: number;
  coupon_discount: number;
  delivery_type: string;
  payment_method: string;
  customer_name: string;
}

export default function OrderTracking() {
  const { token } = useParams<{ token: string }>();
  const [order, setOrder] = useState<TrackingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        const { data } = await axios.get(`/api/online-orders/track/${token}`);
        setOrder(data);
      } catch (err: any) {
        setError(err.response?.data?.error || 'Erro ao rastrear o pedido. Verifique o link e tente novamente.');
      } finally {
        setLoading(false);
      }
    };

    if (token) {
      fetchOrder();
    }
  }, [token]);

  const retryPayment = async () => {
    try {
      const { data } = await axios.post(`/api/online-orders/track/${token}/payment`);
      if (data.init_point) window.location.assign(data.init_point);
    } catch { setError('Não foi possível iniciar o pagamento. Recarregue para tentar novamente.'); }
  };

  const getStatusInfo = (status: string) => {
    switch (status) {
      case 'pending': return { icon: Clock, label: 'Pendente', color: 'text-amber-500', bg: 'bg-amber-100' };
      case 'approved': return { icon: CheckCircle2, label: 'Aprovado', color: 'text-blue-500', bg: 'bg-blue-100' };
      case 'preparing': return { icon: ChefHat, label: 'Em Preparo', color: 'text-purple-500', bg: 'bg-purple-100' };
      case 'ready': return { icon: Package, label: 'Pronto / Saiu p/ Entrega', color: 'text-indigo-500', bg: 'bg-indigo-100' };
      case 'completed': return { icon: CheckCircle2, label: 'Concluído', color: 'text-green-500', bg: 'bg-green-100' };
      case 'cancelled': return { icon: AlertCircle, label: 'Cancelado', color: 'text-red-500', bg: 'bg-red-100' };
      default: return { icon: Clock, label: 'Desconhecido', color: 'text-gray-500', bg: 'bg-gray-100' };
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="bg-white p-8 rounded-xl shadow-sm text-center max-w-md w-full">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">Pedido não encontrado</h2>
          <p className="text-gray-600 mb-6">{error}</p>
        </div>
      </div>
    );
  }

  const statusInfo = getStatusInfo(order.status);
  const StatusIcon = statusInfo.icon;

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <div className="bg-indigo-600 px-6 py-8 text-center text-white">
            <Package className="w-12 h-12 mx-auto mb-4 opacity-90" />
            <h1 className="text-2xl font-bold mb-2">Rastreamento de Pedido</h1>
            <p className="text-indigo-100">
              Acompanhe o status do seu pedido #{order.order_number}
            </p>
          </div>

          <div className="p-6 sm:p-8">
            {order.status !== 'cancelled' && ['pending', 'failed'].includes(order.payment_status) && ['pix', 'credito'].includes(order.payment_method) && (
              <button onClick={retryPayment} className="mb-6 font-bold text-indigo-600">Pagar pedido</button>
            )}
            <div className="flex flex-col items-center justify-center mb-10">
              <div className={`w-20 h-20 rounded-full flex items-center justify-center mb-4 ${statusInfo.bg}`}>
                <StatusIcon className={`w-10 h-10 ${statusInfo.color}`} />
              </div>
              <h2 className={`text-2xl font-bold ${statusInfo.color}`}>
                {statusInfo.label}
              </h2>
            </div>

            <div className="border-t border-gray-100 pt-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Detalhes do Pedido</h3>
              
              <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
                <div>
                  <dt className="text-sm font-medium text-gray-500">Cliente</dt>
                  <dd className="mt-1 text-sm text-gray-900">{order.customer_name}</dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-gray-500">Data do Pedido</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {new Date(order.created_at).toLocaleString('pt-BR')}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-gray-500">Tipo de Entrega</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {order.delivery_type === 'delivery' ? 'Entrega' : 'Retirada'}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-gray-500">Forma de Pagamento</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {order.payment_method === 'pix' ? 'PIX' : 
                     order.payment_method === 'credit_card' ? 'Cartão de Crédito' : 
                     order.payment_method === 'money' ? 'Dinheiro' : order.payment_method}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="border-t border-gray-100 mt-6 pt-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Resumo dos Valores</h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-gray-500">
                  <span>Subtotal</span>
                  <span>{formatCurrency(Number(order.subtotal))}</span>
                </div>
                {Number(order.delivery_fee) > 0 && (
                  <div className="flex justify-between text-gray-500">
                    <span>Taxa de Entrega</span>
                    <span>{formatCurrency(Number(order.delivery_fee))}</span>
                  </div>
                )}
                {Number(order.coupon_discount) > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>Desconto (Cupom)</span>
                    <span>-{formatCurrency(Number(order.coupon_discount))}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-900 font-bold pt-3 border-t border-gray-100 text-base">
                  <span>Total</span>
                  <span>{formatCurrency(Number(order.total))}</span>
                </div>
              </div>
            </div>
            
          </div>
        </div>
      </div>
    </div>
  );
}
