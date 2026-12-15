import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import { motion } from 'framer-motion';
import { Store, MapPin, Instagram, Phone, Share2, AlertCircle } from 'lucide-react';
import { useToast } from '../context/ToastContext';

// Interfaces for typing
interface LinktreeData {
  user: { name: string; slug: string };
  storeSettings: any;
  menus: any[];
}

const SkeletonPulse = () => <div className="animate-pulse bg-gray-200 rounded-lg w-full h-full" />;

export default function Linktree() {
  const { slug } = useParams();
  const [data, setData] = useState<LinktreeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    const fetchLinktree = async () => {
      try {
        const res = await axios.get(`/api/public/linktree/${slug}`);
        setData(res.data);
      } catch (err: any) {
        if (err?.response?.status === 403 && err?.response?.data?.error) {
          setErrorMessage(err.response.data.error);
        }
        setError(true);
      } finally {
        setLoading(false);
      }
    };
    fetchLinktree();
  }, [slug]);

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success('Link copiado!');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center py-20 px-4">
        <div className="w-24 h-24 rounded-full overflow-hidden mb-6"><SkeletonPulse /></div>
        <div className="w-48 h-6 mb-2 rounded-full overflow-hidden"><SkeletonPulse /></div>
        <div className="w-64 h-4 mb-8 rounded-full overflow-hidden"><SkeletonPulse /></div>
        <div className="w-full max-w-md space-y-4">
          {[1, 2, 3].map(i => <div key={i} className="h-20 w-full rounded-2xl overflow-hidden"><SkeletonPulse /></div>)}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-8 text-center">
        <AlertCircle size={48} className="text-gray-300 mb-4" />
        <h1 className="text-2xl font-bold text-gray-800 mb-2">
          {errorMessage ? 'Página temporariamente indisponível' : 'Página não encontrada'}
        </h1>
        <p className="text-gray-500">
          {errorMessage || 'Este link pode estar incorreto ou a loja não está mais disponível.'}
        </p>
      </div>
    );
  }

  const { storeSettings, menus, user } = data;
  const theme = storeSettings?.cor_tema || '#f43f5e';
  const profileImage = storeSettings?.imagem_perfil || '/logo_perfil_loja.avif';
  const coverImage = storeSettings?.imagem_capa || '';

  const containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.1 } }
  };

  const itemVariants: any = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
  };

  return (
    <div className="min-h-screen relative selection:bg-rose-100 bg-[#FAFAFA]">
      {/* Background Decorativo */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        {coverImage ? (
          <>
            <img src={coverImage} alt="Cover" className="w-full h-[40vh] object-cover opacity-30 blur-2xl" />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#FAFAFA] to-[#FAFAFA]" />
          </>
        ) : (
          <div
            className="absolute top-0 w-full h-[40vh] opacity-10"
            style={{ background: `linear-gradient(to bottom, ${theme}, transparent)` }}
          />
        )}
      </div>

      <div className="relative z-10 max-w-xl mx-auto px-4 py-12 md:py-20 flex flex-col items-center">

        {/* Cabecalho da Loja */}
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center text-center mb-10 w-full">
          <div className="relative mb-5">
            <div className="w-28 h-28 rounded-full shadow-xl shadow-black/5 overflow-hidden ring-4 ring-white relative z-10 bg-white">
              <img src={profileImage} alt="Perfil da Loja" className="w-full h-full object-cover" />
            </div>
            {/* Pulsing ring around avatar */}
            <div className="absolute inset-0 rounded-full animate-ping opacity-20" style={{ backgroundColor: theme }} />
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight leading-tight">
            {storeSettings?.titulo_loja || user.name}
          </h1>

          {storeSettings?.descricao_loja && (
            <p className="text-sm font-medium text-gray-500 mt-3 mb-5 max-w-md leading-relaxed px-4">
              {storeSettings.descricao_loja}
            </p>
          )}

          {/* Icones de Info da Loja */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {storeSettings?.cidade && (
              <span className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-white shadow-sm border border-gray-100 text-gray-600">
                <MapPin size={14} style={{ color: theme }} />
                {storeSettings.cidade}
              </span>
            )}
            <button onClick={copyLink} className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-white shadow-sm border border-gray-100 text-gray-600 hover:bg-gray-50 transition-colors">
              <Share2 size={14} style={{ color: theme }} />
              Compartilhar
            </button>
          </div>
        </motion.div>

        {/* Lista de Menus Ativos */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="w-full space-y-4"
        >
          {menus.length === 0 ? (
            <div className="text-center py-10">
              <Store size={40} className="mx-auto block text-gray-300 mb-3" />
              <p className="text-gray-500 font-medium">Nenhum cardápio ativo no momento.</p>
            </div>
          ) : menus.map((m: any) => {
            const mTheme = m.theme_color || theme;
            return (
              <motion.div variants={itemVariants} key={m.id}>
                <Link
                  to={`/menu/${m.slug}`}
                  className="group relative flex items-center justify-between p-4 sm:p-5 bg-white rounded-[24px] overflow-hidden shadow-[0_4px_20px_rgba(0,0,0,0.03)] border border-gray-100 hover:shadow-lg transition-all duration-300 active:scale-[0.98]"
                >
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 opacity-80" style={{ backgroundColor: mTheme }} />

                  <div className="flex items-center gap-4 flex-1 min-w-0 z-10 pl-2">
                    {m.banner_url ? (
                      <div className="w-14 h-14 rounded-xl overflow-hidden flex-shrink-0 shadow-sm">
                        <img src={m.banner_url} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-gray-50 text-gray-400 flex-shrink-0" style={{ backgroundColor: `${mTheme}15`, color: mTheme }}>
                        <Store size={22} />
                      </div>
                    )}

                    <div className="flex-1 min-w-0 pr-4">
                      <h2 className="text-[15px] sm:text-base font-bold text-gray-900 truncate group-hover:text-black transition-colors">
                        {m.title}
                      </h2>
                      {m.description && (
                        <p className="text-xs font-medium text-gray-500 line-clamp-1 mt-0.5">
                          {m.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 opacity-50 group-hover:opacity-100 transition-all z-10" style={{ backgroundColor: `${mTheme}15`, color: mTheme }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14M12 5l7 7-7 7" />
                    </svg>
                  </div>
                </Link>
              </motion.div>
            )
          })}
        </motion.div>

        {/* Rodape com Redes Sociais */}
        {(storeSettings?.whatsapp || storeSettings?.instagram) && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-14 flex items-center gap-4">
            {storeSettings?.whatsapp && (
              <a
                href={`https://wa.me/55${storeSettings.whatsapp.replace(/\D/g, '')}`}
                target="_blank" rel="noreferrer"
                className="w-12 h-12 bg-white rounded-full flex items-center justify-center text-emerald-500 shadow-sm border border-gray-100 hover:scale-110 hover:shadow-md transition-all"
              >
                <Phone size={20} />
              </a>
            )}
            {storeSettings?.instagram && (
              <a
                href={`https://instagram.com/${storeSettings.instagram.replace('@', '')}`}
                target="_blank" rel="noreferrer"
                className="w-12 h-12 bg-white rounded-full flex items-center justify-center text-pink-500 shadow-sm border border-gray-100 hover:scale-110 hover:shadow-md transition-all"
              >
                <Instagram size={20} />
              </a>
            )}
          </motion.div>
        )}

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="mt-12 text-center">
          <a href="https://appdella.com.br" target="_blank" rel="noreferrer" className="inline-flex flex-col items-center gap-1 opacity-60 hover:opacity-100 transition-opacity">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">Desenvolvido com</span>
            <span className="text-sm font-black text-gray-900 tracking-tight flex items-center gap-1">App<span className="text-rose-500">Della</span></span>
          </a>
        </motion.div>

      </div>
    </div>
  );
}
