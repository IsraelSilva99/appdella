import React from 'react';
import { motion } from 'framer-motion';
import { Shield, Lock, Eye, FileText, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function PrivacyPolicy() {
    const navigate = useNavigate();

    return (
        <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8 font-sans">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="max-w-4xl mx-auto bg-white rounded-3xl shadow-xl border border-gray-100 overflow-hidden"
            >
                {/* Header Section */}
                <div className="bg-gradient-to-r from-rose-500 to-rose-600 p-8 sm:p-12 text-white relative">
                    <button
                        onClick={() => navigate(-1)}
                        className="absolute top-6 left-6 p-2 bg-white/10 hover:bg-white/20 rounded-xl transition-colors flex items-center gap-2 text-sm font-medium backdrop-blur-sm"
                    >
                        <ArrowLeft size={18} />
                        Voltar
                    </button>

                    <div className="mt-8">
                        <div className="inline-flex items-center justify-center p-3 bg-white/20 rounded-2xl backdrop-blur-md mb-6">
                            <Shield size={32} />
                        </div>
                        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Política de Privacidade</h1>
                        <p className="mt-4 text-rose-100 max-w-2xl text-lg">
                            Sua privacidade e a segurança dos dados da sua confeitaria são nossas prioridades absolutas.
                        </p>
                    </div>
                </div>

                {/* Content Section */}
                <div className="p-8 sm:p-12 space-y-12 text-gray-700 leading-relaxed">

                    <section className="space-y-4">
                        <div className="flex items-center gap-3 text-rose-600 mb-2">
                            <FileText size={24} />
                            <h2 className="text-2xl font-bold">1. Introdução</h2>
                        </div>
                        <p>
                            A sua privacidade é importante para nós. É política do <strong>AppDella.com</strong> respeitar a sua privacidade em relação a qualquer informação sua que possamos coletar no site AppDella.pro e outros sites que possuímos e operamos.
                        </p>
                        <p className="text-sm italic text-gray-500 bg-gray-50 p-3 rounded-lg border-l-4 border-gray-300">
                            Última atualização: 01 de Março de 2026
                        </p>
                    </section>

                    <section className="space-y-4">
                        <div className="flex items-center gap-3 text-rose-600 mb-2">
                            <Eye size={24} />
                            <h2 className="text-2xl font-bold">2. Informações que coletamos</h2>

                        </div>
                        <div className="grid sm:grid-cols-2 gap-6 mt-4">
                            <div className="bg-rose-50/50 p-6 rounded-2xl border border-rose-100">
                                <h3 className="font-bold text-gray-900 mb-2">Dados Pessoais</h3>
                                <ul className="list-disc list-inside space-y-1 text-sm">
                                    <li>Nome completo e E-mail</li>
                                    <li>Foto de perfil (via Google Login)</li>
                                    <li>Dados de contato e endereço</li>
                                </ul>
                            </div>
                            <div className="bg-rose-50/50 p-6 rounded-2xl border border-rose-100">
                                <h3 className="font-bold text-gray-900 mb-2">Dados de Gestão</h3>
                                <ul className="list-disc list-inside space-y-1 text-sm">
                                    <li>Inventário e Receitas</li>
                                    <li>Registros de produção e vendas</li>
                                    <li>Informações financeiras privadas</li>
                                </ul>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <div className="flex items-center gap-3 text-rose-600 mb-2">
                            <Lock size={24} />
                            <h2 className="text-2xl font-bold">3. Segurança e Proteção</h2>
                        </div>
                        <p>
                            Empregamos medidas de segurança de nível industrial para proteger seus dados contra acessos não autorizados. No <strong>AppDella.com</strong>, suas receitas e segredos comerciais estão protegidos por:
                        </p>
                        <ul className="grid sm:grid-cols-2 gap-4">
                            <li className="flex items-start gap-2 bg-gray-50 p-4 rounded-xl">
                                <div className="h-2 w-2 rounded-full bg-rose-500 mt-2 shrink-0" />
                                <span>Criptografia de senhas com algoritmos de ponta (bcrypt).</span>
                            </li>
                            <li className="flex items-start gap-2 bg-gray-50 p-4 rounded-xl">
                                <div className="h-2 w-2 rounded-full bg-rose-500 mt-2 shrink-0" />
                                <span>Autenticação segura via JSON Web Tokens (JWT).</span>
                            </li>
                            <li className="flex items-start gap-2 bg-gray-50 p-4 rounded-xl">
                                <div className="h-2 w-2 rounded-full bg-rose-500 mt-2 shrink-0" />
                                <span>Isolamento completo de dados por usuário (Multi-tenancy).</span>
                            </li>
                            <li className="flex items-start gap-2 bg-gray-50 p-4 rounded-xl">
                                <div className="h-2 w-2 rounded-full bg-rose-500 mt-2 shrink-0" />
                                <span>Backup automático e proteção contra SQL Injection.</span>
                            </li>
                        </ul>
                    </section>

                    <section className="space-y-4 p-6 bg-gray-900 rounded-3xl text-white">
                        <h2 className="text-xl font-bold flex items-center gap-2">
                            <Shield size={24} className="text-rose-400" />
                            Compromisso LGPD
                        </h2>
                        <p className="text-gray-300 text-sm">
                            Estamos totalmente em conformidade com a Lei Geral de Proteção de Dados (LGPD). Você tem o controle total sobre seus dados e pode solicitar a exclusão de sua conta e todos os registros associados a qualquer momento.
                        </p>
                    </section>

                    <section className="pt-8 border-t border-gray-100 text-center">
                        <p className="text-gray-500 text-sm">
                            Tem alguma dúvida? Entre em contato pelo suporte oficial.
                        </p>
                    </section>

                </div>
            </motion.div>

            <footer className="mt-12 text-center text-gray-400 text-sm pb-8">
                <p>© {new Date().getFullYear()} AppDella.com - Todos os direitos reservados.</p>
            </footer>
        </div>
    );
}
