import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { PRO_PLANS, formatPlanBRL } from '../shared/plans';
import {
    Store, LineChart, CheckCircle2, ShoppingBag,
    Star, Quote, ChevronDown, ChevronUp, ChevronRight, ShieldCheck,
    CreditCard, QrCode, TicketPercent, AlertTriangle, Lock, Zap,
    HeartHandshake, TrendingUp, Clock, Smartphone, Users, Lightbulb,
    MessageCircle, ArrowRight, BadgeCheck, Flame, Sparkles
} from 'lucide-react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { CupcakeIcon } from '../components/CupcakeIcon';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

/* ─────────────────────────────────────────────
   ATENÇÃO – SEO:
   Adicione as tags abaixo no <head> do seu HTML (index.html / _document.tsx):

   <title>AppDella – Sistema de Gestão para Confeitarias | Fichas Técnicas, Cardápio Digital e Pix</title>
   <meta name="description" content="Precifique com exatidão, venda pelo cardápio digital e receba por Pix ou cartão. Mais de 500 confeiteiras já pararam de perder dinheiro com o AppDella." />
   <meta name="keywords" content="sistema para confeitaria, precificação de doces, ficha técnica automática, cardápio digital, gestão de confeitaria" />
   <link rel="canonical" href="https://appdella.com.br/" />

   Schema.org (SoftwareApplication):
   <script type="application/ld+json">
   { "@context":"https://schema.org","@type":"SoftwareApplication","name":"AppDella",
     "applicationCategory":"BusinessApplication","operatingSystem":"Web, Android, iOS",
     "offers":{"@type":"Offer","priceCurrency":"BRL","price":"0"},
     "aggregateRating":{"@type":"AggregateRating","ratingValue":"5","reviewCount":"127"} }
   </script>
   ───────────────────────────────────────────── */

// ── Ícone WhatsApp ──────────────────────────────────────────────────────────
const WhatsAppIcon = ({ size = 16, className = "" }: { size?: number; className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill="currentColor" className={`bi bi-whatsapp ${className}`} viewBox="0 0 16 16">
        <path d="M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.9 7.9 0 0 0 13.6 2.326zM7.994 14.521a6.6 6.6 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232" />
    </svg>
);

// ── Animação de entrada ────────────────────────────────────────────────────
const FadeIn = ({
    children, delay = 0, direction = 'up',
}: {
    children: React.ReactNode; delay?: number; direction?: 'up' | 'left' | 'right';
}) => {
    const dirs = { up: { y: 40, x: 0 }, left: { x: 40, y: 0 }, right: { x: -40, y: 0 } };
    return (
        <motion.div
            initial={{ opacity: 0, ...dirs[direction] }}
            whileInView={{ opacity: 1, x: 0, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.65, delay, ease: 'easeOut' }}
        >
            {children}
        </motion.div>
    );
};

// ── Contador numérico ──────────────────────────────────────────────────────
const CountUp = ({ end, suffix = '', duration = 2000 }: { end: number; suffix?: string; duration?: number }) => {
    const [count, setCount] = useState(0);
    const ref = useRef<HTMLSpanElement>(null);
    const started = useRef(false);

    useEffect(() => {
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && !started.current) {
                started.current = true;
                const step = end / (duration / 16);
                let current = 0;
                const timer = setInterval(() => {
                    current = Math.min(current + step, end);
                    setCount(Math.floor(current));
                    if (current >= end) clearInterval(timer);
                }, 16);
            }
        }, { threshold: 0.5 });
        if (ref.current) observer.observe(ref.current);
        return () => observer.disconnect();
    }, [end, duration]);

    return <span ref={ref}>{count}{suffix}</span>;
};

// ── Botão CTA principal ────────────────────────────────────────────────────
const PrimaryBtn = ({ to, children, className = '' }: { to: string; children: React.ReactNode; className?: string }) => (
    <Link
        to={to}
        className={cn(
            "group inline-flex items-center justify-center gap-2 bg-[#FF70A0] hover:bg-[#FA2C63] text-white font-extrabold px-8 py-4 rounded-full shadow-xl shadow-pink-200/50 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-pink-300/80 active:scale-95",
            className
        )}
    >
        {children}
        <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform duration-200" />
    </Link>
);

