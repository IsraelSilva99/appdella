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

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const turnstileRef = useRef<TurnstileInstance>(null);
  const [turnstileToken, setTurnstileToken] = useState<string>('');
  const currentVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

  // Memoizar o callback do Google evita que o componente GoogleLoginButton seja recriado
  const handleGoogleLogin = useCallback(async (response: any) => {
    setIsLoading(true);
    try {
      const res = await axios.post('/api/auth/google', { credential: response.credential });
      login(res.data.token, res.data.user);
      await new Promise(resolve => setTimeout(resolve, 500));
      navigate(res.data.user?.is_admin ? '/admin' : '/');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Erro ao entrar com Google. Tente novamente.');
      setIsLoading(false);
    }
  }, [login, navigate]);

  // Auto-ocultar mensagem de erro após 5 segundos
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
    setIsLoading(true);
    try {
      const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
      const res = await axios.post('/api/auth/login', {
        email,
        password,
        turnstileToken
      });
      login(res.data.token, res.data.user);
      await new Promise(resolve => setTimeout(resolve, 500));
      navigate(res.data.user?.is_admin ? '/admin' : '/');
    } catch (err: any) {
      if (err.response?.status === 403 && err.response?.data?.unverified) {
        navigate('/verify-email', { state: { email: err.response.data.email } });
        return;
      }
      setError(err.response?.data?.error || 'Erro ao entrar. Verifique suas credenciais.');
      setIsLoading(false);
      turnstileRef.current?.reset();
    }
  };

  return (
    <div className="min-h-screen bg-[var(--ad-surface-alt)] flex items-center justify-center p-4 sm:p-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4, type: 'spring' }}
        className="max-w-[1000px] w-full bg-[var(--ad-surface)] rounded-lg shadow-sm border border-[var(--ad-border)] overflow-hidden flex min-h-[600px] relative"
      >
        {/* Lado Esquerdo - Imagem (apenas desktop) */}
        <div className="hidden lg:flex lg:w-[45%] bg-rose-50 items-center justify-center p-12 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/40 rounded-full blur-3xl animate-pulse" style={{ animationDuration: '4s' }} />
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
              <h2 className="text-2xl font-extrabold text-gray-900 tracking-tight">Gestão Inteligente</h2>
              <p className="text-sm text-rose-600 font-bold uppercase tracking-wider">Lucros Reais para sua Confeitaria</p>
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

          <div className="text-center lg:text-left mb-8">
            <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight leading-tight">Bem-vindo(a) de volta</h1>
            <p className="text-sm font-medium text-gray-500 mt-2">Acesse sua cozinha digital</p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-50 text-red-600 text-sm rounded-lg border border-red-100">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Email</label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                className="w-full px-4 py-3 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none transition-all placeholder-[var(--ad-text-secondary)] bg-[var(--ad-surface)] text-[var(--ad-text)]"
                required
                placeholder="seu@email.com"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Senha</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full px-4 py-3 pr-12 rounded-md border border-[var(--ad-border)] focus:border-[var(--ad-primary)] outline-none transition-all placeholder-[var(--ad-text-secondary)] bg-[var(--ad-surface)] text-[var(--ad-text)]"
                  required
                  placeholder="••••••••"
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
              <div className="flex justify-end mt-1">
                <Link to="/forgot-password" className="text-xs font-bold text-rose-500 hover:text-rose-600 transition-colors">
                  Esqueceu sua senha?
                </Link>
              </div>
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-[var(--ad-primary)] text-white py-3.5 rounded-md font-bold hover:bg-[var(--ad-primary-hover)] transition-all shadow-sm hover:shadow-md disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2 active:scale-95"
            >
              {isLoading ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  Entrando...
                </>
              ) : (
                'Entrar'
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
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">ou entre com</span>
            <div className="h-px bg-gray-100 flex-1"></div>
          </div>

          {/* Espaço do botão do Google travado para evitar pulo de layout */}
          <div className="mt-6 h-[44px]">
            <GoogleLoginButton onSuccess={handleGoogleLogin} />
          </div>

          <div className="mt-10 text-center text-sm text-gray-500">
            Não tem uma conta?{' '}
            <Link to="/register" className="text-rose-600 font-bold hover:underline">
              Registre-se
            </Link>
          </div>

          <div className="mt-8 text-center flex justify-center">
            <div className="text-[10px] font-mono text-gray-400 font-bold px-2 py-1 bg-gray-50/50 rounded-lg border border-gray-100">
              v{currentVersion}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
