import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { Eye, EyeSlash as EyeOff, SpinnerGap as Loader2 } from '@phosphor-icons/react';
import { CupcakeIcon } from '../components/CupcakeIcon';
import { motion } from 'framer-motion';
import GoogleLoginButton from '../components/GoogleLoginButton';
import { Turnstile } from '@marsidev/react-turnstile';
import type { TurnstileInstance } from '@marsidev/react-turnstile';

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const turnstileRef = useRef<TurnstileInstance>(null);
  const [turnstileToken, setTurnstileToken] = useState<string>('');

  const isEmailValid = email.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const isPasswordValid = password.length >= 6;
  const looksLikeEmailMatch = name.includes('@') && name.includes('.');
  const isNameValid = name.trim().length >= 2 && !looksLikeEmailMatch;
  const isFormValid = isNameValid && isEmailValid && isPasswordValid;

  const handleGoogleLogin = useCallback(async (response: any) => {
    setIsLoading(true);
    try {
      const res = await axios.post('/api/auth/google', { credential: response.credential });
      login(res.data.token, res.data.user);
      await new Promise(resolve => setTimeout(resolve, 500));
      navigate('/');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Erro ao entrar com Google. Tente novamente.');
      setIsLoading(false);
    }
  }, [login, navigate]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid) return;

    setIsLoading(true);
    try {
      const res = await axios.post('/api/auth/register', {
        name,
        email,
        password,
        turnstileToken
      });
      if (res.data.unverified) {
        navigate('/verify-email', { state: { email } });
        return;
      }
      login(res.data.token, res.data.user);
      await new Promise(resolve => setTimeout(resolve, 500));
      navigate('/');
    } catch (err: any) {
      if (err.response?.status === 400 && err.response?.data?.details) {
        const details = err.response.data.details;
        const msg = details.map((d: any) => d.message).join('. ');
        setError(msg);
      } else if (err.response?.status === 409) {
        setError('Este email já está sendo utilizado.');
      } else {
        setError(err.response?.data?.error || 'Erro ao registrar. Tente novamente.');
      }
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--ad-surface-alt)] flex items-center justify-center p-4 sm:p-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4, type: 'spring' }}
        className="max-w-[1000px] w-full bg-[var(--ad-surface)] rounded-lg shadow-sm border border-[var(--ad-border)] overflow-hidden flex min-h-[650px] relative"
      >
        {/* Lado Esquerdo - Imagem (apenas desktop) */}
        <div className="hidden lg:flex lg:w-[45%] bg-gradient-to-b from-rose-50 to-rose-100/50 items-center justify-center p-12 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/40 rounded-full blur-3xl" />
          <div className="absolute bottom-0 left-0 w-64 h-64 bg-pink-200/40 rounded-full blur-3xl animate-pulse" style={{ animationDuration: '6s' }} />

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.8, type: "spring" }}
            className="relative z-10 w-full flex flex-col items-center"
          >
            <img
              src="/cupcake-appdella.png"
              alt="AppDella Cupcake"
              className="w-[85%] max-w-[280px] h-auto drop-shadow-2xl hover:scale-105 transition-transform duration-500"
            />
            <div className="mt-10 text-center space-y-2">
              <h2 className="text-2xl font-extrabold text-gray-900 tracking-tight">Comece Agora</h2>
              <p className="text-sm text-rose-600 font-bold uppercase tracking-wider">Sua confeitaria no próximo nível.</p>
            </div>
          </motion.div>
        </div>

        {/* Lado Direito - Formulário */}
        <div className="w-full lg:w-[55%] flex flex-col justify-center p-8 sm:p-12 relative">

          {/* Logo mobile */}
          <div className="lg:hidden text-center mb-6">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
              className="inline-flex items-center justify-center w-16 h-16 rounded-md bg-[var(--ad-primary)] shadow-sm"
            >
              <CupcakeIcon size={32} strokeWidth={2.5} white={true} />
            </motion.div>
          </div>

          <div className="text-center lg:text-left mb-6">
            <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight leading-tight">Crie sua conta</h1>
            <p className="text-sm font-medium text-gray-600 mt-2">Comece a gerenciar sua confeitaria</p>
            <div className="mt-3 p-3 rounded-lg bg-rose-50/80 border border-rose-200 text-left">
              <p className="text-xs font-semibold text-rose-900">
                Plano Gratuito (sem cartão): inclui até <strong>5 ingredientes</strong>, <strong>2 receitas</strong>, <strong>2 lotes de produção</strong> e <strong>clientes ilimitados</strong> para você testar na prática.
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-6 p-4 bg-red-50 border-l-4 border-red-500 text-red-700 text-sm rounded-r-lg shadow-sm animate-shake">
              <p className="font-bold mb-1 font-sans">Ops! Verifique os dados:</p>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1.5 ml-1">Nome Completo</label>
              <input
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError('');
                }}
                onBlur={() => {
                  if (looksLikeEmailMatch) setError('O campo nome não deve conter um endereço de email.');
                }}
                className={`w-full px-4 py-3 rounded-md border outline-none transition-all placeholder-[var(--ad-text-secondary)] bg-[var(--ad-surface)] text-[var(--ad-text)] ${name.length > 0 && !isNameValid ? 'border-red-300 ring-2 ring-red-50' : 'border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-2 focus:ring-[var(--ad-primary)]/10'
                  }`}
                required
                placeholder="Ex: Maria Silva"
              />
              {looksLikeEmailMatch && <p className="text-[10px] text-red-500 mt-1 ml-1 font-bold">⚠️ Nome não pode ser um email</p>}
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1.5 ml-1">Email</label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                onBlur={() => {
                }}
                className={`w-full px-4 py-3 rounded-md border outline-none transition-all placeholder-[var(--ad-text-secondary)] bg-[var(--ad-surface)] text-[var(--ad-text)] ${email.length > 0 && !isEmailValid ? 'border-red-300 ring-2 ring-red-50' : 'border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-2 focus:ring-[var(--ad-primary)]/10'
                  }`}
                required
                placeholder="seu@email.com"
              />
              {email.length > 0 && !isEmailValid ? (
                <p className="text-[11px] text-red-600 mt-1 ml-1 font-medium">
                  Digite um e-mail completo, como maria@gmail.com ou contato@suaconfeitaria.com.br.
                </p>
              ) : (
                <p className="text-[11px] text-gray-500 mt-1 ml-1">
                  Aceita Gmail, Outlook, Hotmail ou o e-mail próprio da sua loja (enviamos um código de 6 dígitos para confirmar).
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1.5 ml-1">Senha</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  className={`w-full px-4 py-3 pr-12 rounded-md border outline-none transition-all placeholder-[var(--ad-text-secondary)] bg-[var(--ad-surface)] text-[var(--ad-text)] ${password.length > 0 && !isPasswordValid ? 'border-red-300 ring-2 ring-red-50' : 'border-[var(--ad-border)] focus:border-[var(--ad-primary)] focus:ring-2 focus:ring-[var(--ad-primary)]/10'
                    }`}
                  required
                  placeholder="Mínimo 6 caracteres"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)] transition-colors p-1"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={isLoading || !isFormValid}
              className="w-full bg-[var(--ad-primary)] text-white py-4 rounded-md font-bold hover:bg-[var(--ad-primary-hover)] transition-all shadow-sm hover:shadow-md disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-4 active:scale-95"
            >
              {isLoading ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  Criando conta...
                </>
              ) : (
                'Criar Minha Conta'
              )}
            </button>

            <div>
              <Turnstile
                ref={turnstileRef}
                siteKey={import.meta.env.VITE_TURNSTILE_SITE_KEY}
                onSuccess={(token) => setTurnstileToken(token)}
                options={{
                  theme: 'light',
                  size: 'invisible'
                }}
              />
            </div>
          </form>

          <div className="mt-8 flex items-center gap-3">
            <div className="h-px bg-gray-100 flex-1"></div>
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">ou registre-se com</span>
            <div className="h-px bg-gray-100 flex-1"></div>
          </div>

          <div className="mt-6 h-[44px]">
            <GoogleLoginButton onSuccess={handleGoogleLogin} text="signup_with" />
          </div>

          <div className="mt-10 text-center text-sm text-gray-500 font-medium pb-2">
            Já tem uma conta?{' '}
            <Link to="/login" className="text-rose-600 font-bold hover:underline ml-1">
              Faça login
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