// ════════════════════════════════════════════════════════════════════════════
export default function LandingPage() {
    const [faqOpen, setFaqOpen] = useState<number | null>(null);
    const [scrolled, setScrolled] = useState(false);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 12);
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    const toggleFaq = (i: number) => setFaqOpen(faqOpen === i ? null : i);

    return (
        <div className="min-h-screen bg-[#F7F9FA] text-gray-900 font-sans selection:bg-pink-100 scroll-smooth overflow-x-hidden">

            {/* ── WHATSAPP FLUTUANTE ─────────────────────────────────────── */}
            <a
                href="https://wa.me/5511959619159?text=Ol%C3%A1!%20Quero%20saber%20mais%20sobre%20o%20AppDella"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Falar com suporte via WhatsApp"
                title="Falar no WhatsApp"
                className="fixed bottom-6 right-6 z-50 group inline-flex items-center justify-center sm:justify-start gap-0 sm:gap-3 bg-[#25D366] text-white w-14 h-14 sm:w-auto sm:h-auto sm:pl-4 sm:pr-5 sm:py-3.5 rounded-full shadow-2xl hover:shadow-green-400/40 hover:scale-105 transition-all duration-300"
            >
                <WhatsAppIcon size={24} />
                <span className="text-sm font-bold hidden sm:block">Falar no WhatsApp</span>
            </a>

            {/* ── HEADER ────────────────────────────────────────────────── */}
            <header
                className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${scrolled ? 'bg-white/95 backdrop-blur-lg border-b border-[#F0E6EA] shadow-sm' : 'bg-transparent'}`}
            >
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex justify-between items-center h-[72px]">
                        {/* Logo */}
                        <a href="/" aria-label="AppDella – voltar ao início" className="flex items-center gap-2">
                            <div className="w-9 h-9 bg-gradient-to-br from-[#FF70A0] to-[#FA2C63] rounded-2xl flex items-center justify-center text-white shadow-md shadow-pink-200">
                                <CupcakeIcon size={20} strokeWidth={2.5} white={true} />
                            </div>
                            <span className="text-xl font-black tracking-tight text-gray-900">
                                App<span className="text-[#FF70A0]">Della</span>
                            </span>
                        </a>

                        {/* Nav */}
                        <nav className="hidden md:flex items-center gap-8" aria-label="Navegação principal">
                            {[
                                ['#problema', 'A Solução'],
                                ['#funcionalidades', 'Recursos'],
                                ['#depoimentos', 'Depoimentos'],
                                ['#precos', 'Planos'],
                            ].map(([href, label]) => (
                                <a
                                    key={href}
                                    href={href}
                                    className="text-sm font-semibold text-gray-600 hover:text-[#FA2C63] transition-colors"
                                >
                                    {label}
                                </a>
                            ))}
                        </nav>

                        <div className="flex items-center gap-4 sm:gap-6">
                            <Link to="/login" className="text-sm font-bold text-gray-600 hover:text-[#FA2C63] transition-colors">
                                Entrar
                            </Link>
                            <Link
                                to="/register"
                                className="bg-[#FF70A0] hover:bg-[#FA2C63] text-white px-5 sm:px-6 py-2.5 rounded-full text-xs sm:text-sm font-extrabold transition-all shadow-md shadow-pink-200/50 hover:-translate-y-0.5 active:scale-95 flex items-center gap-1.5"
                            >
                                Garantir meu acesso
                                <ArrowRight size={14} />
                            </Link>
                        </div>
                    </div>
                </div>
            </header>

            <main>
                {/* ══════════════════════════════════════════════════════════
                    HERO – Estilo Dora (Confeitaria Doce, Limpo & Vibrante)
                    ══════════════════════════════════════════════════════════ */}
                <section
                    aria-labelledby="hero-heading"
                    className="relative pt-36 pb-20 lg:pt-44 lg:pb-24 px-4 overflow-hidden"
                >
                    {/* Fundo decorativo com ambient glows suaves de confeitaria */}
                    <div className="absolute inset-0 -z-10 overflow-hidden">
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[120%] h-[750px] bg-[radial-gradient(ellipse_at_top,_rgba(255,227,238,0.5)_0%,_#F7F9FA_65%,_transparent_100%)]" />
                        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#FF70A0]/15 blur-3xl" />
                        <div className="absolute top-32 -left-20 w-80 h-80 rounded-full bg-[#FFE3EE]/60 blur-3xl" />
                    </div>

                    <div className="max-w-7xl mx-auto text-center relative z-10">
                        {/* Social proof badge */}
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.5 }}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#FFE3EE] text-[#FA2C63] text-sm font-bold mb-8 shadow-sm"
                        >
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pink-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF70A0]" />
                            </span>
                            +500 confeiteiras já lucrando mais com o AppDella
                        </motion.div>

                        {/* H1 – No estilo Dora */}
                        <h1
                            id="hero-heading"
                            className="text-5xl lg:text-[4.5rem] font-black text-gray-900 tracking-tight leading-[1.08] mb-6 max-w-4xl mx-auto"
                        >
                            O sistema completo que sua{' '}
                            <span className="text-[#FF70A0]">confeitaria</span> precisa.
                        </h1>

                        {/* Subtítulo */}
                        <motion.p
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.5, delay: 0.15 }}
                            className="text-lg lg:text-xl text-gray-600 max-w-2xl mx-auto mb-10 leading-relaxed font-normal"
                        >
                            Fichas técnicas automáticas, precificação exata, cardápio digital com Pix integrado e controle total de encomendas — tudo no celular, sem planilha e sem complicação.
                        </motion.p>

                        {/* CTAs */}
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.5, delay: 0.25 }}
                            className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-4"
                        >
                            <PrimaryBtn to="/register" className="text-base w-full sm:w-auto">
                                <Sparkles size={18} className="text-pink-100" />
                                Garantir meu acesso
                            </PrimaryBtn>
                            <a
                                href="#problema"
                                className="w-full sm:w-auto bg-white border border-gray-200 hover:border-[#FF70A0] text-gray-800 hover:text-[#FA2C63] px-8 py-4 rounded-full font-bold transition-all text-base flex items-center justify-center gap-2 shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-95"
                            >
                                <span className="w-6 h-6 rounded-full bg-pink-50 text-[#FF70A0] flex items-center justify-center text-xs font-bold">▶</span>
                                Ver como funciona
                            </a>
                        </motion.div>

                        {/* Micro-copy de confiança */}
                        <motion.p
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 0.4 }}
                            className="text-xs text-gray-400 font-medium"
                        >
                            🔒 Gratuito para começar · Cancele quando quiser · 7 dias de garantia incondicional
                        </motion.p>

                        {/* Hero image */}
                        <motion.div
                            initial={{ opacity: 0, y: 60, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.9, delay: 0.4, ease: 'easeOut' }}
                            className="mt-14 relative max-w-5xl mx-auto"
                        >
                            <div className="rounded-3xl overflow-hidden shadow-[0_25px_70px_-15px_rgba(255,112,160,0.22)] border border-[#F0E6EA] group bg-white">
                                <img
                                    src="/background01.webp"
                                    alt="Dashboard do AppDella — sistema de precificação e gestão para confeitarias"
                                    fetchPriority="high"
                                    width={1200}
                                    height={675}
                                    className="w-full h-auto object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/8 to-transparent pointer-events-none" />
                            </div>
                        </motion.div>

                        {/* Barra de Funcionalidades em Pills (Inspirado no AppDora) */}
                        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 mt-10 px-2 max-w-4xl mx-auto">
                            {[
                                { label: 'Ficha técnica' },
                                { label: 'Custo e precificação' },
                                { label: 'Insumos' },
                                { label: 'Insumos processados' },
                                { label: 'Estoque' },
                                { label: 'Conferência de estoque' },
                                { label: 'Agenda completa' },
                                { label: 'Cardápio Digital com Pix' },
                                { label: 'Chef IA Confeiteira' }
                            ].map((pill, i) => (
                                <span
                                    key={i}
                                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#F0E6EA] hover:border-[#FF70A0] text-gray-700 hover:text-[#FA2C63] text-xs sm:text-sm font-semibold shadow-sm transition-all hover:-translate-y-0.5 cursor-default"
                                >
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF70A0]" />
                                    {pill.label}
                                </span>
                            ))}
                        </div>
                    </div>
                </section>

                {/* ── BARRA DE NÚMEROS (PROVA SOCIAL QUANTITATIVA) ─────── */}
                <section
                    aria-label="Resultados em números"
                    className="py-14 bg-white border-y border-gray-100"
                >
                    <div className="max-w-5xl mx-auto px-4">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 text-center">
                            {[
                                { value: 500, suffix: '+', label: 'Confeiteiras ativas' },
                                { value: 98, suffix: '%', label: 'de satisfação' },
                                { value: 7, suffix: ' dias', label: 'de garantia total' },
                                { value: 2, suffix: 'x', label: 'de lucro médio após uso' },
                            ].map((s, i) => (
                                <FadeIn key={i} delay={i * 0.1}>
                                    <p className="text-4xl font-extrabold text-rose-600">
                                        <CountUp end={s.value} suffix={s.suffix} />
                                    </p>
                                    <p className="text-sm text-gray-500 font-medium mt-1">{s.label}</p>
                                </FadeIn>
                            ))}
                        </div>
                    </div>
                </section>

                {/* ══════════════════════════════════════════════════════════
                    COMPARAÇÃO – FEITA PRA CONFEITARIA (Estilo AppDora)
                    ══════════════════════════════════════════════════════════ */}
                <section className="py-20 px-4 bg-white relative overflow-hidden">
                    <div className="max-w-4xl mx-auto text-center">
                        <span className="text-[11px] font-black uppercase tracking-widest text-[#756C70] bg-[#FFF1F6] px-4 py-1.5 rounded-full border border-[#FFE3EE]">
                            Feita pra Confeitaria · Encomenda não é delivery
                        </span>
                        
                        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-gray-900 tracking-tight mt-6 mb-4">
                            Encomendas e <span className="text-[#FF70A0]">pronta-entrega</span>
                        </h2>
                        
                        <p className="text-base sm:text-lg text-[#756C70] max-w-2xl mx-auto leading-relaxed mb-10">
                            Sua confeitaria vende por encomenda, pronta entrega, ou os dois ao mesmo tempo? Sistemas genéricos foram feitos pra pizzaria e hamburgueria. Eles não entendem sinal, saldo, nem produção por data de entrega.
                        </p>
                        
                        <p className="text-sm font-bold text-gray-900 mb-8">
                            O AppDella separa os dois mundos, sem misturar:
                        </p>

                        {/* Tabela de Comparação */}
                        <div className="bg-white rounded-3xl border border-[#F0E6EA] shadow-xl overflow-hidden text-left mb-8">
                            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#F0E6EA]">
                                {/* Coluna Genérica */}
                                <div className="p-6 sm:p-8 bg-gray-50/50">
                                    <h4 className="text-xs font-black tracking-wider uppercase text-gray-400 mb-6">
                                        Sistema para Hamburgueria / Genérico
                                    </h4>
                                    <div className="space-y-5">
                                        {[
                                            'Um cardápio genérico pra tudo',
                                            'Pedido é sempre imediato',
                                            'Não entende sinal, calote em pagamento parcelado',
                                            'Trata insumo só em unidade inteira',
                                            'Trava ou vira caos quando o volume de Páscoa/Natal chega'
                                        ].map((item, i) => (
                                            <div key={i} className="flex items-start gap-3 text-sm text-gray-600 font-medium">
                                                <span className="w-5 h-5 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center text-xs shrink-0 mt-0.5 font-bold">
                                                    ✕
                                                </span>
                                                <span>{item}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Coluna AppDella */}
                                <div className="p-6 sm:p-8 bg-[#FFF1F6]/30">
                                    <h4 className="text-xs font-black tracking-wider uppercase text-[#FA2C63] mb-6 flex items-center gap-1.5">
                                        <Sparkles size={14} className="text-[#FF70A0]" /> Com o AppDella
                                    </h4>
                                    <div className="space-y-5">
                                        {[
                                            'Cardápios digitais para separar canais e datas comemorativas',
                                            'Encomenda com sinal e saldo garantidos, entrega na data certa',
                                            'Saldo em aberto sempre visível, cobrança Pix automática',
                                            'Ficha técnica que entende gramas: uma lata de leite condensado vira X gramas de brigadeiro',
                                            'Trava de capacidade diária evita aceitar mais do que dá pra produzir'
                                        ].map((item, i) => (
                                            <div key={i} className="flex items-start gap-3 text-sm text-gray-900 font-semibold">
                                                <span className="w-5 h-5 rounded-full bg-[#FFE3EE] text-[#FA2C63] flex items-center justify-center text-xs shrink-0 mt-0.5 font-bold">
                                                    ✓
                                                </span>
                                                <span>{item}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <p className="text-sm text-[#756C70] max-w-2xl mx-auto leading-relaxed mb-6">
                            Você não precisa escolher entre delivery e encomenda. No AppDella, o cliente pode pagar online direto (PIX) ou receber um link de pagamento avulso quando o pedido for fechado manualmente pelo WhatsApp.
                        </p>

                        <div className="inline-flex items-center gap-2 bg-gray-900 text-white px-6 py-3 rounded-full text-xs sm:text-sm font-semibold shadow-lg">
                            <span className="text-[#FF70A0]">✨</span>
                            Visão separada de cada canal, com análise unificada de tudo no financeiro e nos relatórios
                        </div>
                    </div>
                </section>

                {/* ══════════════════════════════════════════════════════════
                    PROBLEMA 1 – PAGAMENTOS / PIX
                    ══════════════════════════════════════════════════════════ */}
                <section
                    id="problema"
                    aria-labelledby="pag-heading"
                    className="py-24 relative overflow-hidden bg-gradient-to-b from-white to-blue-50/50"
                >
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex flex-col lg:flex-row items-center gap-16">
                            <div className="lg:w-1/2">
                                <FadeIn direction="right">
                                    <p className="flex items-center gap-2 text-blue-600 font-black tracking-wider uppercase text-xs mb-4">
                                        <ShieldCheck size={18} /> Vendas no Piloto Automático
                                    </p>
                                    <h2 id="pag-heading" className="text-3xl md:text-4xl lg:text-5xl font-extrabold text-gray-900 mb-6 leading-tight">
                                        Fim das dores de cabeça com comprovantes falsos.
                                    </h2>
                                    <p className="text-lg text-gray-600 mb-8 leading-relaxed">
                                        O AppDella é integrado oficialmente ao <strong>Mercado Pago</strong>. Seu cliente acessa o Cardápio Digital, faz o pedido e paga via Pix ou Cartão. A encomenda entra para produção <em>só depois</em> do dinheiro estar seguro na sua conta.
                                    </p>
                                    <ul className="space-y-4 mb-10" role="list">
                                        {[
                                            'Pix Copia e Cola / QR Code gerados instantaneamente.',
                                            'Dinheiro disponível direto no Mercado Pago.',
                                            'Baixa automática de pedidos, sem checar WhatsApp.',
                                            'Venda mais parcelando encomendas no Cartão de Crédito.',
                                        ].map((item, i) => (
                                            <li key={i} className="flex items-start gap-3 text-gray-700 font-medium">
                                                <CheckCircle2 size={20} className="text-blue-500 shrink-0 mt-0.5" />
                                                {item}
                                            </li>
                                        ))}
                                    </ul>
                                    <PrimaryBtn to="/register">Quero receber por Pix agora</PrimaryBtn>
                                </FadeIn>
                            </div>
                            <div className="lg:w-1/2 w-full">
                                <FadeIn direction="left" delay={0.2}>
                                    <img
                                        src="/pix-mercadopago.png"
                                        alt="Tela do sistema AppDella com Pix e Mercado Pago integrados"
                                        loading="lazy"
                                        width={600}
                                        height={500}
                                        className="w-full h-auto rounded-[2rem] shadow-2xl transition-transform duration-700 hover:scale-105"
                                    />
                                </FadeIn>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ── PROBLEMA 2 – ESTOQUE E VALIDADE ──────────────────── */}
                <section
                    aria-labelledby="estoque-heading"
                    className="py-24 bg-rose-50 overflow-hidden border-y border-rose-100"
                >
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex flex-col lg:flex-row-reverse items-center gap-16">
                            <div className="lg:w-1/2">
                                <FadeIn direction="left">
                                    <p className="flex items-center gap-2 text-rose-600 font-black tracking-wider uppercase text-xs mb-4">
                                        <AlertTriangle size={18} /> Controle de Validade e Estoque
                                    </p>
                                    <h2 id="estoque-heading" className="text-3xl md:text-4xl lg:text-5xl font-extrabold text-gray-900 mb-6 leading-tight">
                                        Ingrediente vencido é dinheiro jogado no lixo.
                                    </h2>
                                    <p className="text-lg text-gray-600 mb-8 leading-relaxed">
                                        O sistema rastreia seus lotes e envia alertas automáticos quando um insumo está próximo do vencimento — permitindo criar promoções rápidas antes de ter prejuízo.
                                    </p>
                                    {/* Mockup de alerta – concretiza o benefício */}
                                    <div className="bg-white p-6 rounded-2xl border border-rose-100 shadow-md flex gap-4 items-start mb-8">
                                        <div className="w-11 h-11 bg-red-100 rounded-full flex items-center justify-center text-red-500 shrink-0">
                                            <AlertTriangle size={22} />
                                        </div>
                                        <div>
                                            <p className="font-bold text-gray-900 text-sm">Alerta Inteligente de Estoque</p>
                                            <p className="text-sm text-gray-600 mt-1 italic">"3 latas de leite condensado da marca x lote y vencem em 5 dias. Sugestão: venda flash de caixinhas de brigadeiros."</p>
                                        </div>
                                    </div>
                                    <PrimaryBtn to="/register">Quero controlar meu estoque</PrimaryBtn>
                                </FadeIn>
                            </div>
                            <div className="lg:w-1/2 w-full">
                                <FadeIn direction="right" delay={0.2}>
                                    <img
                                        src="/estoque.png"
                                        alt="Controle de estoque e validade para confeitarias no AppDella"
                                        loading="lazy"
                                        width={600}
                                        height={500}
                                        className="w-full h-auto rounded-[2rem] shadow-2xl border-4 border-white transition-transform duration-700 hover:scale-105"
                                    />
                                </FadeIn>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ══════════════════════════════════════════════════════════
                    FUNCIONALIDADES – GRID DE FEATURES
                    ══════════════════════════════════════════════════════════ */}
                <section
                    id="funcionalidades"
                    aria-labelledby="features-heading"
                    className="py-24 px-4 bg-white overflow-hidden"
                >
                    <div className="max-w-7xl mx-auto">
                        <FadeIn>
                            <div className="text-center mb-16 max-w-3xl mx-auto">
                                <p className="text-rose-600 font-bold tracking-wider uppercase text-xs mb-3">Tudo em um só lugar</p>
                                <h2 id="features-heading" className="text-3xl md:text-5xl font-extrabold text-gray-900 mb-4">
                                    Sua confeitaria 100% profissional
                                </h2>
                                <p className="text-gray-500 text-lg">Cada recurso foi criado para resolver um problema real no dia a dia da cozinha.</p>
                            </div>
                        </FadeIn>

                        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {[
                                { icon: CupcakeIcon, title: 'Ficha Técnica Automática', desc: 'Cadastre ingredientes uma vez e o sistema calcula instantaneamente o custo exato e a margem de lucro de cada receita.' },
                                { icon: Store, title: 'Cardápio Digital Pessoal', desc: 'Seu próprio site de vendas. O cliente escolhe os doces, calcula o frete e realiza o pedido diretamente com você.' },
                                { icon: TicketPercent, title: 'Cupons de Desconto', desc: 'Crie cupons como PRIMEIRACOMPRA10 e retenha clientes com um histórico completo de promoções.' },
                                { icon: ShoppingBag, title: 'Gestão de Produção', desc: 'Calendário visual de encomendas. Saiba exatamente o que produzir hoje e não atrase mais nenhuma entrega.' },
                                { icon: MessageCircle, title: 'Chef IA', desc: 'Assistente virtual exclusivo para sugerir novas receitas e calcular proporções via chat inteligente.' },
                                { icon: LineChart, title: 'Financeiro Transparente', desc: 'Faturamento, custos fixos e lucro líquido real — visualize tudo de forma clara no fim do mês.' },
                            ].map((f, i) => (
                                <FadeIn key={i} delay={i * 0.08}>
                                    <article className="bg-gray-50 p-8 rounded-3xl border border-gray-100 hover:border-rose-200 hover:bg-white hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group h-full">
                                        <div className="w-13 h-13 w-[52px] h-[52px] rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mb-5 group-hover:bg-rose-600 group-hover:text-white transition-colors shadow-sm">
                                            <f.icon size={26} />
                                        </div>
                                        <h3 className="text-lg font-bold text-gray-900 mb-2">{f.title}</h3>
                                        <p className="text-gray-600 leading-relaxed text-sm">{f.desc}</p>
                                    </article>
                                </FadeIn>
                            ))}
                        </div>
                    </div>
                </section>

                {/* ── MOBILE FIRST ──────────────────────────────────────── */}
                <section
                    aria-labelledby="mobile-heading"
                    className="py-24 bg-gray-900 overflow-hidden relative"
                >
                    {/* Orbes decorativos */}
                    <div className="absolute -top-20 -left-20 w-80 h-80 bg-rose-800/20 rounded-full blur-3xl pointer-events-none" />
                    <div className="absolute -bottom-20 -right-20 w-80 h-80 bg-rose-900/20 rounded-full blur-3xl pointer-events-none" />

                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                        <div className="flex flex-col lg:flex-row items-center gap-10 lg:gap-16">
                            <div className="lg:w-[45%] text-white">
                                <FadeIn direction="right">
                                    <p className="flex items-center gap-2 text-rose-400 font-black tracking-wider uppercase text-xs mb-4">
                                        <Smartphone size={18} /> Feito para Celular
                                    </p>
                                    <h2 id="mobile-heading" className="text-3xl md:text-4xl lg:text-5xl font-black mb-6 leading-tight text-white">
                                        A gestão do seu negócio{' '}
                                        <span className="text-rose-400">na palma da mão.</span>
                                    </h2>
                                    <p className="text-lg text-gray-300 mb-8 leading-relaxed">
                                        Sabemos que a rotina na cozinha é corrida. O AppDella funciona perfeitamente no celular — sem computador, sem planilha, sem enrolação.
                                    </p>
                                    <PrimaryBtn to="/register" className="bg-white text-rose-700 hover:bg-gray-100 shadow-white/20">
                                        Testar agora no meu celular
                                    </PrimaryBtn>
                                </FadeIn>
                            </div>
                            <div className="lg:w-[55%] w-full">
                                <FadeIn direction="left" delay={0.2}>
                                    <img
                                        src="/mockup-3-iphone.png"
                                        alt="AppDella rodando no celular — aplicativo de gestão para confeitaria"
                                        loading="lazy"
                                        width={800}
                                        height={667}
                                        className="w-full h-auto max-w-2xl lg:max-w-none ml-auto rounded-[2rem] shadow-2xl hover:scale-105 transition-transform duration-700"
                                    />
                                </FadeIn>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ── COMUNIDADE ────────────────────────────────────────── */}
                <section
                    aria-labelledby="community-heading"
                    className="py-24 relative overflow-hidden bg-white"
                >
                    <div className="absolute inset-0 bg-violet-50/50 -skew-y-3 origin-center -z-10" />
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                        <div className="flex flex-col lg:flex-row items-center gap-16">
                            <div className="lg:w-1/2">
                                <FadeIn direction="right">
                                    <div className="bg-white/80 backdrop-blur-md rounded-[3rem] p-8 md:p-12 border border-violet-100 shadow-xl text-left">
                                        <p className="flex items-center gap-2 text-violet-500 font-black tracking-wider uppercase text-xs mb-6">
                                            <Users size={20} /> Comunidade Exclusiva
                                        </p>
                                        <h2 id="community-heading" className="text-3xl md:text-4xl lg:text-5xl font-black text-gray-900 mb-6 leading-tight">
                                            Você nunca mais{' '}
                                            <span className="text-violet-600 underline decoration-violet-200 underline-offset-8">estará sozinha.</span>
                                        </h2>
                                        <p className="text-lg text-gray-600 mb-8 leading-relaxed">
                                            Muito mais que um sistema: uma rede de apoio. Troque experiências, receitas e estratégias de negócio com centenas de confeiteiras.
                                        </p>
                                        <div className="inline-flex items-center gap-3 bg-violet-50 px-6 py-3 rounded-full text-violet-700 font-bold border border-violet-100">
                                            <Lightbulb size={18} className="text-yellow-500" />
                                            A evolução é mais rápida quando caminhamos juntas.
                                        </div>
                                    </div>
                                </FadeIn>
                            </div>
                            <div className="lg:w-1/2 w-full">
                                <FadeIn direction="left" delay={0.2}>
                                    <div className="relative group">
                                        <div className="absolute -inset-4 bg-violet-200/50 rounded-[3rem] blur-2xl group-hover:bg-violet-300/50 transition-colors duration-500" />
                                        <img
                                            src="/comunidade_post.png"
                                            alt="Comunidade AppDella — confeiteiras se conectando"
                                            loading="lazy"
                                            width={600}
                                            height={500}
                                            className="relative w-full h-auto rounded-[2.5rem] shadow-2xl border-4 border-white group-hover:scale-[1.02] transition-transform duration-700"
                                        />
                                    </div>
                                </FadeIn>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ══════════════════════════════════════════════════════════
                    DEPOIMENTOS – prova social detalhada
                    ══════════════════════════════════════════════════════════ */}
                <section
                    id="depoimentos"
                    aria-labelledby="testimonials-heading"
                    className="py-24 px-4 bg-white"
                >
                    <div className="max-w-7xl mx-auto">
                        <FadeIn>
                            <div className="text-center mb-16">
                                <p className="text-rose-600 font-bold tracking-wider uppercase text-xs mb-3">Histórias de Sucesso</p>
                                <h2 id="testimonials-heading" className="text-3xl md:text-5xl font-extrabold text-gray-900">
                                    Quem usa, não vive mais sem.
                                </h2>
                            </div>
                        </FadeIn>

                        <div className="grid md:grid-cols-3 gap-8">
                            {[
                                { name: 'Mariana S.', role: 'Confeiteira Artesanal, SP', text: 'Eu achava que tinha lucro até usar o AppDella e ver que estava pagando para trabalhar. Ajustei meus preços e hoje meu lucro dobrou!' },
                                { name: 'Carla T.', role: 'Dona de Doceria, MG', text: 'A integração com o Mercado Pago salvou minha rotina. Nunca mais tomei golpe de comprovante falso e não perco horas olhando extrato de banco.' },
                                { name: 'Fernanda R.', role: 'Especialista em Casamentos, RJ', text: 'As fichas técnicas são incrivelmente fáceis de montar. E ser avisada sobre a validade dos ingredientes me fez parar de jogar dinheiro no lixo.' },
                            ].map((t, i) => (
                                <FadeIn key={i} delay={i * 0.15}>
                                    <article
                                        itemScope
                                        itemType="https://schema.org/Review"
                                        className="bg-gray-50 p-8 rounded-3xl relative border border-gray-100 h-full hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
                                    >
                                        {/* Marcação obrigatória do item avaliado */}
                                        <div itemProp="itemReviewed" itemScope itemType="https://schema.org/SoftwareApplication">
                                            <meta itemProp="name" content="AppDella" />
                                            <meta itemProp="applicationCategory" content="BusinessApplication" />
                                            <meta itemProp="operatingSystem" content="Web, Android, iOS" />
                                        </div>

                                        <Quote size={36} className="text-gray-200 absolute top-6 right-6" aria-hidden="true" />
                                        <div className="flex text-yellow-400 mb-4" aria-label="Avaliação de 5 estrelas" itemProp="reviewRating" itemScope itemType="https://schema.org/Rating">
                                            <meta itemProp="ratingValue" content="5" />
                                            {Array(5).fill(0).map((_, j) => <Star key={j} fill="currentColor" size={18} />)}
                                        </div>
                                        <p className="text-gray-700 leading-relaxed mb-6 italic" itemProp="reviewBody">"{t.text}"</p>
                                        <div className="flex items-center gap-3">
                                            <div className="w-11 h-11 bg-rose-100 rounded-full flex items-center justify-center text-rose-600 font-bold border border-rose-200 shrink-0">
                                                {t.name.charAt(0)}
                                            </div>
                                            <div itemProp="author" itemScope itemType="https://schema.org/Person">
                                                <meta itemProp="name" content={t.name} />
                                                <p className="font-bold text-gray-900 text-sm">{t.name}</p>
                                                <p className="text-xs text-gray-500">{t.role}</p>
                                            </div>
                                        </div>
                                    </article>
                                </FadeIn>
                            ))}
                        </div>
                    </div>
                </section>

                {/* ── RESULTADOS / POR QUE ESCOLHER ────────────────────── */}
                <section
                    aria-labelledby="results-heading"
                    className="py-24 relative overflow-hidden bg-white"
                >
                    <div className="absolute inset-0 bg-emerald-50/30 skew-y-3 origin-bottom-right -z-10" />
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <FadeIn>
                            <div className="text-center mb-16 max-w-3xl mx-auto">
                                <p className="text-rose-600 font-bold tracking-wider uppercase text-xs mb-3">Resultados Reais</p>
                                <h2 id="results-heading" className="text-3xl md:text-5xl font-extrabold text-gray-900 mb-4">
                                    Por que escolher o AppDella?
                                </h2>
                                <p className="text-gray-600 text-lg">Mais do que um sistema — um parceiro para o crescimento sustentável da sua confeitaria.</p>
                            </div>
                        </FadeIn>

                        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
                            {[
                                { icon: TrendingUp, title: 'Maior Lucratividade', desc: 'Precificação inteligente que garante o lucro certo em cada produto vendido.', color: 'text-emerald-600', bg: 'bg-emerald-100' },
                                { icon: Clock, title: 'Tempo Liberado', desc: 'Menos tempo em tarefas administrativas e mais tempo para o que realmente importa.', color: 'text-blue-600', bg: 'bg-blue-100' },
                                { icon: Zap, title: 'Zero Desperdício', desc: 'Controle preciso de estoque que elimina perdas e otimiza suas compras.', color: 'text-amber-600', bg: 'bg-amber-100' },
                                { icon: ShieldCheck, title: 'Crescimento Seguro', desc: 'Organização profissional que permite expandir com confiança.', color: 'text-rose-600', bg: 'bg-rose-100' },
                            ].map((item, i) => (
                                <FadeIn key={i} delay={i * 0.1}>
                                    <div className="p-8 rounded-3xl bg-white border border-gray-100 text-center hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 group">
                                        <div className={`w-16 h-16 ${item.bg} ${item.color} rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-sm group-hover:scale-110 transition-transform`}>
                                            <item.icon size={30} />
                                        </div>
                                        <h3 className="text-lg font-bold text-gray-900 mb-3">{item.title}</h3>
                                        <p className="text-gray-600 text-sm leading-relaxed">{item.desc}</p>
                                    </div>
                                </FadeIn>
                            ))}
                        </div>
                    </div>
                </section>

                {/* ══════════════════════════════════════════════════════════
                    PRICING – ancoragem, destaque no plano mais lucrativo
                    ══════════════════════════════════════════════════════════ */}
                <section
                    id="precos"
                    aria-labelledby="pricing-heading"
                    className="py-24 px-4 bg-gray-50 border-t border-gray-200 relative overflow-hidden"
                >
                    <div className="max-w-7xl mx-auto text-center relative z-10">
                        <FadeIn>
                            <p className="text-rose-600 font-bold tracking-wider uppercase text-xs mb-3">Investimento no Seu Negócio</p>
                            <h2 id="pricing-heading" className="text-3xl md:text-5xl font-extrabold text-gray-900 mb-4">
                                Escolha o plano ideal para você
                            </h2>
                            <p className="text-gray-600 mb-12 text-lg max-w-2xl mx-auto">
                                Comece grátis para sempre — ou desbloqueie vendas e Cardápio Digital com um plano PRO.
                            </p>
                        </FadeIn>

                        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8 text-left items-stretch">
                            {/* GRATUITO */}
                            <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-200 flex flex-col h-full hover:shadow-lg transition-shadow">
                                <h3 className="text-xl font-bold text-gray-900 mb-1">Iniciante</h3>
                                <p className="text-gray-400 text-sm mb-6">Para conhecer o sistema.</p>
                                <div className="mb-8">
                                    <div className="flex items-end gap-1 text-gray-900">
                                        <span className="text-lg font-bold">R$</span>
                                        <span className="text-5xl font-extrabold tracking-tighter">0</span>
                                    </div>
                                    <p className="text-xs text-gray-400 mt-1">Grátis para sempre</p>
                                </div>
                                <ul className="space-y-3 mb-8 flex-1">
                                    {['Até 5 Ingredientes', 'Até 2 Receitas', 'Controle Básico de Custos', 'Sem Cardápio Digital'].map((f, i) => (
                                        <li key={i} className="flex items-start gap-3">
                                            <CheckCircle2 size={16} className="text-gray-300 shrink-0 mt-0.5" />
                                            <span className="text-gray-600 text-sm">{f}</span>
                                        </li>
                                    ))}
                                </ul>
                                <Link to="/register" className="flex items-center justify-center w-full bg-gray-100 hover:bg-gray-200 text-gray-800 py-3 rounded-xl font-bold transition-colors mt-auto text-sm">
                                    Criar Conta Grátis
                                </Link>
                            </div>

                            {/* TRIMESTRAL */}
                            <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-200 flex flex-col h-full hover:shadow-lg transition-shadow">
                                <h3 className="text-xl font-bold text-gray-900 mb-1">{PRO_PLANS.quarterly.label}</h3>
                                <p className="text-gray-400 text-sm mb-6">Acesso total para escalar.</p>
                                <div className="mb-8">
                                    <div className="flex items-end gap-1 text-gray-900">
                                        <span className="text-lg font-bold">R$</span>
                                        <span className="text-5xl font-extrabold tracking-tighter">{Math.floor(PRO_PLANS.quarterly.monthlyPrice)}</span>
                                        <span className="text-lg font-bold mb-1">,{formatPlanBRL(PRO_PLANS.quarterly.monthlyPrice).split(',')[1]}/mês</span>
                                    </div>
                                    <span className="inline-block bg-gray-100 text-gray-700 font-bold px-3 py-1 rounded-md text-xs mt-2">R$ {formatPlanBRL(PRO_PLANS.quarterly.totalPrice)} / trimestre</span>
                                </div>
                                <ul className="space-y-3 mb-8 flex-1 border-t border-gray-100 pt-6">
                                    {['Fichas Técnicas Ilimitadas', 'Cardápio Digital Pessoal', 'Receba via Pix / Cartão', 'Gestão de Pedidos'].map((f, i) => (
                                        <li key={i} className="flex items-start gap-3">
                                            <CheckCircle2 size={16} className="text-rose-600 shrink-0 mt-0.5" />
                                            <span className="text-gray-700 text-sm font-medium">{f}</span>
                                        </li>
                                    ))}
                                </ul>
                                <Link to="/register" className="flex items-center justify-center w-full bg-gray-900 hover:bg-black text-white py-3 rounded-xl font-bold transition-colors mt-auto text-sm">
                                    Assinar Trimestral
                                </Link>
                            </div>

                            {/* SEMESTRAL – DESTAQUE */}
                            <div className="bg-gradient-to-b from-rose-600 to-rose-700 rounded-3xl p-6 md:p-8 shadow-2xl flex flex-col h-full lg:scale-105 z-10 text-white border-2 border-rose-400 relative">
                                <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-yellow-400 text-yellow-900 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider shadow-lg whitespace-nowrap flex items-center gap-1">
                                    <Star size={12} fill="currentColor" /> Mais Popular
                                </div>
                                <h3 className="text-xl font-black text-white mb-1">{PRO_PLANS.semiannual.label}</h3>
                                <p className="text-rose-100 text-sm mb-6">Equilíbrio perfeito de valor e tempo.</p>
                                <div className="mb-8">
                                    <div className="flex items-end gap-1 text-white">
                                        <span className="text-lg font-bold">R$</span>
                                        <span className="text-5xl font-extrabold tracking-tighter">{Math.floor(PRO_PLANS.semiannual.monthlyPrice)}</span>
                                        <span className="text-lg font-bold mb-1">,{formatPlanBRL(PRO_PLANS.semiannual.monthlyPrice).split(',')[1]}/mês</span>
                                    </div>
                                    <span className="inline-block bg-white/20 text-white font-bold px-3 py-1 rounded-md text-xs mt-2">R$ {formatPlanBRL(PRO_PLANS.semiannual.totalPrice)} / semestre — {PRO_PLANS.semiannual.savingsPercent}% OFF</span>
                                </div>
                                <ul className="space-y-3 mb-8 flex-1 border-t border-rose-400/50 pt-6">
                                    {['Tudo do plano Trimestral', 'Assistente IA Chef', 'Notificações de Validade', 'Suporte Prioritário VIP'].map((f, i) => (
                                        <li key={i} className="flex items-start gap-3">
                                            <CheckCircle2 size={16} className="text-yellow-400 shrink-0 mt-0.5" />
                                            <span className="text-white text-sm font-bold">{f}</span>
                                        </li>
                                    ))}
                                </ul>
                                <Link to="/register" className="flex items-center justify-center gap-2 w-full bg-white text-rose-700 py-4 rounded-xl font-extrabold transition-all shadow-lg hover:bg-gray-50 hover:scale-105 active:scale-95 group mt-auto text-sm">
                                    Assinar Semestral <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" />
                                </Link>
                            </div>

                            {/* ANUAL */}
                            <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-200 flex flex-col h-full hover:shadow-lg transition-shadow">
                                <h3 className="text-xl font-bold text-gray-900 mb-1">{PRO_PLANS.yearly.label}</h3>
                                <p className="text-gray-400 text-sm mb-6">Para profissionais estabelecidas.</p>
                                <div className="mb-8">
                                    <div className="flex items-end gap-1 text-gray-900">
                                        <span className="text-lg font-bold">R$</span>
                                        <span className="text-5xl font-extrabold tracking-tighter">{Math.floor(PRO_PLANS.yearly.monthlyPrice)}</span>
                                        <span className="text-lg font-bold mb-1">,{formatPlanBRL(PRO_PLANS.yearly.monthlyPrice).split(',')[1]}/mês</span>
                                    </div>
                                    <span className="inline-block bg-green-100 text-green-800 font-bold px-3 py-1 rounded-md text-xs mt-2">Máx. economia ({PRO_PLANS.yearly.savingsPercent}% OFF): R$ {formatPlanBRL(PRO_PLANS.yearly.totalPrice)} / ano</span>
                                </div>
                                <ul className="space-y-3 mb-8 flex-1 border-t border-gray-100 pt-6">
                                    {['Tudo do plano Semestral', 'Menor valor mensal', 'Tranquilidade por 1 ano', 'Proteção contra reajustes'].map((f, i) => (
                                        <li key={i} className="flex items-start gap-3">
                                            <CheckCircle2 size={16} className="text-rose-600 shrink-0 mt-0.5" />
                                            <span className="text-gray-700 text-sm font-bold">{f}</span>
                                        </li>
                                    ))}
                                </ul>
                                <Link to="/register" className="flex items-center justify-center w-full bg-gray-900 hover:bg-black text-white py-3 rounded-xl font-bold transition-colors mt-auto text-sm">
                                    Assinar Anual
                                </Link>
                            </div>
                        </div>

                        {/* SELOS DE SEGURANÇA */}
                        <FadeIn delay={0.3}>
                            <div className="mt-14 flex flex-col items-center border border-gray-200 bg-white max-w-2xl mx-auto rounded-2xl p-6 shadow-sm">
                                <p className="flex items-center gap-2 text-gray-800 font-bold text-sm mb-5">
                                    <Lock size={16} className="text-green-500" /> Compra 100% Segura e Transparente
                                </p>
                                <div className="flex flex-wrap justify-center items-center gap-8 text-gray-500">
                                    {[
                                        { icon: <QrCode size={22} className="text-teal-500" />, label: 'Pix' },
                                        { icon: <HeartHandshake size={22} className="text-blue-500" />, label: 'Mercado Pago' },
                                        { icon: <CreditCard size={22} className="text-orange-500" />, label: 'Cartões' },
                                    ].map((m, i) => (
                                        <div key={i} className="flex items-center gap-2">
                                            {m.icon}
                                            <span className="font-bold text-gray-600 text-sm">{m.label}</span>
                                        </div>
                                    ))}
                                </div>
                                <p className="text-xs text-gray-500 mt-5 font-medium text-center">
                                    🛡️ Garantia incondicional de <strong>7 dias</strong> — devolvemos 100% do valor sem burocracia.
                                </p>
                            </div>
                        </FadeIn>
                    </div>
                </section>

                {/* ══════════════════════════════════════════════════════════
                    CTA FINAL – urgência, benefício, micro-copy de objeção
                    ══════════════════════════════════════════════════════════ */}
                <section
                    aria-labelledby="cta-final-heading"
                    className="py-24 px-4 bg-gradient-to-br from-rose-600 to-rose-700 relative overflow-hidden"
                >
                    <div className="absolute inset-0 pointer-events-none overflow-hidden">
                        <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-white/5 blur-3xl" />
                        <div className="absolute -bottom-20 -left-20 w-72 h-72 rounded-full bg-white/5 blur-3xl" />
                    </div>
                    <div className="max-w-3xl mx-auto text-center relative z-10">
                        <FadeIn>
                            <p className="text-rose-200 font-bold tracking-wider uppercase text-xs mb-4 flex items-center justify-center gap-2">
                                <Flame size={16} /> Comece ainda hoje
                            </p>
                            <h2 id="cta-final-heading" className="text-3xl md:text-5xl font-extrabold text-white leading-tight mb-6">
                                Pare de vender doce sem saber se está lucrando.
                            </h2>
                            <p className="text-rose-100 text-lg mb-10 max-w-xl mx-auto">
                                Junte-se a mais de 500 confeiteiras que já profissionalizaram seus negócios e aumentaram o lucro com o AppDella.
                            </p>
                            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-6">
                                <Link
                                    to="/register"
                                    className="group inline-flex items-center gap-2 bg-white text-rose-700 font-extrabold px-10 py-4 rounded-2xl shadow-2xl hover:bg-gray-50 hover:scale-105 active:scale-95 transition-all duration-200 text-lg w-full sm:w-auto justify-center"
                                >
                                    Criar Minha Conta Grátis
                                    <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                                </Link>
                                <a
                                    href="https://wa.me/5511959619159"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 border-2 border-white/40 text-white font-bold px-8 py-4 rounded-2xl hover:bg-white/10 transition-all w-full sm:w-auto justify-center text-base"
                                >
                                    <WhatsAppIcon size={18} /> Tirar uma dúvida
                                </a>
                            </div>
                            <p className="text-rose-200 text-xs font-medium">
                                Sem cartão de crédito · Cancele quando quiser · Suporte em português
                            </p>
                        </FadeIn>
                    </div>
                </section>

                {/* ══════════════════════════════════════════════════════════
                    FAQ – Schema FAQ ajuda no SEO (rich snippets)
                    ══════════════════════════════════════════════════════════ */}
                <section
                    id="faq"
                    aria-labelledby="faq-heading"
                    className="py-24 px-4 bg-white border-t border-gray-100"
                    itemScope
                    itemType="https://schema.org/FAQPage"
                >
                    <div className="max-w-3xl mx-auto">
                        <FadeIn>
                            <div className="text-center mb-12">
                                <h2 id="faq-heading" className="text-3xl font-extrabold text-gray-900 mb-3">Perguntas Frequentes</h2>
                                <p className="text-gray-500">Tudo o que você precisa saber antes de assinar.</p>
                            </div>
                        </FadeIn>

                        <div className="space-y-4" role="list">
                            {[
                                { q: 'Como recebo o dinheiro das minhas vendas?', a: 'O AppDella é integrado nativamente ao Mercado Pago. Quando seu cliente paga, o dinheiro cai direta e automaticamente na sua conta do Mercado Pago, com total segurança.' },
                                { q: 'Preciso ter um computador para usar o sistema?', a: 'De forma alguma! O sistema funciona perfeitamente em qualquer modelo de celular Android ou iPhone, sem precisar instalar nada.' },
                                { q: 'É muito difícil cadastrar as receitas?', a: 'Você cadastra o preço do ingrediente (ex: 1 lata de leite condensado) uma única vez. Na hora de criar a receita, basta informar a quantidade usada — o sistema faz toda a matemática sozinho.' },
                                { q: 'Como funciona a garantia de 7 dias?', a: 'Você assina o plano e tem 7 dias corridos para testar tudo. Se achar que o sistema não te ajudou a organizar suas finanças, basta enviar uma mensagem e estornamos o valor total, sem burocracia.' },
                                { q: 'Posso cancelar quando quiser?', a: 'Sim. Não há fidelidade. Você pode cancelar a qualquer momento diretamente no painel, sem precisar entrar em contato com o suporte.' },
                            ].map((faq, i) => (
                                <div
                                    key={i}
                                    role="listitem"
                                    className="bg-gray-50 border border-gray-200 rounded-2xl overflow-hidden"
                                    itemScope
                                    itemProp="mainEntity"
                                    itemType="https://schema.org/Question"
                                >
                                    <button
                                        onClick={() => toggleFaq(i)}
                                        className="w-full px-6 py-5 text-left flex items-center justify-between font-bold text-gray-900 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 rounded-2xl"
                                        aria-expanded={faqOpen === i}
                                        aria-controls={`faq-answer-${i}`}
                                    >
                                        <span itemProp="name">{faq.q}</span>
                                        {faqOpen === i
                                            ? <ChevronUp size={18} className="text-rose-600 shrink-0" />
                                            : <ChevronDown size={18} className="text-gray-400 shrink-0" />}
                                    </button>
                                    <div
                                        id={`faq-answer-${i}`}
                                        className={`px-6 overflow-hidden transition-all duration-300 ease-in-out ${faqOpen === i ? 'max-h-48 pb-5 opacity-100' : 'max-h-0 opacity-0'}`}
                                        itemScope
                                        itemProp="acceptedAnswer"
                                        itemType="https://schema.org/Answer"
                                    >
                                        <p className="text-gray-600 text-sm leading-relaxed" itemProp="text">{faq.a}</p>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* CTA dentro do FAQ – captura quem ficou com dúvida */}
                        <FadeIn delay={0.2}>
                            <div className="mt-12 text-center p-8 bg-rose-50 rounded-3xl border border-rose-100">
                                <p className="text-gray-700 font-semibold mb-4">Ainda tem dúvidas? Fala com a gente no WhatsApp 👇</p>
                                <a
                                    href="https://wa.me/5511959619159"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 bg-[#25D366] text-white font-extrabold px-8 py-3 rounded-2xl hover:bg-green-600 transition-colors shadow-lg shadow-green-200"
                                >
                                    <WhatsAppIcon size={18} /> Falar no WhatsApp
                                </a>
                            </div>
                        </FadeIn>
                    </div>
                </section>
            </main>

            {/* ── FOOTER ───────────────────────────────────────────────── */}
            <footer className="bg-gray-900 text-gray-400 py-16 px-4">
                <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-12 border-b border-gray-800 pb-12 mb-8">
                    <div>
                        <a href="/" className="flex items-center gap-2 mb-4 text-white">
                            <CupcakeIcon size={22} className="text-rose-500" />
                            <span className="text-xl font-extrabold tracking-tight">
                                App<span className="text-rose-500">Della</span>
                            </span>
                        </a>
                        <p className="text-sm leading-relaxed text-gray-500">
                            O parceiro oficial do crescimento das confeiteiras brasileiras. Transforme amor em doce, e doce em lucro garantido.
                        </p>
                    </div>

                    <div>
                        <h4 className="text-white font-bold mb-4 text-sm uppercase tracking-wider">Navegação</h4>
                        <ul className="space-y-3 text-sm">
                            {[['#problema', 'A Solução'], ['#funcionalidades', 'Recursos'], ['#depoimentos', 'Depoimentos'], ['#precos', 'Planos'], ['#faq', 'FAQ']].map(([href, label]) => (
                                <li key={href}>
                                    <a href={href} className="hover:text-rose-400 transition-colors">{label}</a>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div>
                        <h4 className="text-white font-bold mb-4 text-sm uppercase tracking-wider">Atendimento</h4>
                        <ul className="space-y-3 text-sm">
                            <li>
                                <a href="mailto:israelsilvacontato@gmail.com" className="hover:text-rose-400 transition-colors break-all">
                                    israelsilvacontato@gmail.com
                                </a>
                            </li>
                            <li>
                                <a href="https://wa.me/5511959619159" target="_blank" rel="noopener noreferrer" className="hover:text-rose-400 transition-colors flex items-center gap-2">
                                    <WhatsAppIcon size={15} /> Falar no WhatsApp
                                </a>
                            </li>
                        </ul>
                    </div>
                </div>

                <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-gray-600">
                    <p>© {new Date().getFullYear()} AppDella. Todos os direitos reservados.</p>
                    <nav className="flex gap-6" aria-label="Links legais">
                        <Link to="/termos" className="hover:text-white transition-colors">Termos de Uso</Link>
                        <Link to="/privacidade" className="hover:text-white transition-colors">Política de Privacidade</Link>
                    </nav>
                </div>
            </footer>
        </div>
    );
}