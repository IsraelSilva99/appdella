import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import axios from 'axios';
import { User, EnvelopeSimple, Lock, Camera, CheckCircle, WarningCircle, X, Image as ImageIcon, Lightbulb, ShieldCheck, TrendUp, CaretRight, Key, Users } from '@phosphor-icons/react';
import { PRO_PLANS, formatPlanBRL } from '../shared/plans';
import { useAuth } from '../context/AuthContext';
import { getSubscriptionState } from '../utils/subscription';
import { AnimatePresence, motion } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [showImageModal, setShowImageModal] = useState(false);

  const subscription = getSubscriptionState(user);
  const isProActive = subscription.isActive;
  const isProExpired = subscription.status === 'expired';
  const [imageUrl, setImageUrl] = useState('');
  const [imageLoading, setImageLoading] = useState(false);
  const [pinCode, setPinCode] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<string>('semiannual');

  const handleCheckout = async (plan: string) => {
    try {
      const token = localStorage.getItem('token');
      const affiliateCode = localStorage.getItem('affiliate_code');

      console.log('Iniciando checkout com código de afiliado:', affiliateCode);

      const res = await axios.post('/api/payments/checkout', {
        plan,
        affiliateCode
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.data.init_point) {
        window.location.href = res.data.init_point;
      }
    } catch (error) {
      toast.error('Erro ao iniciar pagamento. Tente novamente.');
    }
  };

  const handleRedeemPin = async () => {
    if (!pinCode.trim()) return;
    try {
      const token = localStorage.getItem('token');
      const res = await axios.post('/api/payments/redeem', { pin: pinCode }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success(res.data.message);
      setPinCode('');
      refreshUser?.();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao resgatar código');
    }
  };

  useEffect(() => {
    if (user) {
      setFormData(prev => ({
        ...prev,
        name: user.name || '',
        email: user.email || ''
      }));
    }
  }, [user]);

  // Hook para capturar o status de pagamento da URL
  const location = useLocation();
  const paymentPollingRef = React.useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const payment = params.get('payment');

    if (payment === 'success' && !paymentPollingRef.current) {
      paymentPollingRef.current = true; // Garante que só executa uma vez

      if (user?.is_pro) {
        toast.success('Acesso Pro já está ativo! 🚀');
        window.history.replaceState({}, document.title, window.location.pathname);
        return;
      }

      toast.success('Recebemos seu pagamento! Ativando seu acesso...');

      // Limpa a URL imediatamente
      window.history.replaceState({}, document.title, window.location.pathname);

      // Tenta atualizar o status até 10 vezes (a cada 3s)
      let count = 0;
      const timer = setInterval(async () => {
        count++;
        console.log(`Checando ativação Pro (tentativa ${count})...`);
        const updated = await refreshUser?.();

        // Verifica usando o estado mais recente do contexto
        if ((updated as any)?.is_pro || count >= 10) {
          clearInterval(timer);
          if ((updated as any)?.is_pro) {
            toast.success('Acesso Pro Ativado! 🚀');
          } else if (count >= 10) {
            toast.error('Ativação pendente. Aguarde alguns minutos e recarregue a página.');
          }
        }
      }, 3000);

      return () => clearInterval(timer);
    } else if (payment === 'failure') {
      toast.error('Ocorreu um erro no pagamento. Tente novamente.');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [location.search]); // Só depende da URL, não do user

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setLoading(true);

    try {
      const token = localStorage.getItem('token');
      const hasPasswordChange = formData.currentPassword || formData.newPassword || formData.confirmPassword;

      // Validações de senha
      if (hasPasswordChange) {
        if (!formData.currentPassword) {
          setMessage({ type: 'error', text: 'Digite sua senha atual' });
          setLoading(false);
          return;
        }
        if (!formData.newPassword) {
          setMessage({ type: 'error', text: 'Digite a nova senha' });
          setLoading(false);
          return;
        }
        if (formData.newPassword !== formData.confirmPassword) {
          setMessage({ type: 'error', text: 'As senhas não coincidem' });
          setLoading(false);
          return;
        }

        if ((user as any)?.is_google) {
          setMessage({ type: 'error', text: 'Contas vinculadas ao Google não podem alterar a senha por aqui.' });
          setLoading(false);
          return;
        }

        if (formData.newPassword.length < 6) {
          setMessage({ type: 'error', text: 'A senha deve ter no mínimo 6 caracteres' });
          setLoading(false);
          return;
        }
      }

      // Atualizar informações básicas
      await axios.put(
        `/api/users/${user?.id}`,
        { name: formData.name, email: formData.email },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      // Atualizar senha se fornecida
      if (hasPasswordChange) {
        await axios.put(
          `/api/users/${user?.id}/password`,
          {
            currentPassword: formData.currentPassword,
            newPassword: formData.newPassword
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );

        // Limpar campos de senha
        setFormData(prev => ({
          ...prev,
          currentPassword: '',
          newPassword: '',
          confirmPassword: ''
        }));
      }

      // Atualizar dados do usuário no contexto
      await refreshUser?.();

      setMessage({
        type: 'success',
        text: hasPasswordChange
          ? 'Perfil e senha atualizados com sucesso!'
          : 'Perfil atualizado com sucesso!'
      });
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Erro ao atualizar perfil';
      setMessage({ type: 'error', text: errorMsg });
    } finally {
      setLoading(false);
    }
  };

  const handleImageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setImageLoading(true);

    try {
      const token = localStorage.getItem('token');
      await axios.put(
        `/api/users/${user?.id}/profile-image`,
        { profile_image_url: imageUrl },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      // Atualizar dados do usuário no contexto
      await refreshUser?.();

      setMessage({ type: 'success', text: 'Foto de perfil atualizada com sucesso!' });
      setShowImageModal(false);
      setImageUrl('');
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Erro ao atualizar foto de perfil';
      setMessage({ type: 'error', text: errorMsg });
    } finally {
      setImageLoading(false);
    }
  };

  const handleRemoveImage = async () => {
    setImageLoading(true);

    try {
      const token = localStorage.getItem('token');
      await axios.put(
        `/api/users/${user?.id}/profile-image`,
        { profile_image_url: '' },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      await refreshUser?.();
      setMessage({ type: 'success', text: 'Foto de perfil removida com sucesso!' });
      setShowImageModal(false);
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Erro ao remover foto de perfil';
      setMessage({ type: 'error', text: errorMsg });
    } finally {
      setImageLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <PageHeader
        title="Meu Perfil"
        subtitle="Gerencie suas informações pessoais e sua assinatura"
      />

      {/* Seção de Assinatura - Elegante e Limpa */}
      <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm overflow-hidden mb-8">
        <div className={`p-6 sm:p-8 ${isProActive ? 'bg-green-50 border-b border-green-100' : 'bg-rose-50 border-b border-rose-100'}`}>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-md flex items-center justify-center shadow-sm ${isProActive ? 'bg-green-500 text-white' : 'bg-[var(--ad-primary)] text-white'}`}>
                {isProActive ? <ShieldCheck size={24} /> : <TrendUp size={24} />}
              </div>
              <div>
                <h3 className="text-lg font-bold text-[var(--ad-text)]">
                  {isProActive ? 'Sua Assinatura Pro está Ativa' : isProExpired ? 'Sua Assinatura Pro expirou' : 'Upgrade para o Plano Pro'}
                </h3>
                <p className="text-sm text-[var(--ad-text-secondary)]">
                  {isProActive
                    ? `Acesso liberado até ${user?.pro_expires_at ? new Date(user.pro_expires_at).toLocaleDateString('pt-BR') : 'renovação'}`
                    : isProExpired && user?.pro_expires_at
                      ? `Seu acesso venceu em ${new Date(user.pro_expires_at).toLocaleDateString('pt-BR')}`
                      : 'Acesse ferramentas exclusivas para escalar seu negócio'}
                </p>
              </div>
            </div>
            {!isProActive && (
              <span className="px-3 py-1 bg-rose-100 text-[var(--ad-primary)] text-[10px] font-black uppercase tracking-wider rounded-md">
                {isProExpired ? 'Plano Expirado' : 'Plano Gratuito'}
              </span>
            )}
          </div>
        </div>

        {!isProActive && (
          <div className="p-6 sm:p-8 bg-[var(--ad-surface)]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {/* Plano Trimestral */}
              <div
                onClick={() => setSelectedPlan('quarterly')}
                className={`flex flex-col p-5 rounded-lg border transition-all cursor-pointer relative ${selectedPlan === 'quarterly'
                  ? 'border-[var(--ad-primary)] bg-rose-50 shadow-md scale-[1.02]'
                  : 'border-[var(--ad-border)] hover:border-[var(--ad-border-hover)] bg-[var(--ad-surface)]'
                  }`}
              >
                {selectedPlan === 'quarterly' && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[var(--ad-primary)] text-white text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-widest">
                    Selecionado
                  </div>
                )}
                <p className="text-xs font-bold text-[var(--ad-text-muted)] uppercase tracking-widest mb-1">{PRO_PLANS.quarterly.label}</p>
                <div className="flex items-baseline gap-1 mb-1">
                  <span className="text-2xl font-black text-[var(--ad-text)]">R$ {formatPlanBRL(PRO_PLANS.quarterly.monthlyPrice)}</span>
                  <span className="text-xs font-semibold text-[var(--ad-text-secondary)]">/mês</span>
                </div>
                <p className="text-[11px] text-[var(--ad-text-muted)] mb-4">Total R$ {formatPlanBRL(PRO_PLANS.quarterly.totalPrice)} a cada 3 meses</p>
                <div className="space-y-3 mb-6 flex-1">
                  <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)]">
                    <CheckCircle size={14} className="text-green-500" />
                    <span>Acesso completo por 3 meses</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)]">
                    <CheckCircle size={14} className="text-green-500" />
                    <span>Funções PRO liberadas</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)]">
                    <CheckCircle size={14} className="text-green-500" />
                    <span>Suporte via chat</span>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCheckout('quarterly');
                  }}
                  className={`w-full py-2.5 rounded-md text-sm font-bold transition-all border ${selectedPlan === 'quarterly'
                    ? 'bg-[var(--ad-primary)] text-white border-[var(--ad-primary)] shadow-sm'
                    : 'bg-white text-[var(--ad-text)] border-[var(--ad-border)] hover:bg-gray-50'
                    }`}
                >
                  Assinar Trimestral
                </button>
              </div>

              {/* Plano Semestral (Destaque) */}
              <div
                onClick={() => setSelectedPlan('semiannual')}
                className={`flex flex-col p-5 rounded-lg border-2 transition-all cursor-pointer relative sm:-translate-y-2 ${selectedPlan === 'semiannual'
                  ? 'border-[var(--ad-primary)] bg-rose-50 shadow-lg scale-[1.05]'
                  : 'border-rose-200 hover:border-rose-300 bg-[var(--ad-surface)]'
                  }`}
              >
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[var(--ad-primary)] text-white text-[10px] font-bold px-4 py-1 rounded-full uppercase tracking-widest whitespace-nowrap shadow-sm">
                  {selectedPlan === 'semiannual' ? '⭐ Selecionado ⭐' : 'Mais Popular ⭐'}
                </div>
                <p className="text-xs font-bold text-[var(--ad-primary)] uppercase tracking-widest mb-1">{PRO_PLANS.semiannual.label}</p>
                <div className="flex items-baseline gap-1 mb-1">
                  <span className="text-3xl font-black text-[var(--ad-text)]">R$ {formatPlanBRL(PRO_PLANS.semiannual.monthlyPrice)}</span>
                  <span className="text-xs font-semibold text-[var(--ad-text-secondary)]">/mês</span>
                </div>
                <p className="text-[11px] text-[var(--ad-text-muted)] mb-4">Total R$ {formatPlanBRL(PRO_PLANS.semiannual.totalPrice)} a cada 6 meses</p>
                <div className="space-y-3 mb-6 flex-1">
                  <div className="flex items-center gap-2 text-sm text-[var(--ad-text)] font-semibold">
                    <CheckCircle size={16} className="text-[var(--ad-primary)]" />
                    <span>Economia de {PRO_PLANS.semiannual.savingsPercent}%</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)]">
                    <CheckCircle size={14} className="text-green-500" />
                    <span>Acesso completo por 6 meses</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)]">
                    <Users size={14} className="text-[var(--ad-primary)]" />
                    <span className="font-bold">Comunidade VIP no Whats</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)]">
                    <CheckCircle size={14} className="text-green-500" />
                    <span>Suporte Prioritário</span>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCheckout('semiannual');
                  }}
                  className="w-full py-2.5 bg-[var(--ad-primary)] hover:bg-[var(--ad-primary-hover)] text-white rounded-md text-sm font-bold transition-all shadow-sm"
                >
                  Assinar Agora
                </button>
              </div>

              {/* Plano Anual */}
              <div
                onClick={() => setSelectedPlan('yearly')}
                className={`flex flex-col p-5 rounded-lg border transition-all cursor-pointer relative ${selectedPlan === 'yearly'
                  ? 'border-[var(--ad-primary)] bg-rose-50 shadow-md scale-[1.02]'
                  : 'border-[var(--ad-border)] hover:border-[var(--ad-border-hover)] bg-[var(--ad-surface)]'
                  }`}
              >
                {selectedPlan === 'yearly' && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[var(--ad-primary)] text-white text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-widest">
                    Selecionado
                  </div>
                )}
                <p className="text-xs font-bold text-[var(--ad-text-muted)] uppercase tracking-widest mb-1">{PRO_PLANS.yearly.label}</p>
                <div className="flex items-baseline gap-1 mb-1">
                  <span className="text-2xl font-black text-[var(--ad-text)]">R$ {formatPlanBRL(PRO_PLANS.yearly.monthlyPrice)}</span>
                  <span className="text-xs font-semibold text-[var(--ad-text-secondary)]">/mês</span>
                </div>
                <p className="text-[11px] text-[var(--ad-text-muted)] mb-4">Total R$ {formatPlanBRL(PRO_PLANS.yearly.totalPrice)} por 12 meses</p>
                <div className="space-y-3 mb-6 flex-1">
                  <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)]">
                    <CheckCircle size={14} className="text-green-500" />
                    <span>Economia de {PRO_PLANS.yearly.savingsPercent}%</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)]">
                    <CheckCircle size={14} className="text-green-500" />
                    <span>Máxima economia</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)]">
                    <Users size={14} className="text-[var(--ad-primary)]" />
                    <span className="font-bold">Comunidade VIP no Whats</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ad-text-secondary)]">
                    <CheckCircle size={14} className="text-green-500" />
                    <span>Suporte Prioritário</span>
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCheckout('yearly');
                  }}
                  className={`w-full py-2.5 rounded-md text-sm font-bold transition-all border ${selectedPlan === 'yearly'
                    ? 'bg-[var(--ad-primary)] text-white border-[var(--ad-primary)] shadow-sm'
                    : 'bg-white text-[var(--ad-text)] border-[var(--ad-border)] hover:bg-gray-50'
                    }`}
                >
                  Assinar Anual
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Resgatar PIN */}
        {!user?.is_pro && (
          <div className="px-6 sm:px-8 py-5 bg-[var(--ad-surface-alt)] border-t border-[var(--ad-border)] flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="text-center sm:text-left">
                <p className="text-sm font-bold text-[var(--ad-text)]">Ativar com Código PIN</p>
                <p className="text-xs text-[var(--ad-text-secondary)] font-medium">Tem uma licença? Insira o código de ativação.</p>
              </div>
            </div>

            <div className="flex gap-2 w-full sm:w-auto min-w-0">
              <input
                type="text"
                placeholder="Ex: A1B2C3D4"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.toUpperCase())}
                className="min-w-0 flex-1 sm:w-40 bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md px-3 sm:px-4 py-2.5 text-sm outline-none focus:ring-1 focus:ring-[var(--ad-primary)] focus:border-[var(--ad-primary)] font-mono text-center uppercase"
              />
              <button
                onClick={handleRedeemPin}
                disabled={!pinCode.trim()}
                className="flex-shrink-0 whitespace-nowrap px-4 sm:px-6 py-2.5 bg-[var(--ad-primary)] text-white text-sm font-bold rounded-md hover:bg-[var(--ad-primary-hover)] transition-all disabled:opacity-50"
              >
                Ativar
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-6">
        {/* Foto de Perfil */}
        <div className="flex flex-col items-center mb-8 pb-8 border-b border-[var(--ad-border)]">
          <div className="relative">
            {user?.profile_image_url ? (
              <img
                src={user.profile_image_url}
                alt={user.name}
                className="w-24 h-24 rounded-full object-cover border border-[var(--ad-border)]"
              />
            ) : (
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-rose-400 to-rose-500 flex items-center justify-center text-white text-3xl font-bold shadow-sm">
                {user?.name && (() => {
                  const parts = user.name.trim().split(' ');
                  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
                  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
                })()}
              </div>
            )}
            <button
              onClick={() => setShowImageModal(true)}
              className="absolute bottom-0 right-0 p-2.5 bg-white rounded-full border border-[var(--ad-border)] shadow-sm hover:bg-gray-50 transition-colors"
            >
              <Camera size={16} className="text-[var(--ad-text)]" />
            </button>
          </div>
          <h3 className="text-lg font-bold text-[var(--ad-text)] mt-4">{user?.name}</h3>
          <p className="text-[var(--ad-text-secondary)] text-sm">{user?.email}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Mensagem de feedback */}
          {message && (
            <div className={`flex items-center gap-3 p-4 rounded-md text-sm font-medium ${message.type === 'success'
              ? 'bg-green-50 border border-green-200 text-green-800'
              : 'bg-red-50 border border-red-200 text-red-800'
              }`}>
              {message.type === 'success' ? (
                <CheckCircle size={18} className="flex-shrink-0" />
              ) : (
                <WarningCircle size={18} className="flex-shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
          )}

          {/* Informações Pessoais */}
          <div className="space-y-4">
            <h4 className="font-semibold text-[var(--ad-text)] flex items-center gap-2">
              <User size={18} className="text-[var(--ad-text-secondary)]" />
              Informações Pessoais
            </h4>

            <div>
              <label className="block text-sm font-medium text-[var(--ad-text)] mb-1.5">Nome</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface-alt)] focus:border-[var(--ad-primary)] outline-none text-[var(--ad-text)] text-sm transition-colors"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--ad-text)] mb-1.5">Email</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface-alt)] focus:border-[var(--ad-primary)] outline-none text-[var(--ad-text)] text-sm transition-colors"
              />
            </div>
          </div>

          {/* Alterar Senha */}
          <div className="space-y-4 pt-6 border-t border-[var(--ad-border)]">
            <h4 className="font-semibold text-[var(--ad-text)] flex items-center gap-2">
              <Lock size={18} className="text-[var(--ad-text-secondary)]" />
              Alterar Senha
            </h4>

            {(user as any)?.is_google ? (
              <div className="bg-blue-50 border border-blue-100 p-4 rounded-md flex items-start gap-3">
                <Lightbulb size={20} className="text-blue-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-blue-900">Conta vinculada ao Google</p>
                  <p className="text-xs text-blue-800 mt-1">
                    Como você utiliza o login do Google, sua senha é gerenciada por eles.
                    Se precisar alterar sua senha, faça isso nas configurações da sua conta Google.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-medium text-[var(--ad-text)] mb-1.5">Senha Atual</label>
                  <input
                    type="password"
                    value={formData.currentPassword}
                    onChange={(e) => setFormData({ ...formData, currentPassword: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface-alt)] focus:border-[var(--ad-primary)] outline-none text-[var(--ad-text)] text-sm transition-colors"
                    placeholder="Digite sua senha atual"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[var(--ad-text)] mb-1.5">Nova Senha</label>
                  <input
                    type="password"
                    value={formData.newPassword}
                    onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface-alt)] focus:border-[var(--ad-primary)] outline-none text-[var(--ad-text)] text-sm transition-colors"
                    placeholder="Digite a nova senha"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[var(--ad-text)] mb-1.5">Confirmar Nova Senha</label>
                  <input
                    type="password"
                    value={formData.confirmPassword}
                    onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface-alt)] focus:border-[var(--ad-primary)] outline-none text-[var(--ad-text)] text-sm transition-colors"
                    placeholder="Confirme a nova senha"
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex justify-end pt-4 border-t border-[var(--ad-border)]">
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 text-white bg-[var(--ad-primary)] rounded-md hover:bg-[var(--ad-primary-hover)] font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              {loading ? 'Salvando...' : 'Salvar Alterações'}
            </button>
          </div>
        </form>
      </div>
      <AnimatePresence>
        {showImageModal && (
          <div className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="bg-[var(--ad-surface)] rounded-lg w-full max-w-md shadow-2xl overflow-hidden border border-[var(--ad-border)]"
            >
              <div className="p-5 border-b border-[var(--ad-border)] flex justify-between items-center bg-[var(--ad-surface-alt)]">
                <h3 className="text-base font-bold text-[var(--ad-text)] flex items-center gap-2">
                  <Camera className="text-[var(--ad-primary)]" size={20} />
                  Foto de Perfil
                </h3>
                <button
                  onClick={() => {
                    setShowImageModal(false);
                    setImageUrl('');
                  }}
                  className="p-1.5 hover:bg-gray-200 rounded-md transition-colors text-[var(--ad-text-secondary)]"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleImageSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-[var(--ad-text)] mb-2 flex items-center gap-1.5">
                    <ImageIcon size={16} />
                    URL da Imagem
                  </label>
                  <input
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface-alt)] focus:border-[var(--ad-primary)] outline-none text-[var(--ad-text)] text-sm transition-colors"
                    placeholder="https://exemplo.com/sua-foto.jpg"
                  />
                  <p className="text-xs text-[var(--ad-text-secondary)] mt-2 flex items-center gap-1.5">
                    <Lightbulb size={12} className="text-amber-500 flex-shrink-0" />
                    Cole a URL de uma imagem hospedada online (Imgur, Cloudinary, etc.)
                  </p>
                </div>

                {/* Preview da imagem */}
                {imageUrl && (
                  <div className="flex justify-center">
                    <img
                      src={imageUrl}
                      alt="Preview"
                      className="w-32 h-32 rounded-full object-cover border-4 border-gray-100"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  </div>
                )}

                <div className="flex gap-3 pt-4 border-t border-[var(--ad-border)]">
                  {user?.profile_image_url && (
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      disabled={imageLoading}
                      className="flex-1 px-4 py-2.5 text-red-600 bg-red-50 rounded-md hover:bg-red-100 font-semibold transition-colors disabled:opacity-50 text-sm"
                    >
                      Remover Foto
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={imageLoading || !imageUrl}
                    className="flex-1 px-4 py-2.5 text-white bg-[var(--ad-primary)] rounded-md hover:bg-[var(--ad-primary-hover)] font-semibold transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                  >
                    {imageLoading ? 'Salvando...' : 'Salvar Foto'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
