import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { Gear, Robot, Robot as Bot, CreditCard, Lightning, Lightning as Zap, Sparkle, Sparkle as Sparkles, Lock, Bell, ChatTeardropText, ChatTeardropText as MessageSquare, RocketLaunch, RocketLaunch as Rocket, DeviceMobile, DeviceMobile as Smartphone, X, FloppyDisk, FloppyDisk as Save, WarningCircle, WarningCircle as AlertCircle, DownloadSimple, UploadSimple, Trash, Warning, Warning as AlertTriangle, ShieldWarning, ShieldWarning as ShieldAlert, SquaresFour, SquaresFour as LayoutDashboard, ArrowUp, ArrowDown, DotsSixVertical, DotsSixVertical as GripVertical } from '@phosphor-icons/react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import clsx from 'clsx';
import PageHeader from '../components/ui/PageHeader';

export default function Settings() {
  const toast = useToast();
  const { user } = useAuth();
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [isMpModalOpen, setIsMpModalOpen] = useState(false);
  const [mpConfigured, setMpConfigured] = useState(false);
  const [mpKeys, setMpKeys] = useState<{ publicKey: string, accessToken: string }>({ publicKey: '', accessToken: '' });

  const [telegramSettings, setTelegramSettings] = useState<{ authorized: boolean, chat_id: string | null, token: string | null }>({ authorized: false, chat_id: null, token: null });
  const [telegramBotStatus, setTelegramBotStatus] = useState<{ initialized: boolean, hasToken: boolean }>({ initialized: false, hasToken: false });

  const [isTelegramModalOpen, setIsTelegramModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Menu Order
  const [isMenuOrderModalOpen, setIsMenuOrderModalOpen] = useState(false);
  const [menuOrder, setMenuOrder] = useState<string[]>([]);

  // Reset
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  
  // Clear Data
  const [clearDataModalOpen, setClearDataModalOpen] = useState(false);

  const handleClearCache = () => {
    localStorage.clear();
    window.location.href = '/login';
  };



  // Telegram Disable Confirm
  const [showTelegramDisableConfirm, setShowTelegramDisableConfirm] = useState(false);

  // Delete Account
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [isGoogle, setIsGoogle] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  // Polling para atualizar o status do WhatsApp automaticamente quando o modal estiver aberto
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isTelegramModalOpen && !telegramSettings.authorized) {
      interval = setInterval(fetchSettings, 3000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTelegramModalOpen, telegramSettings.authorized]);

  // Bloquear scroll do body quando um modal estiver aberto
  useEffect(() => {
    const anyModalOpen = isMpModalOpen || isTelegramModalOpen || showResetModal || showTelegramDisableConfirm || showDeleteModal || isMenuOrderModalOpen;
    if (anyModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isMpModalOpen, isTelegramModalOpen, showResetModal, showTelegramDisableConfirm, showDeleteModal, isMenuOrderModalOpen]);

  const fetchSettings = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get('/api/store-settings', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMpConfigured(Boolean(res.data.mp_configured));
      setMpKeys({
        publicKey: res.data.mp_public_key || '',
        accessToken: ''
      });

      setTelegramSettings({
        authorized: !!res.data.telegram_authorized,
        chat_id: res.data.telegram_chat_id || null,
        token: res.data.telegram_token || null
      });



      const telBotRes = await axios.get('/api/system/telegram-status', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setTelegramBotStatus(telBotRes.data);

      const statusRes = await axios.get('/api/users/status', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setIsGoogle(!!statusRes.data.isGoogle);
    } catch (error) {
      console.error(error);
      toast.error('Erro ao carregar configurações');
    } finally {
      setLoading(false);
    }
  };

  const saveMpSettings = async () => {
    setSaving(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.put('/api/store-settings/mercadopago', {
        mp_public_key: mpKeys.publicKey,
        mp_access_token: mpKeys.accessToken
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMpConfigured(Boolean(res.data.mp_configured));
      setMpKeys(keys => ({ ...keys, accessToken: '' }));
      toast.success('Configurações do Mercado Pago salvas!');
      setIsMpModalOpen(false);
    } catch (error) {
      console.error(error);
      toast.error('Erro ao salvar as configurações.');
    } finally {
      setSaving(false);
    }
  };

  // ── Reset ─────────────────────────────────────────────────────────────────
  const handleReset = async () => {
    if (resetConfirm !== 'RESETAR TUDO') {
      toast.error('Frase de confirmação incorreta');
      return;
    }
    setResetLoading(true);
    try {
      const token = localStorage.getItem('token');
      await axios.post('/api/data/reset', { confirm: 'RESETAR TUDO' }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Todos os dados foram apagados!');
      setShowResetModal(false);
      setResetConfirm('');
      setTimeout(() => window.location.reload(), 1500);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Erro ao resetar dados');
    } finally {
      setResetLoading(false);
    }
  };



  const handleDisableTelegram = async () => {
    setShowTelegramDisableConfirm(false);
    setSaving(true);
    try {
      const token = localStorage.getItem('token');
      await axios.put('/api/store-settings/telegram/disable', {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Notificações do Telegram desativadas!');
      fetchSettings();
    } catch (error) {
      console.error(error);
      toast.error('Erro ao desativar notificações');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) {
      toast.error('Por favor, informe sua senha');
      return;
    }
    setDeleteLoading(true);
    try {
      const token = localStorage.getItem('token');
      await axios.delete('/api/users/delete-account', {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          password: isGoogle ? undefined : deletePassword,
          confirmationPhrase: isGoogle ? deletePassword : undefined
        }
      });
      toast.success('Sua conta foi excluída com sucesso.');
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setTimeout(() => window.location.href = '/login', 2000);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Erro ao excluir conta');
    } finally {
      setDeleteLoading(false);
    }
  };

  const DEFAULT_MENU_ORDER = [
    'Início',
    'Agenda',
    'Pedidos Online',
    'Preparação & Produção',
    'Precificação',
    'Minha Vitrine & Vendas',
    'Fechamento de Caixa',
    'Apoio & Configurações',
    'Comunidade',
    'Meu Perfil'
  ];

  const handleOpenMenuOrder = () => {
    const saved = localStorage.getItem(`appdella_menu_order_${user?.id}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Garantir que todos os itens existam
        const merged = [...new Set([...parsed, ...DEFAULT_MENU_ORDER])].filter(item => DEFAULT_MENU_ORDER.includes(item));
        setMenuOrder(merged);
      } catch {
        setMenuOrder(DEFAULT_MENU_ORDER);
      }
    } else {
      setMenuOrder(DEFAULT_MENU_ORDER);
    }
    setIsMenuOrderModalOpen(true);
  };

  const moveItem = (index: number, direction: 'up' | 'down') => {
    const newOrder = [...menuOrder];
    if (direction === 'up' && index > 0) {
      [newOrder[index], newOrder[index - 1]] = [newOrder[index - 1], newOrder[index]];
    } else if (direction === 'down' && index < newOrder.length - 1) {
      [newOrder[index], newOrder[index + 1]] = [newOrder[index + 1], newOrder[index]];
    }
    setMenuOrder(newOrder);
  };

  const saveMenuOrder = () => {
    localStorage.setItem(`appdella_menu_order_${user?.id}`, JSON.stringify(menuOrder));
    window.dispatchEvent(new Event('menu-order-updated'));
    toast.success('Ordem do menu atualizada!');
    setIsMenuOrderModalOpen(false);
  };

  const resetMenuOrder = () => {
    localStorage.removeItem(`appdella_menu_order_${user?.id}`);
    setMenuOrder(DEFAULT_MENU_ORDER);
    window.dispatchEvent(new Event('menu-order-updated'));
    toast.success('Ordem original restaurada!');
    setIsMenuOrderModalOpen(false);
  };

  const integrations = [
    {
      icon: CreditCard,
      title: 'Mercado Pago',
      description: 'Configure suas credenciais para receber pagamentos online',
      color: 'from-cyan-500 to-blue-500',
      iconColor: 'text-cyan-600',
      bgColor: 'bg-cyan-50',
      borderColor: 'border-cyan-200',
      onClick: () => setIsMpModalOpen(true),
      isIntegrated: mpConfigured
    },

    {
      icon: Bot,
      title: 'Bot do Telegram',
      description: 'Receba notificações de pedidos e gerencie sua loja pelo Telegram',
      color: 'from-blue-500 to-cyan-500',
      iconColor: 'text-blue-600',
      bgColor: 'bg-blue-50',
      borderColor: 'border-blue-200',
      onClick: () => setIsTelegramModalOpen(true),
      isIntegrated: telegramSettings.authorized
    },
    {
      icon: Bell,
      title: 'Notificações Push',
      description: 'Envie notificações em tempo real para seus clientes sobre pedidos',
      color: 'from-purple-500 to-pink-500',
      iconColor: 'text-purple-600',
      bgColor: 'bg-purple-50',
      borderColor: 'border-purple-200'
    },
    {
      icon: Zap,
      title: 'Automações',
      description: 'Configure automações para agilizar processos repetitivos',
      color: 'from-yellow-500 to-orange-500',
      iconColor: 'text-yellow-600',
      bgColor: 'bg-yellow-50',
      borderColor: 'border-yellow-200'
    },
    {
      icon: Lock,
      title: 'Segurança Avançada',
      description: 'Autenticação de dois fatores e logs de auditoria',
      color: 'from-red-500 to-rose-500',
      iconColor: 'text-red-600',
      bgColor: 'bg-red-50',
      borderColor: 'border-red-200'
    }
  ];

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-4 md:p-6">
      <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-6 mb-6">
        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-[var(--ad-border)]">
          <div className="w-10 h-10 rounded-md bg-[var(--ad-surface-alt)] flex items-center justify-center border border-[var(--ad-border-subtle)]">
            <SquaresFour size={20} className="text-[var(--ad-text-secondary)]" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[var(--ad-text)]">Personalização</h2>
            <p className="text-[var(--ad-text-secondary)] text-sm">Configure as cores e aparência do seu PDV e catálogo</p>
          </div>
        </div>
      </div>

      <div className="mb-8">
        <div className="flex items-center gap-2 mb-5">
          <Sparkles className="w-5 h-5 text-pink-500" />
          <h2 className="text-lg sm:text-xl font-bold text-gray-900">
            Integrações Disponíveis
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {integrations.map((integration, index) => {
            const Icon = integration.icon;

            return (
              <motion.div
                key={integration.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className={`relative bg-white rounded-xl sm:rounded-2xl border-2 ${integration.borderColor} p-5 sm:p-6 hover:shadow-lg transition-all duration-300 group overflow-hidden`}
              >
                <div className="absolute top-3 right-3 z-10">
                  {(integration as any).onClick ? (
                    <button
                      onClick={(integration as any).onClick}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-white text-gray-700 hover:text-cyan-600 active:scale-95 text-xs font-bold rounded-xl shadow-sm border border-gray-200 hover:border-cyan-200 transition-all cursor-pointer"
                    >
                      Configurar
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-gradient-to-r from-gray-100 to-gray-200 text-gray-600 text-[10px] font-bold rounded-lg shadow-sm border border-gray-200">
                      <Sparkles size={10} />
                      EM BREVE
                    </span>
                  )}
                </div>

                <div className={`w-14 h-14 sm:w-16 sm:h-16 ${integration.bgColor} rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                  <Icon className={`w-7 h-7 sm:w-8 sm:h-8 ${integration.iconColor}`} strokeWidth={2} />
                </div>

                <h3 className="text-base sm:text-lg font-bold text-gray-900 mb-2">
                  {integration.title}
                </h3>
                <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                  {integration.description}
                </p>

                <div className="mt-4 pt-4 border-t border-gray-100">
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
                    <span className="font-medium">
                      {(integration as any).isIntegrated !== undefined ? 'Status' : 'Disponibilidade'}
                    </span>
                    <span className={(integration as any).isIntegrated ? 'font-bold text-green-600' : 'font-bold'}>
                      {(integration as any).isIntegrated === undefined
                        ? 'Em desenvolvimento'
                        : ((integration as any).isIntegrated ? 'Conectado / Ativo' : 'Não Configurado')}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: (integration as any).isIntegrated ? '100%' : '60%' }}
                      transition={{ delay: index * 0.1 + 0.3, duration: 0.8 }}
                      className={`h-full bg-gradient-to-r ${(integration as any).isIntegrated ? 'from-green-500 to-emerald-500' : integration.color} rounded-full`}
                    />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      <div className="mb-8 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 overflow-hidden relative group">
        <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-bl-full -z-10 opacity-50 group-hover:scale-110 transition-transform duration-500"></div>
        <div className="mb-6">
          <h4 className="font-black text-gray-900 text-xl flex items-center gap-2">
            <LayoutDashboard size={24} className="text-indigo-500" />
            Preferências de Interface
          </h4>
          <p className="text-sm text-gray-500 mt-1">Personalize a aparência e a usabilidade do sistema para a sua rotina.</p>
        </div>

        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between p-5 rounded-xl border-2 border-indigo-100 bg-indigo-50/50 gap-4 hover:shadow-md transition-shadow relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500"></div>
            <div className="flex items-start gap-4 pl-2">
              <div className="p-3 bg-indigo-100 rounded-xl flex-shrink-0">
                <LayoutDashboard size={24} className="text-indigo-600" />
              </div>
              <div>
                <p className="font-bold text-indigo-900 text-base">Ordem do Menu Lateral</p>
                <p className="text-sm text-indigo-700 mt-0.5 leading-relaxed">Mova os módulos do menu principal conforme o que você mais utiliza.</p>
              </div>
            </div>
            <button
              onClick={handleOpenMenuOrder}
              className="flex items-center justify-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl transition-all shadow-md shadow-indigo-200 active:scale-95 sm:w-auto w-full whitespace-nowrap"
            >
              <LayoutDashboard size={18} />
              Configurar Menu
            </button>
          </div>
        </div>
      </div>

      <div className="mb-8 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 overflow-hidden relative group">
        <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-red-50 to-pink-50 rounded-bl-full -z-10 opacity-50 group-hover:scale-110 transition-transform duration-500"></div>
        <div className="bg-[var(--ad-surface)] rounded-lg border border-red-200 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-red-100">
            <div className="w-10 h-10 rounded-md bg-red-50 flex items-center justify-center border border-red-100">
              <ShieldWarning size={20} className="text-red-500" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-red-600">Zona de Perigo</h2>
              <p className="text-red-500 text-sm">Ações irreversíveis e perigosas</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="p-4 border border-red-100 rounded-md bg-red-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-red-900">Limpar Dados Locais</h3>
                <p className="text-sm text-red-700">Remove todos os dados salvos no navegador (cache).</p>
              </div>
              <button
                onClick={() => setClearDataModalOpen(true)}
                className="px-4 py-2.5 bg-white border border-red-200 hover:bg-red-50 text-red-600 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shadow-sm"
              >
                Limpar Cache
              </button>
            </div>

            <div className="p-4 border border-red-100 rounded-md bg-red-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-red-900">Excluir Conta</h3>
                <p className="text-sm text-red-700">Exclui permanentemente sua conta e todos os dados associados.</p>
              </div>
              <button
                onClick={() => setShowDeleteModal(true)}
                className="px-4 py-2.5 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold rounded-md transition-colors whitespace-nowrap shadow-sm"
              >
                Excluir Conta
              </button>
            </div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {isMpModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6"
            onClick={() => setIsMpModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-blue-500 to-cyan-500 text-white">
                <div className="flex items-center gap-3">
                  <CreditCard size={24} className="sm:w-7 sm:h-7 opacity-90" />
                  <div>
                    <h2 className="text-xl font-bold">Mercado Pago</h2>
                    <p className="text-sm opacity-90">Credenciais de Pagamento</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsMpModalOpen(false)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/20 rounded-full transition-colors"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 bg-slate-50">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Public Key</label>
                  <input
                    type="text"
                    placeholder="Ex: APP_USR-..."
                    value={mpKeys.publicKey}
                    onChange={(e) => setMpKeys({ ...mpKeys, publicKey: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-sm transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Access Token</label>
                  <input
                    type="password"
                    placeholder="Ex: APP_USR-..."
                    value={mpKeys.accessToken}
                    onChange={(e) => setMpKeys({ ...mpKeys, accessToken: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-sm transition-all"
                  />
                  {mpConfigured && <p className="text-sm text-gray-500">Mercado Pago já configurado. Preencha o Access Token somente se desejar substituí-lo.</p>}
                  <p className="text-xs text-gray-500 mt-2 flex items-start gap-1">
                    <AlertCircle size={14} className="shrink-0 text-cyan-500" />
                    Para pegar essas credenciais, acesse o painel de Desenvolvedores do Mercado Pago e crie uma aplicação.
                  </p>
                </div>
              </div>

              <div className="p-4 sm:p-6 border-t border-gray-100 bg-gray-50 flex justify-end gap-3 rounded-b-2xl sm:rounded-b-3xl">
                <button
                  onClick={() => setIsMpModalOpen(false)}
                  className="px-5 py-2.5 text-gray-600 hover:bg-gray-200 font-semibold rounded-xl transition-all active:scale-95"
                >
                  Cancelar
                </button>
                <button
                  onClick={saveMpSettings}
                  disabled={saving || loading}
                  className="px-6 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600 text-white font-bold rounded-xl shadow-lg shadow-cyan-200/50 transition-all flex items-center gap-2 disabled:opacity-50 active:scale-95"
                >
                  <Save size={18} />
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>



      <AnimatePresence>
        {clearDataModalOpen && (
          <div className="fixed inset-0 bg-gray-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[var(--ad-surface)] rounded-lg w-full max-w-md shadow-2xl p-6 border border-[var(--ad-border)]"
            >
              <div className="w-12 h-12 bg-red-50 rounded-md flex items-center justify-center mx-auto mb-4 border border-red-100">
                <Warning size={24} className="text-red-500" />
              </div>
              <h3 className="text-lg font-bold text-[var(--ad-text)] text-center mb-2">Limpar Cache Local?</h3>
              <p className="text-[var(--ad-text-secondary)] text-sm text-center mb-6">
                Isso irá forçar o recarregamento de todos os dados da nuvem. Você precisará fazer login novamente.
                Deseja continuar?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setClearDataModalOpen(false)}
                  className="flex-1 px-4 py-2.5 bg-white border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded-md font-semibold hover:bg-gray-50 transition-colors text-sm"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleClearCache}
                  className="flex-1 px-4 py-2.5 bg-red-500 text-white rounded-md font-semibold hover:bg-red-600 transition-colors shadow-sm text-sm"
                >
                  Sim, Limpar Cache
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDeleteModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[60] p-4"
            onClick={() => { setShowDeleteModal(false); setDeletePassword(''); }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-3xl w-full max-w-md shadow-2xl p-6 sm:p-8 flex flex-col max-h-[95vh] overflow-hidden"
            >
              <div className="flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mb-5">
                  <ShieldAlert size={36} className="text-gray-900" />
                </div>
                <h3 className="text-2xl font-black text-gray-900 mb-2">Excluir sua Conta?</h3>
                <p className="text-gray-600 text-sm mb-6 leading-relaxed">
                  Esta ação é <strong>irreversível</strong>. Todos os seus dados, receitas e configurações serão apagados para sempre.
                </p>
                <div className="bg-gray-50 border-2 border-gray-100 rounded-2xl p-4 sm:p-5 mb-6 w-full text-left">
                  <label className="block text-xs font-bold text-gray-700 mb-2 uppercase tracking-wide">
                    {isGoogle ? (
                      <>
                        Digite a frase abaixo para confirmar:
                        <div className="mt-2 p-2 bg-gray-200 rounded font-mono text-center text-gray-900 select-all">
                          EXCLUIR MINHA CONTA
                        </div>
                      </>
                    ) : (
                      'Confirme sua senha para continuar'
                    )}
                  </label>
                  <input
                    type={isGoogle ? "text" : "password"}
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-gray-900 focus:ring-4 focus:ring-gray-100 transition-all outline-none text-sm font-medium"
                    placeholder={isGoogle ? "Digite a frase acima" : "Sua senha atual"}
                    autoFocus
                  />
                </div>
                <div className="flex gap-3 w-full">
                  <button
                    onClick={() => { setShowDeleteModal(false); setDeletePassword(''); }}
                    className="flex-1 px-4 py-3 sm:py-3.5 text-gray-700 bg-gray-100 rounded-xl hover:bg-gray-200 font-bold transition-all active:scale-95"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleDeleteAccount}
                    disabled={deleteLoading || !deletePassword}
                    className="flex-1 px-4 py-3 sm:py-3.5 text-white bg-gray-900 rounded-xl hover:bg-black font-bold transition-all shadow-lg shadow-gray-200 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed uppercase text-sm tracking-wide"
                  >
                    {deleteLoading ? 'Excluindo...' : 'Confirmar'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showResetModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[60] p-4"
            onClick={() => { setShowResetModal(false); setResetConfirm(''); }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-3xl w-full max-w-md shadow-2xl p-6 sm:p-8 flex flex-col max-h-[95vh] overflow-hidden"
            >
              <div className="flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mb-5">
                  <AlertTriangle size={36} className="text-red-500" />
                </div>
                <h3 className="text-2xl font-black text-gray-900 mb-2">Atenção Extrema</h3>
                <p className="text-gray-600 text-sm mb-6 leading-relaxed">
                  Você está prestes a apagar <strong>permanentemente</strong> toda sua base de dados. Suas receitas, ingredientes, fornecedores, clientes e histórico financeiro serão destruídos.
                </p>
                <div className="bg-red-50/50 border-2 border-red-100 rounded-2xl p-4 sm:p-5 mb-6 w-full text-left">
                  <label className="block text-xs font-bold text-red-700 mb-1.5 uppercase tracking-wide">
                    Digite para confirmar
                  </label>
                  <p className="text-sm font-black text-red-900 font-mono bg-red-100/50 px-2 py-1 inline-block rounded md mb-4 select-all">
                    RESETAR TUDO
                  </p>
                  <input
                    type="text"
                    value={resetConfirm}
                    onChange={(e) => setResetConfirm(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border-2 border-red-200 focus:border-red-500 focus:ring-4 focus:ring-red-100 transition-all outline-none text-sm font-mono font-bold text-center placeholder-gray-400"
                    placeholder="Digite a frase acima"
                    autoFocus
                  />
                </div>
                <div className="flex gap-3 w-full">
                  <button
                    onClick={() => { setShowResetModal(false); setResetConfirm(''); }}
                    className="flex-1 px-4 py-3 sm:py-3.5 text-gray-700 bg-gray-100 rounded-xl hover:bg-gray-200 font-bold transition-all active:scale-95"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleReset}
                    disabled={resetLoading || resetConfirm !== 'RESETAR TUDO'}
                    className="flex-1 px-4 py-3 sm:py-3.5 text-white bg-red-500 rounded-xl hover:bg-red-600 font-bold transition-all shadow-lg shadow-red-200 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed uppercase text-sm tracking-wide"
                  >
                    {resetLoading ? 'Apagando...' : 'Destruir Dados'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}



        {isTelegramModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center z-[50] p-4"
            onClick={() => setIsTelegramModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[95vh]"
            >
              <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-blue-500 to-cyan-500 text-white">
                <div className="flex items-center gap-3">
                  <Bot size={24} className="sm:w-7 sm:h-7 opacity-90" />
                  <div>
                    <h2 className="text-xl font-bold">Bot do Telegram</h2>
                    <p className="text-sm opacity-90">Simples e Rápido</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsTelegramModalOpen(false)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/20 rounded-full transition-colors"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-6 bg-slate-50 flex-1">
                <div className="p-4 rounded-xl bg-white border border-gray-100 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-sm font-semibold text-gray-700">Status do Bot:</span>
                    <span className={clsx(
                      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ring-1 ring-inset",
                      telegramBotStatus.initialized
                        ? "bg-blue-50 text-blue-700 ring-blue-600/20"
                        : "bg-red-50 text-red-700 ring-red-600/20"
                    )}>
                      <div className={clsx("w-1.5 h-1.5 rounded-full", telegramBotStatus.initialized ? "bg-blue-500 animate-pulse" : "bg-red-500")} />
                      {telegramBotStatus.initialized ? 'Online' : 'Offline'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-700">Suas Notificações:</span>
                    <span className={clsx(
                      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ring-1 ring-inset",
                      telegramSettings.authorized
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                        : "bg-gray-50 text-gray-700 ring-gray-600/20"
                    )}>
                      {telegramSettings.authorized ? 'Ativas' : 'Inativas'}
                    </span>
                  </div>
                </div>

                {!telegramSettings.authorized ? (
                  <div className="space-y-4">
                    <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl">
                      <h4 className="text-sm font-bold text-blue-900 mb-2 flex items-center gap-2">
                        <Rocket size={16} />
                        Como ativar?
                      </h4>
                      <ol className="text-xs text-blue-800 space-y-2 list-decimal list-inside">
                        <li>Clique no botão azul abaixo</li>
                        <li>No Telegram, clique em <strong>"COMEÇAR"</strong> (ou Start)</li>
                        <li>Pronto! Você já começará a receber alertas.</li>
                      </ol>
                    </div>

                    <a
                      href={`https://t.me/${(telegramBotStatus as any).username || 'bot_father'}?start=${telegramSettings.token}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={clsx(
                        "w-full flex items-center justify-center gap-2 py-4 bg-blue-500 hover:bg-blue-600 text-white font-black rounded-2xl shadow-lg shadow-blue-200 transition-all active:scale-95",
                        (!telegramBotStatus.initialized || !telegramSettings.token) && "opacity-50 pointer-events-none"
                      )}
                    >
                      <Bot size={20} />
                      Ativar no Telegram
                    </a>
                    {!telegramBotStatus.initialized && (
                      <p className="text-[10px] text-center text-red-500 font-bold">
                        Aguardando a configuração do Token pelo Administrador...
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="text-center p-8 bg-white rounded-2xl border border-gray-100 shadow-sm">
                    <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Bot size={32} className="text-blue-600" />
                    </div>
                    <h3 className="text-lg font-bold text-gray-900">Tudo Pronto!</h3>
                    <p className="text-sm text-gray-500 mt-1 mb-4">
                      Seu Telegram está autorizado para receber notificações em tempo real.
                    </p>
                    <button
                      onClick={() => setShowTelegramDisableConfirm(true)}
                      disabled={saving}
                      className="text-xs font-bold text-red-500 hover:text-red-700 transition-colors disabled:opacity-50"
                    >
                      Desativar Notificações
                    </button>
                  </div>
                )}
              </div>

              <div className="p-4 sm:p-6 border-t border-gray-100 bg-gray-50 flex justify-end gap-3 rounded-b-2xl sm:rounded-b-3xl">
                <button
                  onClick={() => setIsTelegramModalOpen(false)}
                  className="px-6 py-2.5 bg-gray-900 text-white font-bold rounded-xl shadow-lg transition-all active:scale-95"
                >
                  Fechar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {showTelegramDisableConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center z-[60] p-4"
            onClick={() => setShowTelegramDisableConfirm(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-3xl w-full max-w-sm shadow-2xl p-6 sm:p-8 text-center"
            >
              <div className="w-16 h-16 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <AlertTriangle size={32} />
              </div>
              <h3 className="text-2xl font-black text-gray-900 mb-2">Desativar Telegram?</h3>
              <p className="text-gray-500 text-sm mb-6 leading-relaxed">
                Você deixará de receber notificações de estoque e produção no seu Telegram.
              </p>

              <div className="flex flex-col gap-3">
                <button
                  onClick={handleDisableTelegram}
                  className="w-full bg-red-500 text-white font-black py-4 rounded-2xl hover:bg-red-600 transition-all shadow-lg shadow-red-100 active:scale-95"
                >
                  Sim, Desativar Agora
                </button>
                <button
                  onClick={() => setShowTelegramDisableConfirm(false)}
                  className="w-full py-3 text-gray-500 font-bold hover:bg-gray-50 rounded-xl transition-all"
                >
                  Manter Ativado
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {isMenuOrderModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center z-[60] p-4"
            onClick={() => setIsMenuOrderModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-3xl w-full max-w-md shadow-2xl flex flex-col max-h-[95vh] overflow-hidden"
            >
              <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-indigo-500 to-purple-500 text-white">
                <div className="flex items-center gap-3">
                  <LayoutDashboard size={24} className="sm:w-7 sm:h-7 opacity-90" />
                  <div>
                    <h2 className="text-xl font-bold">Reordenar Menu</h2>
                    <p className="text-sm opacity-90">Personalize o seu menu lateral</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsMenuOrderModalOpen(false)}
                  className="p-2 text-white/80 hover:text-white hover:bg-white/20 rounded-full transition-colors"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto bg-slate-50 flex-1">
                <p className="text-sm text-gray-600 mb-4">Arraste os itens usando o ícone <GripVertical size={14} className="inline text-gray-400" /> ou use as setas para mover.</p>
                <Reorder.Group axis="y" values={menuOrder} onReorder={setMenuOrder} className="space-y-2">
                  {menuOrder.map((item, index) => (
                    <Reorder.Item
                      key={item}
                      value={item}
                      className="flex items-center justify-between bg-white p-3 rounded-xl border border-gray-200 shadow-sm cursor-grab active:cursor-grabbing hover:border-indigo-200 hover:shadow-md transition-shadow relative z-0"
                    >
                      <div className="flex items-center gap-3">
                        <GripVertical size={18} className="text-gray-400" />
                        <span className="font-semibold text-gray-700 text-sm">{item}</span>
                      </div>
                      <div className="flex gap-1">
                        <button
                          onClick={() => moveItem(index, 'up')}
                          disabled={index === 0}
                          className="p-1.5 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <ArrowUp size={18} />
                        </button>
                        <button
                          onClick={() => moveItem(index, 'down')}
                          disabled={index === menuOrder.length - 1}
                          className="p-1.5 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <ArrowDown size={18} />
                        </button>
                      </div>
                    </Reorder.Item>
                  ))}
                </Reorder.Group>
              </div>

              <div className="p-4 sm:p-6 border-t border-gray-100 bg-gray-50 flex flex-col-reverse sm:flex-row justify-between gap-3 rounded-b-3xl">
                <button
                  onClick={resetMenuOrder}
                  className="px-5 py-2.5 text-red-600 hover:bg-red-50 font-semibold rounded-xl transition-all"
                >
                  Restaurar Padrão
                </button>
                <div className="flex gap-3 justify-end">
                  <button
                    onClick={() => setIsMenuOrderModalOpen(false)}
                    className="px-5 py-2.5 text-gray-600 hover:bg-gray-200 font-semibold rounded-xl transition-all"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={saveMenuOrder}
                    className="px-6 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white font-bold rounded-xl shadow-lg shadow-indigo-200/50 transition-all flex items-center gap-2"
                  >
                    <Save size={18} />
                    Salvar Ordem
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
