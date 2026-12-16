import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { PaperPlaneRight as Send, Robot as Bot, User, SpinnerGap as Loader2, MagicWand as Sparkles } from '@phosphor-icons/react';
import { motion } from 'framer-motion';
import axios from 'axios';
import ProUpgradeModal from '../components/ProUpgradeModal';
import { getApiError, isProPlanError } from '../utils/apiError';
import { usePlanUsage } from '../hooks/usePlanUsage';

interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
}

export default function AIChef() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'model',
      text: 'Olá! Sou seu assistente Chef Confeiteiro. Posso ajudar com receitas, substituições de ingredientes, dicas de precificação ou técnicas de confeitaria. O que vamos preparar hoje?'
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [proModal, setProModal] = useState<{ open: boolean; message?: string }>({ open: false });
  const { isPro, loaded: usageLoaded } = usePlanUsage();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      text: input
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await axios.post('/api/ai-chef/chat', { message: userMessage.text });
      const responseText = response.data.text;

      const botMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: responseText
      };

      setMessages(prev => [...prev, botMessage]);
    } catch (error) {
      console.error("Erro na IA:", error);
      const errMsg = getApiError(error, 'Desculpe, tive um problema na cozinha. Pode tentar novamente?');
      if (isProPlanError(error)) {
        setProModal({ open: true, message: errMsg });
      }
      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: errMsg
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] md:h-[calc(100vh-5rem)] bg-[var(--ad-surface)] rounded-lg overflow-hidden shadow-sm border border-[var(--ad-border)]">
      {/* Header */}
      <div className="shrink-0 bg-[var(--ad-primary)] px-4 py-3.5 text-white flex items-center gap-3 shadow-sm">
        <div className="p-2 bg-white/20 rounded-md backdrop-blur-sm">
          <Sparkles size={22} weight="fill" className="text-white" />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h2 className="font-bold text-base sm:text-lg leading-tight">Chefe IA (ajuda com receitas)</h2>
            {usageLoaded && !isPro && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-white/25 text-white">PRO</span>
            )}
          </div>
          <p className="text-white/90 text-xs font-medium">Especialista em Confeitaria e Precificação</p>
        </div>
      </div>

      {usageLoaded && !isPro && (
        <div className="shrink-0 bg-rose-50 border-b border-rose-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-xs sm:text-sm text-rose-900 font-medium">
            <strong className="font-bold">Recurso PRO:</strong> o Chefe IA responde dúvidas de receitas, substituições e preços no Plano Pro.
          </p>
          <button
            type="button"
            onClick={() => setProModal({ open: true, message: 'O Chefe IA é exclusivo do Plano Pro. Desbloqueie respostas instantâneas para suas receitas e precificação!' })}
            className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0 self-start sm:self-auto transition-colors"
          >
            Conhecer Plano PRO
          </button>
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[var(--ad-surface-alt)]">
        {messages.map((msg) => (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div className={`flex max-w-[85%] md:max-w-[70%] gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${msg.role === 'user' ? 'bg-[var(--ad-text)] text-[var(--ad-surface)]' : 'bg-[var(--ad-primary)]/10 text-[var(--ad-primary)]'
                }`}>
                {msg.role === 'user' ? <User size={16} weight="fill" /> : <Bot size={16} weight="fill" />}
              </div>
              <div className={`p-4 rounded-lg shadow-sm text-sm leading-relaxed ${msg.role === 'user'
                  ? 'bg-[var(--ad-text)] text-[var(--ad-surface)] rounded-tr-none'
                  : 'bg-[var(--ad-surface)] text-[var(--ad-text)] rounded-tl-none border border-[var(--ad-border)]'
                }`}>
                <ReactMarkdown
                  components={{
                    ul: ({ node, ...props }) => <ul className="list-disc pl-4 my-2" {...props} />,
                    ol: ({ node, ...props }) => <ol className="list-decimal pl-4 my-2" {...props} />,
                    strong: ({ node, ...props }) => <span className="font-bold" {...props} />,
                  }}
                >
                  {msg.text}
                </ReactMarkdown>
              </div>
            </div>
          </motion.div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="flex gap-3 max-w-[85%]">
              <div className="w-8 h-8 rounded-full bg-[var(--ad-primary)]/10 text-[var(--ad-primary)] flex items-center justify-center flex-shrink-0">
                <Bot size={16} weight="fill" />
              </div>
              <div className="bg-[var(--ad-surface)] p-4 rounded-lg rounded-tl-none border border-[var(--ad-border)] shadow-sm flex items-center gap-2">
                <Loader2 size={16} className="animate-spin text-[var(--ad-primary)]" />
                <span className="text-[var(--ad-text-secondary)] text-sm">Pensando na receita...</span>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-[var(--ad-surface)] border-t border-[var(--ad-border)]">
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Pergunte sobre receitas, custos ou dicas..."
            className="flex-1 px-4 py-3 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none transition-all bg-[var(--ad-surface-alt)] focus:bg-[var(--ad-surface)] text-[var(--ad-text)] placeholder-[var(--ad-text-secondary)]"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="bg-[var(--ad-primary)] text-white p-3 rounded-md hover:bg-[var(--ad-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            <Send size={20} weight="fill" />
          </button>
        </form>
      </div>

      <ProUpgradeModal
        isOpen={proModal.open}
        onClose={() => setProModal({ open: false })}
        message={proModal.message}
      />
    </div>
  );
}
