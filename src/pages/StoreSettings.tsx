import DeliverySettingsSection from '../components/DeliverySettingsSection';
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import LoadingSpinner from '../components/LoadingSpinner';
import { Storefront, Clock, MapPin, CreditCard, FloppyDisk, WarningCircle, WarningCircle as AlertCircle, CheckCircle, Image as ImageIcon, Bell, Palette, TextT, TextT as Type, Phone, InstagramLogo, InstagramLogo as InstaIcon, Link as LinkIcon, Copy, Check, ArrowSquareOut, Sparkle, ArrowsClockwise, ArrowsClockwise as RefreshCw, Lightbulb, DeviceMobile, DeviceMobile as Smartphone, Ticket, Warning, Warning as AlertTriangle, ImageSquare } from '@phosphor-icons/react';
import ImageUploader from '../components/ImageUploader';
import PageHeader from '../components/ui/PageHeader';

interface StoreSettings {
  loja_online: boolean;
  mensagem_offline: string;
  mostrar_aviso: boolean;
  titulo_aviso: string;
  texto_aviso: string;
  horario_abertura: string;
  horario_fechamento: string;
  dias_funcionamento: string;
  endereco_completo: string;
  cidade: string;
  estado: string;
  cep: string;
  whatsapp: string;
  instagram: string;
  imagem_capa: string;
  imagem_perfil: string;
  descricao_loja: string;
  titulo_loja: string;
  cor_tema: string;
  fonte: string;
  aceita_dinheiro: boolean;
  aceita_debito: boolean;
  aceita_credito: boolean;
  aceita_pix: boolean;
  aceita_vale: boolean;
  tempo_preparo_min: number;
  tempo_preparo_max: number;
}

