import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, ChevronLeft, X, CheckCircle2, LayoutDashboard, Calendar, Package, Store, Settings, User, Sparkles } from 'lucide-react';
import { CupcakeIcon } from './CupcakeIcon';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { clsx } from 'clsx';

interface TourStep {
    target: string;
    title: string;
    content: string;
    icon: React.ElementType;
    position: 'bottom' | 'top' | 'left' | 'right' | 'center';
}

export default function SystemTour() {
    const { user, refreshUser } = useAuth();
    const [currentStep, setCurrentStep] = useState(0);
    const [isVisible, setIsVisible] = useState(false);
    const [coords, setCoords] = useState({ top: 0, left: 0, width: 0, height: 0 });
    const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);

    const steps: TourStep[] = [
        {
            target: 'center',
            title: `Olá, ${user?.name?.split(' ')[0] || 'Chef'}!`,
            content: `Estamos muito felizes em ter você aqui. Vamos fazer um tour rápido de 1 minuto para você dominar as principais ferramentas do sistema.`,
            icon: CupcakeIcon,
            position: 'center'
        },
        {
            target: '[data-tour="dashboard-stats"]',
            title: 'Painel de Controle',
            content: 'Aqui você tem uma visão geral da saúde do seu negócio. Acompanhe os números e os próximos passos do dia de forma simples.',
            icon: LayoutDashboard,
            position: 'bottom'
        },
        {
            target: '[data-tour="nav-precificacao"]',
            title: '1º Passo: Custos e Preços',
            content: 'Comece sempre por aqui! Cadastre seus Ingredientes, monte sua Receita e o AppDella calcula o custo e o preço ideal de venda na hora — para você nunca mais perder dinheiro.',
            icon: Sparkles,
            position: 'right'
        },
        {
            target: '[data-tour="nav-agenda"]',
            title: 'Agenda de Encomendas',
            content: 'Gerencie todas as suas entregas em um calendário simples. Combine o sinal (entrada) e nunca mais esqueça um pedido.',
            icon: Calendar,
            position: 'right'
        },
        {
            target: '[data-tour="nav-producao"]',
            title: 'Produção do Dia',
            content: 'Veja o que produzir hoje, controle seu estoque e gere sua lista de compras automaticamente.',
            icon: Package,
            position: 'right'
        },
        {
            target: '[data-tour="nav-loja"]',
            title: 'Sua Loja Online',
            content: 'Crie um cardápio digital profissional, gere links de pagamento e receba pedidos diretamente no sistema.',
            icon: Store,
            position: 'right'
        },
        {
            target: '[data-tour="nav-settings"]',
            title: 'Personalização',
            content: 'Ajuste os detalhes da sua conta, configure sua logo e defina as regras do seu negócio.',
            icon: Settings,
            position: 'right'
        }
    ];

    useEffect(() => {
        const handleUpdate = () => {
            setIsMobile(window.innerWidth < 1024);
            updateCoords();
        };
        window.addEventListener('resize', handleUpdate);
        window.addEventListener('scroll', handleUpdate, { passive: true });
        return () => {
            window.removeEventListener('resize', handleUpdate);
            window.removeEventListener('scroll', handleUpdate);
        };
    }, [currentStep, isVisible]);

    const updateCoords = () => {
        if (!isVisible || !steps[currentStep]) return;

        if (isMobile) {
            // No mobile o tour está desativado, então não fazemos nada
            setCoords({ top: 0, left: 0, width: 0, height: 0 });
            return;
        }

        const step = steps[currentStep];

        if (step.target === 'center') {
            setCoords({ top: window.innerHeight / 2, left: window.innerWidth / 2, width: 0, height: 0 });
            return;
        }

        // Função auxiliar para encontrar o elemento VISÍVEL
        const getVisibleElement = (selector: string) => {
            const elements = document.querySelectorAll(selector);
            return Array.from(elements).find(el => {
                const rect = el.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0 && window.getComputedStyle(el).display !== 'none';
            });
        };

        // --- Lógica Geral (Desktop) ---
        const element = getVisibleElement(step.target);
        if (element) {
            const rect = element.getBoundingClientRect();
            setCoords({
                top: rect.top - 10,
                left: rect.left - 10,
                width: rect.width + 20,
                height: rect.height + 20
            });

            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    };

    useEffect(() => {
        // Só mostra se o usuário não viu o tour ainda
        if (user && !user.has_seen_tour) {
            const timer = setTimeout(() => setIsVisible(true), 1500);
            return () => clearTimeout(timer);
        }
    }, [user]);

    useEffect(() => {
        updateCoords();
    }, [currentStep, isVisible]);

    const handleNext = () => {
        if (currentStep < steps.length - 1) {
            setCurrentStep(prev => prev + 1);
        } else {
            handleComplete();
        }
    };

    const handleBack = () => {
        if (currentStep > 0) {
            setCurrentStep(prev => prev - 1);
        }
    };

    const handleComplete = async () => {
        setIsVisible(false);
        // Garantir que o menu mobile feche ao terminar
        if (isMobile) {
            window.dispatchEvent(new CustomEvent('app-tour-mobile-menu', { detail: { open: false } }));
        }
        try {
            await axios.post('/api/users/complete-tour');
            await refreshUser();
        } catch (error) {
            console.error('Erro ao salvar status do tour:', error);
        }
    };

    if (!isVisible || isMobile) return null;

    const currentStepData = steps[currentStep];
    const Icon = currentStepData.icon;

    // Estilização dinâmica limpa e profissional
    const getCardStyle = (): React.CSSProperties => {
        const cardWidth = 400; // Reduzido para ser mais discreto

        if (currentStepData.position === 'center') {
            return {
                top: '50%',
                left: '50%',
                width: `${cardWidth}px`,
                position: 'fixed'
            };
        }

        // Posicionamento Desktop
        let top = coords.top + coords.height + 15;
        let left = coords.left + (coords.width / 2) - (cardWidth / 2);

        if (currentStepData.position === 'right') {
            top = coords.top + (coords.height / 2) - 100;
            left = coords.left + coords.width + 15;
        } else if (currentStepData.position === 'top') {
            top = coords.top - 240;
            left = coords.left + (coords.width / 2) - (cardWidth / 2);
        } else if (currentStepData.position === 'left') {
            top = coords.top + (coords.height / 2) - 100;
            left = coords.left - cardWidth - 15;
        }

        // Garante que o card não saia da tela
        top = Math.max(10, Math.min(window.innerHeight - 250, top));
        left = Math.max(10, Math.min(window.innerWidth - cardWidth - 10, left));

        return {
            position: 'fixed',
            top: `${top}px`,
            left: `${left}px`,
            width: `${cardWidth}px`
        };
    };

    const cardStyle = getCardStyle();

    return (
        <div className="fixed inset-0 z-[9998] pointer-events-none">
            {/* Overlay com Holofote (Spotlight) */}
            <div className="absolute inset-0 bg-gray-900/70 backdrop-blur-[2px] pointer-events-auto transition-all duration-500"
                style={{
                    clipPath: currentStepData.target === 'center'
                        ? 'none'
                        : `polygon(0% 0%, 0% 100%, ${coords.left}px 100%, ${coords.left}px ${coords.top}px, ${coords.left + coords.width}px ${coords.top}px, ${coords.left + coords.width}px ${coords.top + coords.height}px, ${coords.left}px ${coords.top + coords.height}px, ${coords.left}px 100%, 100% 100%, 100% 0%)`
                }}
            />

            {/* Tour Card */}
            <AnimatePresence mode='wait'>
                <motion.div
                    key={currentStep}
                    initial={{
                        opacity: 0,
                        x: currentStepData.position === 'center' ? '-50%' : 0,
                        y: currentStepData.position === 'center' ? '-40%' : 20,
                        scale: 0.95
                    }}
                    animate={{
                        opacity: 1,
                        x: currentStepData.position === 'center' ? '-50%' : 0,
                        y: currentStepData.position === 'center' ? '-50%' : 0,
                        scale: 1
                    }}
                    exit={{
                        opacity: 0,
                        x: currentStepData.position === 'center' ? '-50%' : 0,
                        y: isMobile ? 40 : -20,
                        scale: 0.95
                    }}
                    className="pointer-events-auto z-[9999]"
                    style={cardStyle}
                >
                    <div className="bg-white rounded-3xl shadow-2xl p-5 border border-white/20 relative overflow-hidden ring-1 ring-black/10 transition-all">
                        {/* Detalhe de gradiente suave no fundo */}
                        <div className="absolute top-0 right-0 w-32 h-32 bg-rose-50 rounded-full -mr-16 -mt-16 blur-3xl opacity-50" />

                        <button
                            onClick={handleComplete}
                            className="absolute top-3 right-3 p-1.5 rounded-full hover:bg-gray-100 text-gray-400 transition-colors"
                        >
                            <X size={16} />
                        </button>

                        <div className="flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 bg-gradient-to-br from-rose-500 to-rose-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-rose-200 transition-all">
                                <Icon size={20} />
                            </div>
                            <div className="flex-1">
                                <p className="text-[8px] font-bold text-rose-500 uppercase tracking-widest leading-none mb-1">Passo {currentStep + 1} de {steps.length}</p>
                                <h3 className="text-base font-bold text-gray-900 leading-tight flex items-center gap-1.5">
                                    {currentStepData.title}
                                    {currentStep === 0 && (
                                        <motion.span
                                            animate={{
                                                rotate: [0, 15, -15, 0],
                                                scale: [1, 1.2, 1]
                                            }}
                                            transition={{
                                                repeat: Infinity,
                                                duration: 2,
                                                ease: "easeInOut"
                                            }}
                                        >
                                            <Sparkles className="text-amber-400" size={18} fill="currentColor" fillOpacity={0.2} />
                                        </motion.span>
                                    )}
                                </h3>
                            </div>
                        </div>

                        <p className="text-gray-600 leading-relaxed text-[13px] mb-5">
                            {currentStepData.content}
                        </p>

                        <div className="flex items-center justify-between">
                            <div className="flex gap-1.5">
                                {steps.map((_, idx) => (
                                    <div
                                        key={idx}
                                        className={`h-1 rounded-full transition-all duration-300 ${idx === currentStep ? 'w-5 bg-rose-500' : 'w-1 bg-gray-200'}`}
                                    />
                                ))}
                            </div>

                            <div className="flex gap-2">
                                {currentStep > 0 && (
                                    <button
                                        onClick={handleBack}
                                        className={clsx(
                                            "rounded-xl border border-gray-100 text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition-all active:scale-95",
                                            isMobile ? "p-2" : "p-3"
                                        )}
                                    >
                                        <ChevronLeft size={20} />
                                    </button>
                                )}
                                <button
                                    onClick={handleNext}
                                    className="bg-gradient-to-r from-rose-500 to-rose-600 text-white rounded-xl font-bold shadow-lg shadow-rose-200 flex items-center gap-2 transition-all hover:translate-x-1 active:scale-95 px-4 py-2 text-sm"
                                >
                                    {currentStep === steps.length - 1 ? (
                                        <>Começar <CheckCircle2 size={18} /></>
                                    ) : (
                                        <>Próximo <ChevronRight size={18} /></>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </motion.div>
            </AnimatePresence>
        </div>
    );
}
