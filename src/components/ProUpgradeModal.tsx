import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Check, Rocket, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PRO_PLANS, formatPlanBRL } from '../shared/plans';

interface ProUpgradeModalProps {
    isOpen: boolean;
    onClose: () => void;
    title?: React.ReactNode;
    message?: string;
}

export default function ProUpgradeModal({ isOpen, onClose, title, message }: ProUpgradeModalProps) {
    const navigate = useNavigate();

    if (!isOpen) return null;

    return (
        <AnimatePresence>
            <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[100] flex items-center justify-center p-4">
                <motion.div
                    initial={{ scale: 0.9, opacity: 0, y: 20 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.9, opacity: 0, y: 20 }}
                    className="bg-white w-full max-w-md rounded-[2rem] overflow-hidden shadow-2xl relative"
                >
                    {/* Banner */}
                    <div className="bg-gradient-to-br from-rose-500 to-pink-600 p-8 text-white relative">
                        <div className="absolute top-0 left-0 w-full h-full bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
                        <div className="absolute top-4 right-4 z-10">
                            <button onClick={onClose} className="p-2 hover:bg-white/20 rounded-full transition-colors">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="relative z-10">
                            <div className="bg-white/20 backdrop-blur-sm w-16 h-16 rounded-3xl flex items-center justify-center mb-5 border border-white/20 shadow-inner">
                                <Rocket className="text-white" size={32} />
                            </div>
                            <h2 className="text-2xl font-black leading-tight drop-shadow-sm flex items-center gap-2">
                                {title || (
                                    <>
                                        <span>Evolua para o Pro!</span>
                                        <Zap size={22} className="text-white/90" strokeWidth={2.5} />
                                    </>
                                )}
                            </h2>
                        </div>
                    </div>

                    <div className="p-8 space-y-6">
                        <p className="text-gray-600 font-medium text-sm leading-relaxed">
                            {message || 'Você atingiu o limite do seu plano. Desbloqueie todo o potencial da sua cozinha e não pare de crescer! Veja o que te espera no Plano Pro:'}
                        </p>

                        <ul className="space-y-3">
                            {[
                                'Cadastros Ilimitados',
                                'Controle de Produção Completo',
                                'Gestão de Estoque Inteligente',
                                'Relatórios Financeiros Avançados'
                            ].map((item, i) => (
                                <li key={i} className="flex items-center gap-3 text-sm font-bold text-gray-700">
                                    <div className="bg-rose-100 p-1.5 rounded-full flex-shrink-0">
                                        <Check size={14} className="text-rose-600" />
                                    </div>
                                    {item}
                                </li>
                            ))}
                        </ul>

                        <div className="bg-rose-50/70 border border-rose-100 rounded-2xl p-3.5 text-center space-y-1">
                            <p className="text-xs font-bold uppercase tracking-wider text-rose-600">Planos Pro a partir de</p>
                            <p className="text-2xl font-black text-gray-900">
                                R$ {formatPlanBRL(PRO_PLANS.yearly.monthlyPrice)}<span className="text-sm font-semibold text-gray-500">/mês no anual</span>
                            </p>
                            <p className="text-[11px] text-gray-500 font-medium">
                                Semestral R$ {formatPlanBRL(PRO_PLANS.semiannual.monthlyPrice)}/mês · Trimestral R$ {formatPlanBRL(PRO_PLANS.quarterly.monthlyPrice)}/mês
                            </p>
                        </div>

                        <div className="pt-2 space-y-3">
                            <button
                                onClick={() => {
                                    onClose();
                                    navigate('/profile');
                                }}
                                className="w-full bg-gradient-to-r from-rose-500 to-pink-500 text-white font-black py-4 rounded-2xl flex items-center justify-center gap-2 hover:from-rose-600 hover:to-pink-600 transition-all shadow-xl hover:-translate-y-0.5"
                            >
                                <Zap size={18} fill="currentColor" />
                                CONHECER PLANOS PRO
                            </button>
                            <button
                                onClick={onClose}
                                className="w-full text-gray-400 font-bold py-2 text-sm hover:text-gray-600 transition-colors"
                            >
                                Talvez mais tarde
                            </button>
                        </div>
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    );
}
