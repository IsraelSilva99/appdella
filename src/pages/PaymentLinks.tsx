import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link as LinkIcon, Copy, CheckCircle, ArrowSquareOut, ArrowsClockwise, CurrencyDollar, Wallet, Clock, WarningCircle, CaretRight, FileText, PaperPlaneRight, Trash } from '@phosphor-icons/react';
import axios from 'axios';
import { useToast } from '../context/ToastContext';
import { getApiError } from '../utils/apiError';

interface PaymentLink {
  id: number;
  mp_preference_id: string;
  init_point: string;
  description: string;
  amount: string;
  status: 'pending' | 'paid';
  created_at: string;
  paid_at: string | null;
}

export default function PaymentLinks() {
  const toast = useToast();
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [links, setLinks] = useState<PaymentLink[]>([]);
  const [loadingLinks, setLoadingLinks] = useState(true);
  const [isPolling, setIsPolling] = useState(false);
  const [linkToDelete, setLinkToDelete] = useState<PaymentLink | null>(null);
  const [deletingLink, setDeletingLink] = useState(false);

  useEffect(() => {
    if (!linkToDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingLink) setLinkToDelete(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [linkToDelete, deletingLink]);

  const fetchLinks = async (silent = false) => {
    try {
      if (!silent) setLoadingLinks(true);
      else setIsPolling(true);
      
      const token = localStorage.getItem('token');
      const res = await axios.get('/api/payments/standalone-link', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setLinks(res.data);
    } catch (error) {
      console.error('Erro ao buscar links:', error);
    } finally {
      if (!silent) setLoadingLinks(false);
      setIsPolling(false);
    }
  };

  useEffect(() => {
    fetchLinks();
    
    // Atualização automática a cada 10 segundos para ver status de pagamento
    const interval = setInterval(() => {
      fetchLinks(true);
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  const formatCurrencyInput = (val: string) => {
    const num = val.replace(/\D/g, '');
    if (!num) return '';
    const asFloat = parseInt(num, 10) / 100;
    return asFloat.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const handeAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatCurrencyInput(e.target.value);
    setAmount(formatted);
  };

  const getCleanAmount = () => {
    return parseFloat(amount.replace(/\./g, '').replace(',', '.'));
  };

  const handleGenerateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      toast.warning('Informe uma descrição para o pagamento.');
      return;
    }
    const cleanAmount = getCleanAmount();
    if (!cleanAmount || cleanAmount <= 0) {
      toast.warning('O valor deve ser maior que zero.');
      return;
    }

    setLoading(true);
    setGeneratedLink(null);
    setCopied(false);

    try {
      const token = localStorage.getItem('token');
      const res = await axios.post('/api/payments/standalone-link', {
        title: description.trim(),
        amount: cleanAmount
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setGeneratedLink(res.data.init_point);
      toast.success('Link de pagamento gerado com sucesso!');
      fetchLinks(); // Atualiza a lista
    } catch (error: any) {
      console.error('Erro ao gerar link:', error);
      toast.error(error.response?.data?.error || 'Erro ao gerar link. Verifique sua chave Mercado Pago.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = (linkToCopy: string) => {
    navigator.clipboard.writeText(linkToCopy);
    setCopied(true);
    toast.success('Link copiado para a área de transferência!');
    setTimeout(() => setCopied(false), 3000);
  };

  const handleReset = () => {
    setDescription('');
    setAmount('');
    setGeneratedLink(null);
    setCopied(false);
  };

  const handleDeleteLink = async (link: PaymentLink) => {
    if (deletingLink) return;
    setDeletingLink(true);
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`/api/payments/standalone-link/${link.id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setLinks(prev => prev.filter(l => l.id !== link.id));
      setLinkToDelete(null);
      toast.success('Link desativado e removido com sucesso.');
    } catch (err) {
      toast.error(getApiError(err, 'Erro ao remover link.'));
    } finally {
      setDeletingLink(false);
    }
  };

  return (
    <div className="space-y-6 md:space-y-8 max-w-5xl mx-auto pb-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-[var(--ad-text)] tracking-tight">Fechamento de Caixa</h1>
          <p className="text-[var(--ad-text-secondary)] mt-2 text-base md:text-lg">Gere links de pagamento avulsos na hora.</p>
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-blue-600 bg-blue-50 px-4 py-2 rounded-md">
          <Wallet size={18} />
          Pagamentos Mercado Pago
        </div>
      </div>

      <div className="bg-blue-50/70 border border-blue-100 rounded-lg px-4 py-3 text-xs text-blue-800 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span><strong>Taxas e repasse:</strong> seguem diretamente as condições configuradas na sua conta do Mercado Pago (Pix geralmente na hora; cartão conforme seu plano de recebimento).</span>
        <span><strong>Desativação:</strong> ao remover um link pendente, ele é expirado no Mercado Pago para impedir novos pagamentos.</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: Form & Result */}
        <div className="lg:col-span-5 space-y-6">
          <AnimatePresence mode="wait">
            {!generatedLink ? (
              <motion.form
                key="generator-form"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                onSubmit={handleGenerateLink}
                className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm p-6 md:p-8 relative overflow-hidden"
              >
                <div className="relative z-10 flex flex-col gap-6">
                  <div>
                    <label className="text-sm font-bold text-[var(--ad-text)] uppercase tracking-wider flex items-center gap-2 mb-3">
                      <FileText size={16} className="text-[var(--ad-primary)]" />
                      Descrição da Cobrança
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Ex: Bolo de Aniversário - João"
                      className="w-full px-5 py-4 bg-[var(--ad-surface-alt)] hover:bg-[var(--ad-surface)] border border-[var(--ad-border)] focus:border-[var(--ad-primary)] rounded-md outline-none transition-all text-[var(--ad-text)] placeholder-[var(--ad-text-secondary)] text-lg font-medium"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-sm font-bold text-[var(--ad-text)] uppercase tracking-wider flex items-center gap-2 mb-3">
                      <CurrencyDollar size={16} className="text-[var(--ad-primary)]" />
                      Valor Total
                    </label>
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 pl-6 flex items-center pointer-events-none">
                        <span className="text-[var(--ad-text-secondary)] group-focus-within:text-[var(--ad-primary)] font-bold text-2xl transition-colors">R$</span>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={amount}
                        onChange={handeAmountChange}
                        placeholder="0,00"
                        className="w-full pl-16 pr-6 py-5 bg-[var(--ad-surface-alt)] hover:bg-[var(--ad-surface)] border border-[var(--ad-border)] focus:border-[var(--ad-primary)] rounded-md outline-none transition-all text-4xl font-black text-[var(--ad-text)] placeholder-[var(--ad-border-hover)] tracking-tight"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="group relative w-full mt-2 inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-bold text-white transition-all bg-[var(--ad-primary)] rounded-md hover:bg-[var(--ad-primary-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--ad-primary)] disabled:opacity-70 disabled:cursor-not-allowed shadow-sm active:scale-95"
                  >
                    {loading ? (
                      <>
                        <ArrowsClockwise className="animate-spin" size={20} />
                        <span>Gerando...</span>
                      </>
                    ) : (
                      <>
                        <span className="relative z-10">Criar Link de Pagamento</span>
                        <PaperPlaneRight size={18} className="relative z-10 transition-transform group-hover:translate-x-1" />
                      </>
                    )}
                  </button>
                </div>
              </motion.form>
            ) : (
              <motion.div
                key="success-card"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-[var(--ad-surface)] rounded-lg border border-emerald-200 shadow-sm p-8 relative overflow-hidden"
              >
                <div className="relative z-10 flex flex-col items-center text-center">
                  <motion.div 
                    initial={{ scale: 0 }}
                    animate={{ scale: 1, rotate: [-10, 10, 0] }}
                    transition={{ type: "spring", bounce: 0.5, delay: 0.1 }}
                    className="w-20 h-20 bg-emerald-50 text-emerald-500 rounded-md flex items-center justify-center mb-6 shadow-sm rotate-3"
                  >
                    <CheckCircle size={40} className="fill-emerald-500 text-white" />
                  </motion.div>
                  
                  <h3 className="text-3xl font-black tracking-tight mb-2 text-[var(--ad-text)]">Pronto!</h3>
                  <p className="text-[var(--ad-text-secondary)] text-base mb-8 max-w-xs mx-auto">
                    A cobrança foi gerada e está pronta para ser enviada ao cliente.
                  </p>

                  <div className="w-full space-y-3">
                    <button
                      onClick={() => handleCopyLink(generatedLink)}
                      className={`w-full py-4 px-6 rounded-md font-bold text-lg transition-all flex items-center justify-center gap-3 ${
                        copied 
                          ? 'bg-emerald-100 text-emerald-700 shadow-sm' 
                          : 'bg-[var(--ad-primary)] text-white hover:bg-[var(--ad-primary-hover)] shadow-sm active:scale-95'
                      }`}
                    >
                      {copied ? <><CheckCircle size={22} weight="fill" /> Copiado!</> : <><Copy size={22} /> Copiar Link</>}
                    </button>
                    
                    <a
                      href={generatedLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-4 px-6 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] hover:bg-[var(--ad-surface)] text-[var(--ad-text)] rounded-md font-bold transition-all active:scale-95 flex items-center justify-center gap-2"
                    >
                      <ArrowSquareOut size={20} />
                      Testar Link
                    </a>
                  </div>

                  <button
                    onClick={handleReset}
                    className="mt-8 text-[var(--ad-text-secondary)] hover:text-[var(--ad-primary)] font-semibold transition-colors flex items-center gap-1"
                  >
                    <ArrowsClockwise size={16} />
                    Gerar nova cobrança
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right Column: History */}
        <div className="lg:col-span-7">
          <div className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm overflow-hidden h-full flex flex-col min-h-[500px]">
            <div className="px-6 py-5 border-b border-[var(--ad-border)] flex items-center justify-between bg-[var(--ad-surface-alt)]">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded-md">
                  <Clock size={20} />
                </div>
                <h3 className="text-xl font-bold text-[var(--ad-text)] tracking-tight">Cobranças Recentes</h3>
              </div>
              <button 
                onClick={() => fetchLinks()} 
                className="flex items-center gap-2 px-3 py-1.5 text-sm font-semibold text-[var(--ad-text-secondary)] hover:text-[var(--ad-primary)] hover:bg-[var(--ad-primary)]/10 rounded-md transition-colors"
              >
                <ArrowsClockwise size={16} className={loadingLinks || isPolling ? 'animate-spin' : ''} />
                {isPolling ? 'Atualizando...' : 'Atualizar'}
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto custom-scrollbar relative p-2">
              {loadingLinks && links.length === 0 ? (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="flex flex-col items-center gap-3 text-[var(--ad-text-secondary)]">
                    <ArrowsClockwise className="animate-spin text-[var(--ad-primary)]" size={32} />
                    <span className="font-medium">Carregando histórico...</span>
                  </div>
                </div>
              ) : links.length === 0 ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-8">
                  <div className="w-24 h-24 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] rounded-full flex items-center justify-center mb-6 text-[var(--ad-text-secondary)]">
                    <LinkIcon size={40} />
                  </div>
                  <h3 className="text-xl font-bold text-[var(--ad-text)] mb-2">O histórico está vazio</h3>
                  <p className="text-[var(--ad-text-secondary)] max-w-sm">
                    Gere seu primeiro link de pagamento ao lado. Ele aparecerá aqui para você acompanhar o status.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {links.map((link) => (
                    <motion.div 
                      key={link.id} 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="group p-4 hover:bg-[var(--ad-surface-alt)] rounded-md transition-colors border border-transparent hover:border-[var(--ad-border-hover)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-4 flex-1 min-w-0">
                        <div className={`mt-1 flex-shrink-0 w-12 h-12 rounded-md flex items-center justify-center border ${
                          link.status === 'paid' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'
                        }`}>
                          {link.status === 'paid' ? <CheckCircle size={24} weight="fill" /> : <Clock size={24} />}
                        </div>
                        
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-[var(--ad-text)] text-lg truncate mb-1" title={link.description}>
                            {link.description}
                          </h4>
                          
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--ad-text-secondary)] font-medium">
                            <span className="flex items-center gap-1.5 text-[var(--ad-text)] bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] px-2.5 py-0.5 rounded-md font-bold">
                              R$ {Number(link.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </span>
                            
                            <span className="flex items-center gap-1.5">
                              {link.status === 'paid' && link.paid_at ? (
                                <>
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                  Pago em {new Date(link.paid_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                                </>
                              ) : (
                                <>
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                  Criado em {new Date(link.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                                </>
                              )}
                            </span>
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2 pl-[3.5rem] sm:pl-0 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        {link.init_point && (
                          <button
                            onClick={() => handleCopyLink(link.init_point)}
                            className="p-2.5 bg-[var(--ad-surface)] border border-[var(--ad-border)] hover:border-[var(--ad-border-hover)] text-[var(--ad-text-secondary)] hover:text-[var(--ad-primary)] rounded-md transition-all shadow-sm active:scale-95 flex items-center justify-center"
                            title="Copiar Link"
                          >
                            <Copy size={18} />
                          </button>
                        )}
                        {link.init_point && link.status !== 'paid' && (
                          <a
                            href={link.init_point}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2.5 bg-[var(--ad-surface)] border border-[var(--ad-border)] hover:border-[var(--ad-border-hover)] text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)] rounded-md transition-all shadow-sm active:scale-95 flex items-center justify-center"
                            title="Abrir Link"
                          >
                            <ArrowSquareOut size={18} />
                          </a>
                        )}
                        {link.status !== 'paid' && (
                          <button
                            onClick={() => setLinkToDelete(link)}
                            className="p-2.5 bg-[var(--ad-surface)] border border-[var(--ad-border)] hover:border-red-200 hover:bg-red-50 text-[var(--ad-text-secondary)] hover:text-red-600 rounded-md transition-all shadow-sm active:scale-95 flex items-center justify-center"
                            title="Remover link pendente"
                          >
                            <Trash size={18} />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        
      </div>

      {/* Modal de confirmação de remoção de link */}
      <AnimatePresence>
        {linkToDelete && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[200] p-4" onClick={() => !deletingLink && setLinkToDelete(null)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={e => e.stopPropagation()}
              className="bg-[var(--ad-surface)] rounded-xl shadow-xl max-w-sm w-full p-6 text-center"
            >
              <WarningCircle size={32} className="text-red-500 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-[var(--ad-text)]">Desativar e remover link?</h3>
              <p className="text-sm text-[var(--ad-text-secondary)] mt-1 mb-6">
                O link <strong>"{linkToDelete.description}"</strong> (R$ {Number(linkToDelete.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}) será expirado no Mercado Pago e removido da lista.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={deletingLink}
                  onClick={() => setLinkToDelete(null)}
                  className="flex-1 py-2 rounded-md border border-[var(--ad-border)] text-xs font-medium text-[var(--ad-text-secondary)] hover:bg-[var(--ad-surface-alt)] disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deletingLink}
                  onClick={() => handleDeleteLink(linkToDelete)}
                  className="flex-1 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {deletingLink ? 'Removendo...' : 'Sim, Remover'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
