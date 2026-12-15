import React, { useState, useEffect, useRef } from 'react';
import { Heart, MessageCircle, Send, MoreHorizontal, Share2, Image as ImageIcon, Trash2, Bookmark, Edit3, X, Check, Flag, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { clsx } from 'clsx';

export interface Post {
  id: number;
  author_id: number;
  author_name: string;
  image_url: string | null;
  description: string;
  created_at: string;
  likes_count: number;
  comments_count: number;
  is_liked: boolean;
  is_saved?: boolean;
  active_reaction?: 'like' | 'love' | 'haha' | 'sad' | 'angry' | null;
  reaction_summary?: string | null;
  recent_comments?: any[];
  images?: string[];
  author_image?: string | null;
}

interface PostCardProps {
  post: Post;
  onCommentClick: (post: Post) => void;
  onPostUpdate?: (updatedPost: Post) => void;
  onDeletePost?: (postId: number) => void;
}

export default function PostCard({ post, onCommentClick, onPostUpdate, onDeletePost }: PostCardProps) {
  const [isLiked, setIsLiked] = useState(post.is_liked);
  const [likesCount, setLikesCount] = useState(post.likes_count);
  const [showFullText, setShowFullText] = useState(false);
  const [isLiking, setIsLiking] = useState(false);
  const [isSaved, setIsSaved] = useState(!!post.is_saved);
  const [isSaving, setIsSaving] = useState(false);

  // States for editing
  const [isEditing, setIsEditing] = useState(false);
  const [editedDescription, setEditedDescription] = useState(post.description);
  const [isUpdatingPost, setIsUpdatingPost] = useState(false);

  // Carousel state
  const [activeImgIndex, setActiveImgIndex] = useState(0);

  const toast = useToast();
  const { user } = useAuth();
  const [showMenu, setShowMenu] = useState(false);

  const [showHeartAnimation, setShowHeartAnimation] = useState(false);

  // Sincronizar estado interno se as props mudarem (importante para novos posts ou refresh silencioso)
  useEffect(() => {
    setIsLiked(post.is_liked);
    setLikesCount(post.likes_count);
    setIsSaved(!!post.is_saved);
  }, [post.id, post.is_liked, post.likes_count, post.is_saved]);

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    const previousSaved = isSaved;

    // Optimistic UI Update
    setIsSaved(!isSaved);

    try {
      const token = localStorage.getItem('token');
      const res = await axios.post(`/api/community/posts/${post.id}/save`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setIsSaved(res.data.saved);

      if (onPostUpdate) {
        onPostUpdate({ ...post, is_saved: res.data.saved });
      }
    } catch (error) {
      console.error('Erro ao salvar:', error);
      setIsSaved(previousSaved);
      toast.error('Erro ao salvar post');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateDescription = async () => {
    if (!editedDescription.trim() || editedDescription === post.description || isUpdatingPost) {
      setIsEditing(false);
      return;
    }

    setIsUpdatingPost(true);
    try {
      const token = localStorage.getItem('token');
      await axios.put(`/api/community/posts/${post.id}`, { description: editedDescription }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Postagem atualizada!');
      setIsEditing(false);
      if (onPostUpdate) {
        onPostUpdate({ ...post, description: editedDescription });
      }
    } catch (error) {
      console.error('Erro ao editar post:', error);
      toast.error('Erro ao atualizar. Tente novamente.');
    } finally {
      setIsUpdatingPost(false);
    }
  };

  const handleReport = async () => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(`/api/community/posts/${post.id}/report`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Postagem denunciada. Agradecemos o aviso.');
    } catch (error: any) {
      if (error.response?.status === 400) {
        toast.error('Você já denunciou este post.');
      } else {
        toast.error('Erro ao denunciar. Tente novamente.');
      }
    }
  };

  const handleLike = async () => {
    if (isLiking) return;
    setIsLiking(true);

    // Optimistic UI update
    const previousIsLiked = isLiked;
    const previousLikesCount = likesCount;

    setIsLiked(!isLiked);
    setLikesCount(isLiked ? likesCount - 1 : likesCount + 1);

    try {
      const token = localStorage.getItem('token');
      const res = await axios.post(`/api/community/posts/${post.id}/like`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      // Sync with server state
      setIsLiked(res.data.liked);

      if (onPostUpdate) {
        onPostUpdate({
          ...post,
          is_liked: res.data.liked,
          likes_count: res.data.likes_count !== undefined ? res.data.likes_count : (res.data.liked ? post.likes_count + (post.is_liked ? 0 : 1) : post.likes_count - (post.is_liked ? 1 : 0))
        });
      }
    } catch (error: any) {
      console.error('Erro ao curtir:', error);
      if (error.response) {
        console.error('Dados do erro 400:', error.response.data);
      }
      // Revert initial state if failed
      setIsLiked(previousIsLiked);
      setLikesCount(previousLikesCount);
      toast.error('Erro ao curtir post');
    } finally {
      setIsLiking(false);
    }
  };

  const handleDoubleTap = () => {
    setShowHeartAnimation(true);
    setTimeout(() => setShowHeartAnimation(false), 1000);
    if (!isLiked) {
      handleLike();
    }
  };

  const gradients = [
    'from-rose-400 to-pink-500',
    'from-blue-400 to-indigo-500',
    'from-emerald-400 to-teal-500',
    'from-amber-400 to-orange-500',
    'from-purple-400 to-fuchsia-500',
    'from-cyan-400 to-blue-500'
  ];
  const getGradientClass = (id: number) => gradients[id % gradients.length];

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  };

  // Fallback avatar color based on name length so it's consistent per user
  const avatarColors = ['bg-rose-500', 'bg-blue-500', 'bg-emerald-500', 'bg-amber-500', 'bg-purple-500'];
  const colorIndex = post.author_name.length % avatarColors.length;

  // Função auxiliar para lidar com datas e timezone com segurança
  const getRelativeTime = (dateString: string) => {
    try {
      // Tentar converter de forma segura. O MySQL costuma retornar 'YYYY-MM-DDTHH:mm:ss.sssZ'
      // Se não terminar com Z e não tiver fuso, o navegador assume horário local
      const isUTC = dateString.endsWith('Z');
      const date = new Date(isUTC ? dateString : dateString + 'Z');

      const now = new Date();
      const diffInSeconds = (now.getTime() - date.getTime()) / 1000;

      // Ajuste para diferenças de fuso horário pequenas (até 3 horas, no caso do Brasil)
      // Se o post diz que foi feito no "futuro" por causa de fuso:
      if (diffInSeconds < 0 && diffInSeconds > -14400) {
        return 'agora mesmo';
      }

      // Se for muito recente (menos de 60 segundos)
      if (diffInSeconds >= 0 && diffInSeconds < 60) {
        return 'agora mesmo';
      }

      // Se passou muito do fuso horário e parece ter sido há 3 horas
      // Vamos tentar um fallback seguro baseando apenas na diferença
      return formatDistanceToNow(date, { addSuffix: true, locale: ptBR });
    } catch (e) {
      return 'recentemente';
    }
  };

  return (
    <div className="bg-white border-b border-gray-100 sm:border sm:rounded-2xl sm:mb-6 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between p-3 sm:p-4">
        <div className="flex items-center gap-3">
          <div className={clsx(
            "w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm overflow-hidden",
            !post.author_image && avatarColors[colorIndex]
          )}>
            {post.author_image ? (
              <img src={post.author_image} alt={post.author_name} className="w-full h-full object-cover" />
            ) : (
              getInitials(post.author_name)
            )}
          </div>
          <div>
            <h3 className="font-bold text-gray-900 text-sm">{post.author_name}</h3>
            <p className="text-xs text-gray-500">
              {getRelativeTime(post.created_at)}
            </p>
          </div>
        </div>
        {user?.id === post.author_id ? (
          <div className="relative">
            <button onClick={() => setShowMenu(!showMenu)} className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
              <MoreHorizontal size={20} />
            </button>
            <AnimatePresence>
              {showMenu && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -10 }}
                  className="absolute right-0 mt-1 w-40 bg-white rounded-xl shadow-lg border border-gray-100 z-20 overflow-hidden"
                >
                  <button
                    onClick={() => {
                      setShowMenu(false);
                      setIsEditing(true);
                      setEditedDescription(post.description);
                    }}
                    className="w-full flex items-center gap-2 px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 transition-colors text-left font-semibold border-b border-gray-100"
                  >
                    <Edit3 size={16} />
                    Editar Post
                  </button>
                  <button
                    onClick={() => {
                      setShowMenu(false);
                      if (onDeletePost) onDeletePost(post.id);
                    }}
                    className="w-full flex items-center gap-2 px-4 py-3 text-sm text-red-500 hover:bg-red-50 transition-colors text-left font-semibold"
                  >
                    <Trash2 size={16} />
                    Apagar Post
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : (
          <div className="relative">
            <button onClick={() => setShowMenu(!showMenu)} className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
              <MoreHorizontal size={20} />
            </button>
            <AnimatePresence>
              {showMenu && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -10 }}
                  className="absolute right-0 mt-1 w-40 bg-white rounded-xl shadow-lg border border-gray-100 z-20 overflow-hidden"
                >
                  <button
                    onClick={() => {
                      setShowMenu(false);
                      handleReport();
                    }}
                    className="w-full flex items-center gap-2 px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 transition-colors text-left font-semibold"
                  >
                    <Flag size={16} />
                    Denunciar
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {(post.images && post.images.length > 0) ? (
        <div className="relative aspect-square bg-gray-100 overflow-hidden group">
          <div
            className="flex h-full transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${activeImgIndex * 100}%)` }}
          >
            {post.images.map((url, idx) => (
              <div key={idx} className="w-full flex-shrink-0 h-full flex items-center justify-center select-none" onDoubleClick={handleDoubleTap}>
                <img
                  src={url}
                  alt={`Imagem ${idx + 1}`}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </div>
            ))}
          </div>

          <AnimatePresence>
            {showHeartAnimation && (
              <motion.div
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1.5 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.4, type: 'spring' }}
                className="absolute inset-0 flex items-center justify-center pointer-events-none z-10"
              >
                <Heart size={120} fill="white" className="text-white drop-shadow-2xl" />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Navegação */}
          {post.images.length > 1 && (
            <>
              <button
                onClick={() => setActiveImgIndex(prev => Math.max(0, prev - 1))}
                className={`absolute left-3 top-1/2 -translate-y-1/2 bg-white/40 hover:bg-white/70 backdrop-blur-sm p-1.5 rounded-full shadow-lg transition-all ${activeImgIndex === 0 ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
              >
                <ChevronLeft size={20} className="text-gray-900" />
              </button>
              <button
                onClick={() => setActiveImgIndex(prev => Math.min(post.images!.length - 1, prev + 1))}
                className={`absolute right-3 top-1/2 -translate-y-1/2 bg-white/40 hover:bg-white/70 backdrop-blur-sm p-1.5 rounded-full shadow-lg transition-all ${activeImgIndex === post.images.length - 1 ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
              >
                <ChevronRight size={20} className="text-gray-900" />
              </button>

              {/* Indicadores */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5">
                {post.images.map((_, idx) => (
                  <div
                    key={idx}
                    className={`h-1.5 rounded-full transition-all ${idx === activeImgIndex ? 'bg-white w-3' : 'bg-white/50 w-1.5'}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      ) : post.image_url ? (
        <div
          className="w-full bg-gray-100 aspect-square overflow-hidden relative group cursor-pointer select-none"
          onDoubleClick={handleDoubleTap}
        >
          <img
            src={post.image_url}
            alt="Foto da receita"
            className="w-full h-full object-cover"
            loading="lazy"
          />
          <AnimatePresence>
            {showHeartAnimation && (
              <motion.div
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1.5 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.4, type: 'spring' }}
                className="absolute inset-0 flex items-center justify-center pointer-events-none z-10"
              >
                <Heart size={120} fill="white" className="text-white drop-shadow-2xl" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : null}

      {!post.image_url && !isEditing && (
        <div
          className={`w-full aspect-square sm:aspect-auto sm:h-[400px] flex items-center justify-center p-8 text-center bg-gradient-to-br ${getGradientClass(post.id)} cursor-pointer select-none relative group`}
          onDoubleClick={handleDoubleTap}
        >
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white leading-snug drop-shadow-md break-words max-w-full">
            {post.description}
          </h2>
          <AnimatePresence>
            {showHeartAnimation && (
              <motion.div
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1.5 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ duration: 0.4, type: 'spring' }}
                className="absolute inset-0 flex items-center justify-center pointer-events-none z-10"
              >
                <Heart size={120} fill="white" className="text-white drop-shadow-2xl opacity-90" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Ações */}
      <div className="p-3 sm:px-4 flex items-center justify-between relative">
        <div className="flex items-center gap-4">
          <button
            onClick={handleLike}
            className={`transition-all active:scale-75 flex items-center gap-1.5 ${isLiked ? 'text-rose-500 scale-110' : 'text-gray-800'}`}
          >
            <Heart size={26} fill={isLiked ? 'currentColor' : 'none'} strokeWidth={isLiked ? 0 : 1.5} className={isLiked ? 'text-rose-500' : ''} />
          </button>
          <button
            onClick={() => onCommentClick(post)}
            className="text-gray-800 transition-transform active:scale-95"
          >
            <MessageCircle size={26} strokeWidth={1.5} />
          </button>
          <button className="text-gray-800 transition-transform active:scale-95">
            <Share2 size={24} strokeWidth={1.5} />
          </button>
        </div>
        <button
          onClick={handleSave}
          className="text-gray-800 transition-transform active:scale-95"
        >
          <Bookmark size={26} fill={isSaved ? 'black' : 'none'} className={isSaved ? 'text-gray-900' : ''} strokeWidth={isSaved ? 0 : 1.5} />
        </button>
      </div>

      {/* Conteúdo (Curtidas, Descrição, Comentários) */}
      <div className="px-3 sm:px-4 pb-4">
        {likesCount > 0 && (
          <div className="flex items-center mb-1">

            <span className="text-sm font-semibold text-gray-800">
              {likesCount} {likesCount === 1 ? 'curtida' : 'curtidas'}
            </span>
          </div>
        )}

        {post.image_url && !isEditing && (
          <div className="text-sm text-gray-800 mb-2">
            <span className="font-bold mr-2">{post.author_name}</span>
            <span>
              {showFullText || post.description.length <= 100
                ? post.description
                : `${post.description.substring(0, 100)}...`}
            </span>
            {post.description.length > 100 && (
              <button
                onClick={() => setShowFullText(!showFullText)}
                className="text-gray-500 ml-1 font-medium text-xs hover:text-gray-700"
              >
                {showFullText ? 'menos' : 'mais'}
              </button>
            )}
          </div>
        )}

        {isEditing && (
          <div className="mb-3">
            <textarea
              className="w-full border border-rose-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-rose-500 resize-none"
              rows={3}
              value={editedDescription}
              onChange={(e) => setEditedDescription(e.target.value)}
              disabled={isUpdatingPost}
            />
            <div className="flex gap-2 justify-end mt-2">
              <button
                onClick={() => setIsEditing(false)}
                className="px-3 py-1.5 text-xs font-bold text-gray-600 bg-gray-100 rounded-full hover:bg-gray-200"
                disabled={isUpdatingPost}
              >
                Cancelar
              </button>
              <button
                onClick={handleUpdateDescription}
                className="px-3 py-1.5 text-xs font-bold text-white bg-rose-500 rounded-full hover:bg-rose-600"
                disabled={isUpdatingPost}
              >
                {isUpdatingPost ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        )}

        {post.comments_count > 0 && (
          <button
            onClick={() => onCommentClick(post)}
            className="text-gray-500 text-sm font-medium hover:text-gray-700"
          >
            Ver todos os {post.comments_count} comentários
          </button>
        )}

        {/* Mostrar apenas 1-2 comentarios rápidos se houver */}
        {post.recent_comments && post.recent_comments.length > 0 && (
          <div className="mt-1 space-y-1">
            {post.recent_comments.map((comment: any) => (
              <div key={comment.id} className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-full overflow-hidden flex-shrink-0 bg-gray-100 flex items-center justify-center text-[8px] font-bold text-gray-500">
                  {comment.author_image ? (
                    <img src={comment.author_image} alt={comment.author_name} className="w-full h-full object-cover" />
                  ) : (
                    comment.author_name.charAt(0).toUpperCase()
                  )}
                </div>
                <p className="text-sm truncate">
                  <span className="font-bold mr-2 text-gray-900">{comment.author_name}</span>
                  <span className="text-gray-700">{comment.comment_text}</span>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div >
  );
}
