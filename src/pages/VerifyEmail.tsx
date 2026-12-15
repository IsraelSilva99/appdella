import { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Mail, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function VerifyEmail() {
    const [code, setCode] = useState(['', '', '', '', '', '']);
    const [loading, setLoading] = useState(false);
    const [resending, setResending] = useState(false);
    const [success, setSuccess] = useState(false);
    const [countdown, setCountdown] = useState(60);
    const inputs = useRef<(HTMLInputElement | null)[]>([]);

    const navigate = useNavigate();
    const location = useLocation();
    const { login } = useAuth();
    const toast = useToast();

    const email = location.state?.email;

    useEffect(() => {
        if (!email) {
            navigate('/login');
        }
    }, [email, navigate]);

    useEffect(() => {
        let timer: NodeJS.Timeout;
        if (countdown > 0 && !success) {
            timer = setInterval(() => {
                setCountdown((prev) => prev - 1);
            }, 1000);
        }
        return () => clearInterval(timer);
    }, [countdown, success]);

    const handleChange = (index: number, value: string) => {
        if (!/^\d*$/.test(value)) return;

        const newCode = [...code];
        newCode[index] = value.slice(-1);
        setCode(newCode);

        if (value && index < 5) {
            inputs.current[index + 1]?.focus();
        }
    };

    const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
        if (e.key === 'Backspace' && !code[index] && index > 0) {
            inputs.current[index - 1]?.focus();
        }
    };

    const handleVerify = async (e?: React.FormEvent) => {
        e?.preventDefault();
        const fullCode = code.join('');
        if (fullCode.length < 6) return toast.error('Digite o código completo');

        setLoading(true);
        try {
            const res = await axios.post('/api/auth/verify-email', { email, code: fullCode });
            setSuccess(true);
            toast.success('Email verificado com sucesso!');

            // Logar o usuário automaticamente
            setTimeout(() => {
                login(res.data.token, res.data.user);
                navigate('/');
            }, 2000);
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'Código inválido');
        } finally {
            setLoading(false);
        }
    };

    const handleResend = async () => {
        if (countdown > 0) return;
        setResending(true);
        try {
            await axios.post('/api/auth/resend-verification', { email });
            toast.success('Novo código enviado!');
            setCountdown(60);
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'Erro ao reenviar');
            // Se o backend retornar que ainda falta X tempo (Status 429), tentar extrair esse numero
            if (err.response?.status === 429) {
                const match = err.response.data.error.match(/\d+/);
                if (match) setCountdown(parseInt(match[0], 10));
            }
        } finally {
            setResending(false);
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-rose-50 via-white to-rose-50 flex flex-col justify-center items-center p-4">
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="w-full max-w-md bg-white rounded-3xl shadow-xl shadow-rose-100/50 p-8 md:p-12 border border-rose-100 text-center"
            >
                <AnimatePresence mode="wait">
                    {!success ? (
                        <motion.div key="verify" exit={{ opacity: 0, scale: 0.95 }}>
                            <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
                                <Mail size={32} />
                            </div>
                            <h1 className="text-3xl font-black text-slate-900 mb-2">Verifique seu Email</h1>
                            <p className="text-slate-500 mb-8 text-sm">
                                Enviamos um código de 6 dígitos para <br />
                                <strong className="text-slate-900">{email}</strong>
                            </p>

                            <div className="flex justify-center gap-2 mb-8">
                                {code.map((digit, idx) => (
                                    <input
                                        key={idx}
                                        ref={el => { inputs.current[idx] = el; }}
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={1}
                                        value={digit}
                                        onChange={e => handleChange(idx, e.target.value)}
                                        onKeyDown={e => handleKeyDown(idx, e)}
                                        className="w-12 h-14 text-center text-2xl font-bold bg-white border-2 border-slate-200 rounded-xl focus:border-rose-500 focus:ring-4 focus:ring-rose-50 outline-none transition-all text-slate-900"
                                    />
                                ))}
                            </div>

                            <button
                                onClick={() => handleVerify()}
                                disabled={loading || code.some(d => !d)}
                                className="w-full h-14 bg-gradient-to-r from-rose-500 to-rose-600 text-white rounded-2xl font-bold flex items-center justify-center gap-3 hover:from-rose-600 hover:to-rose-700 active:scale-[0.98] transition-all disabled:opacity-50 shadow-lg shadow-rose-200 mb-6"
                            >
                                {loading ? <RefreshCw className="animate-spin" size={20} /> : "Verificar Email"}
                            </button>

                            <p className="text-sm text-slate-400 flex items-center justify-center gap-1">
                                Não recebeu o código?{' '}
                                <button
                                    onClick={handleResend}
                                    disabled={resending || countdown > 0}
                                    className="text-rose-500 font-bold hover:underline disabled:opacity-50 disabled:no-underline transition-all"
                                >
                                    Reenviar {countdown > 0 && `(${countdown}s)`}
                                </button>
                            </p>
                        </motion.div>
                    ) : (
                        <motion.div key="success" initial={{ opacity: 0, scale: 0.9 }}>
                            <div className="w-20 h-20 bg-emerald-50 text-emerald-500 rounded-3xl flex items-center justify-center mx-auto mb-6">
                                <CheckCircle2 size={40} />
                            </div>
                            <h2 className="text-2xl font-black text-slate-900 mb-3">Email Verificado!</h2>
                            <p className="text-slate-500 mb-8 leading-relaxed">
                                Bem-vindo ao time! Estamos te levando para o painel...
                            </p>
                            <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: '100%' }}
                                    transition={{ duration: 2 }}
                                    className="h-full bg-emerald-500"
                                />
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.div>
        </div>
    );
}