export default function StoreSettings() {
  const [settings, setSettings] = useState<StoreSettings>({
    loja_online: true,
    mensagem_offline: '',
    mostrar_aviso: false,
    titulo_aviso: 'AVISO IMPORTANTE',
    texto_aviso: '',
    horario_abertura: '08:00',
    horario_fechamento: '18:00',
    dias_funcionamento: 'Segunda a Sexta',
    endereco_completo: '',
    cidade: '',
    estado: '',
    cep: '',
    whatsapp: '',
    instagram: '',
    imagem_capa: '/imagem_background_loja.jpg',
    imagem_perfil: '/logo_perfil_loja.avif',
    descricao_loja: '',
    titulo_loja: 'Minha Confeitaria',
    cor_tema: '#F772A3',
    fonte: 'sans',
    aceita_dinheiro: true,
    aceita_debito: true,
    aceita_credito: true,
    aceita_pix: true,
    aceita_vale: false,
    tempo_preparo_min: 30,
    tempo_preparo_max: 45
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [userSlug, setUserSlug] = useState('');
  const [originalSlug, setOriginalSlug] = useState('');
  const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null);
  const [checkingSlug, setCheckingSlug] = useState(false);
  const [copied, setCopied] = useState(false);
  const [debounceTimer, setDebounceTimer] = useState<NodeJS.Timeout | null>(null);

  useEffect(() => {
    fetchSettings();
    fetchUserData();
  }, []);

  // Limpar timer ao desmontar
  useEffect(() => {
    return () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
    };
  }, [debounceTimer]);

  const fetchSettings = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get('/api/store-settings', {
        headers: { Authorization: `Bearer ${token}` }
      });

      // Garantir que valores null sejam convertidos para string vazia
      const data = res.data;
      const sanitizedData = {
        ...data,
        ...Object.fromEntries(['aceita_dinheiro', 'aceita_debito', 'aceita_credito', 'aceita_pix', 'aceita_vale'].map(key => [key, Boolean(data[key])])),
        mensagem_offline: data.mensagem_offline || '',
        titulo_aviso: data.titulo_aviso || '',
        texto_aviso: data.texto_aviso || '',
        endereco_completo: data.endereco_completo || '',
        cidade: data.cidade || '',
        estado: data.estado || '',
        cep: data.cep || '',
        whatsapp: data.whatsapp || '',
        instagram: data.instagram || '',
        imagem_capa: data.imagem_capa || '/imagem_background_loja.jpg',
        imagem_perfil: data.imagem_perfil || '/logo_perfil_loja.avif',
        descricao_loja: data.descricao_loja || '',
        titulo_loja: data.titulo_loja || 'Minha Confeitaria',
        cor_tema: data.cor_tema || '#F772A3',
        fonte: data.fonte || 'sans',
        dias_funcionamento: data.dias_funcionamento || '',
      };

      setSettings(sanitizedData);
    } catch (error) {
      console.error('Erro ao carregar configurações:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchUserData = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setUserSlug(res.data.slug || '');
      setOriginalSlug(res.data.slug || '');
    } catch (error) {
      console.error('Erro ao carregar dados do usuário:', error);
    }
  };

  const checkSlugAvailability = async (slug: string) => {
    if (!slug || slug === originalSlug) {
      setSlugAvailable(null);
      return;
    }

    setCheckingSlug(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`/api/users/check-slug/${slug}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setSlugAvailable(res.data.available);
    } catch (error: any) {
      console.error('Erro ao verificar slug:', error);
      setSlugAvailable(false);
    } finally {
      setCheckingSlug(false);
    }
  };

  const handleSlugChange = (value: string) => {
    // Permitir apenas caracteres válidos para URL
    const sanitized = value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/--+/g, '-');
    setUserSlug(sanitized);

    // Limpar timer anterior
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }

    // Se for o mesmo que o original, não precisa verificar
    if (sanitized === originalSlug) {
      setSlugAvailable(null);
      return;
    }

    // Verificar disponibilidade com debounce
    if (sanitized.length >= 3) {
      const timer = setTimeout(() => {
        checkSlugAvailability(sanitized);
      }, 500);
      setDebounceTimer(timer);
    } else {
      setSlugAvailable(null);
    }
  };

  const handleSaveSlug = async () => {
    if (!userSlug || userSlug === originalSlug) {
      setMessage({ type: 'error', text: 'O link não foi alterado!' });
      return;
    }

    if (userSlug.length < 3) {
      setMessage({ type: 'error', text: 'O link deve ter no mínimo 3 caracteres!' });
      return;
    }

    if (slugAvailable === false) {
      setMessage({ type: 'error', text: 'Este link já está em uso!' });
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const token = localStorage.getItem('token');
      const response = await axios.put('/api/users/slug', { slug: userSlug }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setOriginalSlug(userSlug);
      setSlugAvailable(null);
      setMessage({ type: 'success', text: 'Link personalizado atualizado com sucesso!' });
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Recarregar dados do usuário
      await fetchUserData();

      setTimeout(() => setMessage(null), 5000);
    } catch (error: any) {
      console.error('Erro ao salvar slug:', error);
      setMessage({
        type: 'error',
        text: error.response?.data?.error || 'Erro ao atualizar link'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      const token = localStorage.getItem('token');
      await axios.put('/api/store-settings', settings, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setMessage({ type: 'success', text: 'Configurações atualizadas! Todas as alterações foram salvas e já estão disponíveis no seu cardápio online.' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => setMessage(null), 3000);
    } catch (error: any) {
      setMessage({
        type: 'error',
        text: error.response?.data?.error || 'Erro ao salvar configurações'
      });
    } finally {
      setSaving(false);
    }
  };

  const copyToClipboard = () => {
    const url = `${window.location.origin}/menu/${userSlug}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const openPublicMenu = () => {
    window.open(`/menu/${userSlug}`, '_blank');
  };

  if (loading) {
    return <LoadingSpinner message="Carregando configurações..." />;
  }

  return (
    <div className="max-w-4xl mx-auto p-3 sm:p-4 md:p-6">
      <PageHeader
        title="Configurações da Loja"
        subtitle="Configure as informações exibidas no cardápio online"
      />

      <DeliverySettingsSection />

      {message && (
        <div className={`mb - 4 sm: mb - 5 md: mb - 6 p - 3 sm: p - 4 rounded - lg sm: rounded - xl flex items - start sm: items - center gap - 2 ${message.type === 'success'
          ? 'bg-green-50 text-green-800 border border-green-200'
          : 'bg-red-50 text-red-800 border border-red-200'
          } `}>
          {message.type === 'success' ? (
            <CheckCircle size={18} className="flex-shrink-0 sm:w-5 sm:h-5" />
          ) : (
            <AlertCircle size={18} className="flex-shrink-0 sm:w-5 sm:h-5" />
          )}
          <span className="text-sm sm:text-base">{message.text}</span>
        </div>
      )}

      {/* Link Público Personalizado */}
      <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] p-3 sm:p-4 md:p-6 mb-3 sm:mb-4 md:mb-6 shadow-sm">
        <div className="flex items-start gap-2 sm:gap-3 mb-3 sm:mb-4">
          <div className="flex-shrink-0">
            <LinkIcon size={18} className="sm:w-5 sm:h-5 text-[var(--ad-primary)]" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm sm:text-base font-semibold text-gray-900">Link Público do Cardápio</h3>
            <p className="text-xs text-gray-500 mt-0.5">Personalize o endereço do seu cardápio online</p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
              Editar Link Personalizado
            </label>
            <div className="space-y-2 sm:space-y-3">
              {/* Input do link */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center border border-gray-300 rounded-lg overflow-hidden focus-within:border-pink-400 focus-within:ring-2 focus-within:ring-pink-100">
                <span className="px-2 sm:px-3 py-2 sm:py-2.5 bg-gray-100 text-gray-600 text-xs sm:text-sm border-b sm:border-b-0 sm:border-r-2 border-gray-300 font-mono truncate">
                  {window.location.origin}/menu/
                </span>
                <input
                  type="text"
                  value={userSlug || ''}
                  onChange={(e) => handleSlugChange(e.target.value)}
                  className="flex-1 px-2 sm:px-3 py-2 sm:py-2.5 outline-none font-mono text-xs sm:text-sm"
                  placeholder="seu-link-aqui"
                  minLength={3}
                />
              </div>

              {/* Feedback de validação */}
              {userSlug !== originalSlug && (
                <div className="space-y-2 sm:space-y-3">
                  <div className="min-h-[20px] sm:min-h-[24px]">
                    {checkingSlug ? (
                      <p className="text-xs md:text-sm text-gray-600 flex items-center gap-2">
                        <span className="flex items-center gap-2">
                          <RefreshCw size={14} className="animate-spin" />
                          Verificando disponibilidade...
                        </span>
                      </p>
                    ) : slugAvailable === true ? (
                      <p className="text-xs md:text-sm text-green-600 font-semibold flex items-start gap-2">
                        <CheckCircle size={14} className="flex-shrink-0" />
                        <span>Link disponível! Clique em "Salvar" abaixo</span>
                      </p>
                    ) : slugAvailable === false ? (
                      <p className="text-xs md:text-sm text-red-600 font-semibold flex items-start gap-2">
                        <AlertCircle size={14} className="flex-shrink-0" />
                        <span>Este link já está em uso. Tente outro.</span>
                      </p>
                    ) : userSlug.length < 3 ? (
                      <p className="text-xs md:text-sm text-orange-600 flex items-center gap-1.5">
                        <AlertTriangle size={13} className="flex-shrink-0" />
                        Precisa ter no mínimo 3 caracteres
                      </p>
                    ) : (
                      <p className="text-xs md:text-sm text-gray-500">Verificando...</p>
                    )}
                  </div>

                  <button
                    onClick={handleSaveSlug}
                    disabled={saving || slugAvailable !== true}
                    type="button"
                    className="w-full sm:w-auto px-4 py-2.5 bg-[var(--ad-primary)] text-white rounded-md hover:bg-[var(--ad-primary-hover)] transition-colors font-semibold disabled:opacity-40 disabled:cursor-not-allowed text-sm flex items-center justify-center gap-2"
                  >
                    <FloppyDisk size={16} />
                    {saving ? 'Salvando...' : 'Salvar Novo Link'}
                  </button>
                </div>
              )}

              <p className="text-sm text-gray-600 flex items-start gap-2">
                <Lightbulb size={16} className="flex-shrink-0 mt-0.5" />
                <span>Use apenas letras minúsculas, números e hífens. Ex: minha-confeitaria, doces-da-maria</span>
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-gray-200">
            <p className="text-xs sm:text-sm font-medium text-gray-700 mb-2">Link Atual:</p>
            <div className="space-y-2">
              <div className="bg-gray-50 px-2 sm:px-3 md:px-4 py-2 md:py-3 rounded-lg font-mono text-xs sm:text-sm text-gray-800 overflow-x-auto border border-gray-200 break-all">
                {window.location.origin}/menu/{originalSlug}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={copyToClipboard}
                  className="flex-1 px-3 sm:px-4 py-2.5 sm:py-3 bg-white border border-[var(--ad-border)] hover:bg-gray-50 text-[var(--ad-text-secondary)] rounded-md transition-colors flex items-center justify-center gap-2 font-semibold text-sm"
                >
                  {copied ? (
                    <>
                      <Check size={16} className="text-green-500" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={16} />
                      <span>Copiar Link</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={openPublicMenu}
                  className="flex-1 px-3 sm:px-4 py-2.5 sm:py-3 bg-[var(--ad-primary)] text-white rounded-md hover:bg-[var(--ad-primary-hover)] transition-colors flex items-center justify-center gap-2 font-semibold text-sm"
                >
                  <ArrowSquareOut size={16} />
                  <span>Visualizar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4 md:space-y-6">
        {/* Status da Loja */}
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-3 sm:p-4 md:p-6">
          <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] mb-3 sm:mb-4 flex items-center gap-2">
            <Storefront size={18} className="sm:w-5 sm:h-5 text-[var(--ad-primary)]" />
            Status da Loja
          </h2>

          <div className="space-y-3 sm:space-y-4">
            <div className="flex items-start sm:items-center gap-2 sm:gap-3">
              <input
                type="checkbox"
                id="loja_online"
                checked={settings.loja_online}
                onChange={(e) => setSettings({ ...settings, loja_online: e.target.checked })}
                className="w-4 h-4 sm:w-5 sm:h-5 text-pink-500 rounded focus:ring-2 focus:ring-pink-400 mt-0.5 sm:mt-0 flex-shrink-0"
              />
              <label htmlFor="loja_online" className="font-medium text-sm sm:text-base text-gray-900">
                Loja Online (exibe badge verde no cardápio)
              </label>
            </div>

            {!settings.loja_online ? (
              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                  Mensagem quando loja estiver offline
                </label>
                <textarea
                  value={settings.mensagem_offline}
                  onChange={(e) => setSettings({ ...settings, mensagem_offline: e.target.value })}
                  rows={2}
                  className="w-full px-3 sm:px-4 py-2 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
                  placeholder="Ex: Voltamos às 14h ou Fechado temporariamente"
                />
              </div>
            ) : null}
          </div>
        </div>

        {/* Design do Cardápio */}
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-3 sm:p-4 md:p-6">
          <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] mb-3 sm:mb-4 flex items-center gap-2">
            <Palette size={18} className="sm:w-5 sm:h-5 text-[var(--ad-primary)]" />
            Design do Cardápio
          </h2>

          <div className="space-y-3 sm:space-y-4">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                Nome da Loja / Título do Cardápio
              </label>
              <input
                type="text"
                value={settings.titulo_loja}
                onChange={(e) => setSettings({ ...settings, titulo_loja: e.target.value })}
                className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
                placeholder="Ex: Doces da Maria"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                  Cor do Tema
                </label>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={settings.cor_tema}
                    onChange={(e) => setSettings({ ...settings, cor_tema: e.target.value })}
                    className="h-11 w-20 rounded-lg border border-gray-300 p-1 cursor-pointer flex-shrink-0"
                  />
                  <input
                    type="text"
                    value={settings.cor_tema}
                    onChange={(e) => setSettings({ ...settings, cor_tema: e.target.value })}
                    className="w-28 sm:w-32 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent uppercase font-mono"
                    placeholder="#F772A3"
                    maxLength={7}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                  <Type size={14} className="sm:w-4 sm:h-4" /> Fonte
                </label>
                <select
                  value={settings.fonte}
                  onChange={(e) => setSettings({ ...settings, fonte: e.target.value })}
                  className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent bg-white"
                >
                  <option value="sans">Moderna (Sans-serif)</option>
                  <option value="serif">Elegante (Serif)</option>
                  <option value="mono">Técnica (Monospace)</option>
                  <option value="cursive">Manuscrita (Cursive)</option>
                </select>
              </div>
            </div>

            <ImageUploader
              label="Imagem de Capa"
              currentImage={settings.imagem_capa}
              onUploadComplete={(url) => setSettings({ ...settings, imagem_capa: url })}
              aspect={3} // 1200x400 as recommended
              description="A imagem que aparece no topo do seu cardápio. Recomendado: 1200x400px."
            />

            <ImageUploader
              label="Logo da Loja"
              currentImage={settings.imagem_perfil}
              onUploadComplete={(url) => setSettings({ ...settings, imagem_perfil: url })}
              cropShape="round"
              aspect={1}
              description="A logo circular exibida no topo do seu cardápio."
            />

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                Descrição da Loja / Mensagem de Boas-vindas
              </label>
              <textarea
                value={settings.descricao_loja}
                onChange={(e) => setSettings({ ...settings, descricao_loja: e.target.value })}
                rows={3}
                className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
                placeholder="Ex: Bolos artesanais feitos com amor e ingredientes selecionados"
              />
            </div>
          </div>
        </div>

        {/* Contato e Redes Sociais */}
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-3 sm:p-4 md:p-6">
          <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] mb-3 sm:mb-4 flex items-center gap-2">
            <Phone size={18} className="sm:w-5 sm:h-5 text-[var(--ad-primary)]" />
            Contato e Redes Sociais
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                WhatsApp / Telefone
              </label>
              <input
                type="text"
                value={settings.whatsapp}
                onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value })}
                className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
                placeholder="(00) 00000-0000"
              />
              <p className="text-xs text-gray-500 mt-1">Será usado no botão de contato do cardápio</p>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                <InstaIcon size={14} className="sm:w-4 sm:h-4" /> Instagram
              </label>
              <input
                type="text"
                value={settings.instagram}
                onChange={(e) => setSettings({ ...settings, instagram: e.target.value })}
                className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
                placeholder="@seu.perfil"
              />
              <p className="text-xs text-gray-500 mt-1">Link para seu perfil no Instagram</p>
            </div>
          </div>
        </div>

        {/* Aviso no Cardápio */}
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-3 sm:p-4 md:p-6">
          <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] mb-3 sm:mb-4 flex items-center gap-2">
            <Bell size={18} className="sm:w-5 sm:h-5 text-[var(--ad-primary)]" />
            Aviso no Cardápio
          </h2>

          <div className="space-y-3 sm:space-y-4">
            <div className="flex items-start sm:items-center gap-2 sm:gap-3">
              <input
                type="checkbox"
                id="mostrar_aviso"
                checked={settings.mostrar_aviso}
                onChange={(e) => setSettings({ ...settings, mostrar_aviso: e.target.checked })}
                className="w-4 h-4 sm:w-5 sm:h-5 text-pink-500 rounded focus:ring-2 focus:ring-pink-400 mt-0.5 sm:mt-0 flex-shrink-0"
              />
              <label htmlFor="mostrar_aviso" className="font-medium text-sm sm:text-base text-gray-900">
                Exibir card de aviso no cardápio
              </label>
            </div>

            {settings.mostrar_aviso ? (
              <>
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                    Título do Aviso
                  </label>
                  <input
                    type="text"
                    value={settings.titulo_aviso}
                    onChange={(e) => setSettings({ ...settings, titulo_aviso: e.target.value })}
                    className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
                    placeholder="AVISO IMPORTANTE"
                  />
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                    Texto do Aviso
                  </label>
                  <textarea
                    value={settings.texto_aviso}
                    onChange={(e) => setSettings({ ...settings, texto_aviso: e.target.value })}
                    rows={3}
                    className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
                    placeholder="Ex: Pedido mínimo de R$ 50,00. Entregas apenas nos finais de semana."
                  />
                </div>
              </>
            ) : null}
          </div>
        </div>

        {/* Horário de Funcionamento */}
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-3 sm:p-4 md:p-6">
          <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] mb-3 sm:mb-4 flex items-center gap-2">
            <Clock size={18} className="sm:w-5 sm:h-5 text-[var(--ad-primary)]" />
            Horário de Funcionamento
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                Abertura
              </label>
              <input
                type="time"
                value={settings.horario_abertura}
                onChange={(e) => setSettings({ ...settings, horario_abertura: e.target.value })}
                className="w-full px-2 sm:px-3 md:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                Fechamento
              </label>
              <input
                type="time"
                value={settings.horario_fechamento}
                onChange={(e) => setSettings({ ...settings, horario_fechamento: e.target.value })}
                className="w-full px-2 sm:px-3 md:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                Dias de Funcionamento
              </label>
              <input
                type="text"
                value={settings.dias_funcionamento}
                onChange={(e) => setSettings({ ...settings, dias_funcionamento: e.target.value })}
                className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
                placeholder="Ex: Segunda a Sexta"
              />
            </div>
          </div>
        </div>

        {/* Endereço */}
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-3 sm:p-4 md:p-6">
          <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] mb-3 sm:mb-4 flex items-center gap-2">
            <MapPin size={18} className="sm:w-5 sm:h-5 text-[var(--ad-primary)]" />
            Endereço
          </h2>

          <div className="space-y-3 sm:space-y-4">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                Endereço Completo
              </label>
              <textarea
                value={settings.endereco_completo}
                onChange={(e) => setSettings({ ...settings, endereco_completo: e.target.value })}
                rows={2}
                className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
                placeholder="Rua, número, bairro..."
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
              <div className="col-span-2 sm:col-span-2">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                  Cidade
                </label>
                <input
                  type="text"
                  value={settings.cidade}
                  onChange={(e) => setSettings({ ...settings, cidade: e.target.value })}
                  className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                  UF
                </label>
                <input
                  type="text"
                  value={settings.estado}
                  onChange={(e) => setSettings({ ...settings, estado: e.target.value.toUpperCase() })}
                  maxLength={2}
                  className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent uppercase text-center"
                  placeholder="SP"
                />
              </div>

              <div className="col-span-2 sm:col-span-3">
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                  CEP
                </label>
                <input
                  type="text"
                  value={settings.cep}
                  onChange={(e) => setSettings({ ...settings, cep: e.target.value })}
                  className="w-full px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
                  placeholder="00000-000"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Formas de Pagamento */}
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-3 sm:p-4 md:p-6">
          <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] mb-3 sm:mb-4 flex items-center gap-2">
            <CreditCard size={18} className="sm:w-5 sm:h-5 text-[var(--ad-primary)]" />
            Formas de Pagamento
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3">
              <input
                type="checkbox"
                id="aceita_dinheiro"
                checked={settings.aceita_dinheiro}
                onChange={(e) => setSettings({ ...settings, aceita_dinheiro: e.target.checked })}
                className="w-4 h-4 sm:w-5 sm:h-5 text-pink-500 rounded focus:ring-2 focus:ring-pink-400 flex-shrink-0"
              />
              <label htmlFor="aceita_dinheiro" className="font-medium text-sm sm:text-base text-gray-900">
                Dinheiro
              </label>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <input
                type="checkbox"
                id="aceita_pix"
                checked={settings.aceita_pix}
                onChange={(e) => setSettings({ ...settings, aceita_pix: e.target.checked })}
                className="w-4 h-4 sm:w-5 sm:h-5 text-pink-500 rounded focus:ring-2 focus:ring-pink-400 flex-shrink-0"
              />
              <label htmlFor="aceita_pix" className="font-medium text-sm sm:text-base text-gray-900 flex items-center gap-2">
                <Smartphone size={16} className="sm:w-[18px] sm:h-[18px] text-pink-600" />
                PIX
              </label>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <input
                type="checkbox"
                id="aceita_debito"
                checked={settings.aceita_debito}
                onChange={(e) => setSettings({ ...settings, aceita_debito: e.target.checked })}
                className="w-4 h-4 sm:w-5 sm:h-5 text-pink-500 rounded focus:ring-2 focus:ring-pink-400 flex-shrink-0"
              />
              <label htmlFor="aceita_debito" className="font-medium text-sm sm:text-base text-gray-900 flex items-center gap-2">
                <CreditCard size={16} className="sm:w-[18px] sm:h-[18px] text-blue-600" />
                <span className="hidden sm:inline">Cartão de Débito</span>
                <span className="sm:hidden">Débito</span>
              </label>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <input
                type="checkbox"
                id="aceita_credito"
                checked={settings.aceita_credito}
                onChange={(e) => setSettings({ ...settings, aceita_credito: e.target.checked })}
                className="w-4 h-4 sm:w-5 sm:h-5 text-pink-500 rounded focus:ring-2 focus:ring-pink-400 flex-shrink-0"
              />
              <label htmlFor="aceita_credito" className="font-medium text-sm sm:text-base text-gray-900 flex items-center gap-2">
                <CreditCard size={16} className="sm:w-[18px] sm:h-[18px] text-purple-600" />
                <span className="hidden sm:inline">Cartão de Crédito</span>
                <span className="sm:hidden">Crédito</span>
              </label>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 sm:col-span-2">
              <input
                type="checkbox"
                id="aceita_vale"
                checked={settings.aceita_vale}
                onChange={(e) => setSettings({ ...settings, aceita_vale: e.target.checked })}
                className="w-4 h-4 sm:w-5 sm:h-5 text-pink-500 rounded focus:ring-2 focus:ring-pink-400 flex-shrink-0"
              />
              <label htmlFor="aceita_vale" className="font-medium text-sm sm:text-base text-gray-900 flex items-center gap-2">
                <Ticket size={16} className="sm:w-[18px] sm:h-[18px] text-orange-600" />
                Vale Refeição
              </label>
            </div>
          </div>
        </div>

        {/* Tempo de Preparo */}
        <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-3 sm:p-4 md:p-6">
          <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] mb-3 sm:mb-4 flex items-center gap-2">
            <Clock size={18} className="sm:w-5 sm:h-5 text-[var(--ad-text-secondary)]" />
            Tempo de Preparo
          </h2>

          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                Tempo Mínimo (min)
              </label>
              <input
                type="number"
                value={settings.tempo_preparo_min}
                onChange={(e) => setSettings({ ...settings, tempo_preparo_min: parseInt(e.target.value) || 0 })}
                min="0"
                className="w-full px-2 sm:px-3 md:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                Tempo Máximo (min)
              </label>
              <input
                type="number"
                value={settings.tempo_preparo_max}
                onChange={(e) => setSettings({ ...settings, tempo_preparo_max: parseInt(e.target.value) || 0 })}
                min="0"
                className="w-full px-2 sm:px-3 md:px-4 py-2 sm:py-2.5 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-transparent"
              />
            </div>
          </div>
        </div>

        {/* C - Credenciais Externas (Mercado Pago) Removidas - Agora em Configurações Gerais */}
        {/* Rodapé Dinâmico */}
        <div className="sticky bottom-0 bg-[var(--ad-surface)]/90 backdrop-blur-md border-t border-[var(--ad-border)] p-4 sm:p-6 -mx-3 sm:-mx-4 md:-mx-6 -mb-6 mt-8 z-40 rounded-b-md shadow-sm">
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto sm:ml-auto px-6 py-3 sm:py-3.5 bg-[var(--ad-primary)] text-white rounded-md font-bold hover:bg-[var(--ad-primary-hover)] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-sm text-sm sm:text-base"
          >
            <FloppyDisk size={18} className="sm:w-5 sm:h-5" />
            {saving ? 'Salvando...' : 'Salvar Configurações'}
          </button>
        </div>
      </form>
    </div>
  );
}
