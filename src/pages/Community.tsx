import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import { Plus, Image as ImageIcon, X, Heart, ChatCircle as MessageCircle, Check, Bell } from '@phosphor-icons/react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import PostCard, { Post } from '../components/Community/PostCard';
import CommentsModal from '../components/Community/CommentsModal';
import { useAuth } from '../context/AuthContext';
import Cropper from 'react-easy-crop';
import { getCroppedImg } from '../utils/imageHelpers';
import { useRealtime } from '../hooks/useRealtime';

export default function Community() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [isNewPostOpen, setIsNewPostOpen] = useState(false);
  const { user } = useAuth();
  const toast = useToast();
  const [isPosting, setIsPosting] = useState(false);
  const [postToDelete, setPostToDelete] = useState<number | null>(null);
  const [feedType, setFeedType] = useState<'feed' | 'saved'>('feed');

  // Notifications
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Form de novo post (Suporta Carrossel)
  const [description, setDescription] = useState('');
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);

  // Crop state
  const [currentImageToCrop, setCurrentImageToCrop] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null);

  // Trigger fetch when feedType changes
  useEffect(() => {
    setLoading(true);
    setPosts([]);
    setPage(1);
    setHasMore(true);
    fetchPosts(1, true, feedType);
  }, [feedType]);

  // Refs para comparação em tempo real (evita problemas de closure no setInterval)
  const notificationsRef = useRef<any[]>([]);
  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  // SSE para Notificações (Tempo Real)
  useRealtime({
    community_notification: () => {
      toast.info(`Nova interação de alguém na sua postagem`);
      fetchNotifications();
    }
  });

  useEffect(() => {
    fetchNotifications();
  }, []);

  const fetchNotifications = async () => {
    // Agora fetchNotifications só é chamado manualmente (ex: ao abrir feed)
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get('/api/community/notifications', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setNotifications(res.data);
      setUnreadCount(res.data.filter((n: any) => !n.is_read).length);
    } catch (e) { }
  };

  const markNotificationsRead = async () => {
    try {
      const token = localStorage.getItem('token');
      await axios.post('/api/community/notifications/read', {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setUnreadCount(0);
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    } catch (e) { }
  };

  const fetchPosts = async (pageNum: number, reset = false, type = feedType) => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`/api/community/${type}?page=${pageNum}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const newPosts = res.data;
      if (newPosts.length < 20) {
        setHasMore(false);
      }

      if (reset) {
        setPosts(newPosts);
      } else {
        setPosts(prev => [...prev, ...newPosts]);
      }
    } catch (error) {
      console.error('Erro ao buscar feed:', error);
      toast.error('Não foi possível carregar o feed');
    } finally {
      setLoading(false);
    }
  };

  const loadMore = () => {
    if (!loading && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      fetchPosts(nextPage);
    }
  };

  const handlePostUpdate = (updatedPost: Post) => {
    setPosts(prev => prev.map(p => p.id === updatedPost.id ? updatedPost : p));
  };

  const handleCommentsUpdate = (postId: number, newCount: number) => {
    setPosts(prev => prev.map(p => p.id === postId ? { ...p, comments_count: newCount } : p));
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      const validFiles = files.filter(file => {
        if (file.size <= 5 * 1024 * 1024) return true;
        toast.error(`A imagem ${file.name} excede 5MB`);
        return false;
      });

      if (imageFiles.length + validFiles.length > 5) {
        toast.error('Você pode postar no máximo 5 fotos');
        return;
      }

      if (validFiles.length > 0) {
        setPendingFiles(validFiles);
        setCurrentImageToCrop(URL.createObjectURL(validFiles[0]));
      }
    }
  };

  const onCropComplete = (croppedArea: any, croppedAreaPixels: any) => {
    setCroppedAreaPixels(croppedAreaPixels);
  };

  const handleCropSave = async () => {
    if (!currentImageToCrop || !croppedAreaPixels) return;

    try {
      const croppedImageFile = await getCroppedImg(currentImageToCrop, croppedAreaPixels);
      const newPreview = URL.createObjectURL(croppedImageFile);

      setImageFiles(prev => [...prev, croppedImageFile]);
      setImagePreviews(prev => [...prev, newPreview]);

      // Passar para a próxima imagem pendente, se houver
      const nextPending = pendingFiles.slice(1);
      if (nextPending.length > 0) {
        setPendingFiles(nextPending);
        setCurrentImageToCrop(URL.createObjectURL(nextPending[0]));
        setCrop({ x: 0, y: 0 });
        setZoom(1);
      } else {
        setPendingFiles([]);
        setCurrentImageToCrop(null);
      }
    } catch (e) {
      console.error(e);
      toast.error('Erro ao recortar imagem');
    }
  };

  const cancelCrop = () => {
    // Ignorar a imagem atual e continuar com as restantes
    const nextPending = pendingFiles.slice(1);
    if (nextPending.length > 0) {
      setPendingFiles(nextPending);
      setCurrentImageToCrop(URL.createObjectURL(nextPending[0]));
      setCrop({ x: 0, y: 0 });
      setZoom(1);
    } else {
      setPendingFiles([]);
      setCurrentImageToCrop(null);
    }
  };

  const removeImage = (index: number) => {
    setImageFiles(prev => prev.filter((_, i) => i !== index));
    setImagePreviews(prev => prev.filter((_, i) => i !== index));
  };

  const createPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() && imageFiles.length === 0) {
      toast.error('Adicione uma foto ou escreva algo');
      return;
    }

    setIsPosting(true);
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('description', description);
      imageFiles.forEach(file => {
        formData.append('images', file);
      });

      await axios.post('/api/community/posts', formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });

      toast.success('Postagem criada!');
      setIsNewPostOpen(false);
      setDescription('');
      setImageFiles([]);
      setImagePreviews([]);

      // Recarregar feed silenciosamente (sem o skeleton do loading)
      fetchPosts(1, true);
    } catch (error) {
      console.error('Erro ao criar post:', error);
      toast.error('Erro ao criar postagem');
    } finally {
      setIsPosting(false);
    }
  };

  const confirmDeletePost = async () => {
    if (!postToDelete) return;

    try {
      const token = localStorage.getItem('token');
      await axios.delete(`/api/community/posts/${postToDelete}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setPosts(prev => prev.filter(p => p.id !== postToDelete));
      toast.success("Postagem removida com sucesso!");
    } catch (error) {
      console.error('Erro ao deletar post:', error);
      toast.error('Erro ao remover a postagem');
    } finally {
      setPostToDelete(null);
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-0 sm:p-4">
      {/* Header Integrado e Moderno */}
      <div className="bg-[var(--ad-surface)]/95 backdrop-blur-md border-b border-[var(--ad-border)] flex flex-col sticky top-0 z-30 shadow-sm sm:relative sm:border sm:rounded-lg sm:mb-6 overflow-hidden">
        {/* Linha Superior: Título e Ações */}
        <div className="flex items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-1 sm:gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-[var(--ad-text)] tracking-tight">Comunidade</h1>

            {/* Sino de Notificações */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowNotifications(!showNotifications);
                  if (!showNotifications) markNotificationsRead();
                }}
                className="p-2 text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)] transition-colors relative"
              >
                <Bell size={22} weight="bold" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-3 h-3 bg-red-500 text-white rounded-full border-2 border-[var(--ad-surface)] shadow-sm"></span>
                )}
              </button>

              <AnimatePresence>
                {showNotifications && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                      className="fixed inset-0 z-40 bg-black/5 sm:hidden"
                      onClick={() => setShowNotifications(false)}
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="absolute left-0 mt-2 w-72 sm:w-80 bg-[var(--ad-surface)] rounded-lg shadow-2xl border border-[var(--ad-border)] z-50 overflow-hidden"
                    >
                      <div className="p-4 border-b border-[var(--ad-border)] flex justify-between items-center bg-[var(--ad-surface-alt)]">
                        <h3 className="font-bold text-[var(--ad-text)]">Notificações</h3>
                        <button onClick={() => setShowNotifications(false)} className="text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)]"><X size={16} /></button>
                      </div>
                      <div className="max-h-[400px] overflow-y-auto">
                        {notifications.length === 0 ? (
                          <div className="p-8 text-center text-[var(--ad-text-secondary)] text-sm">Nenhuma notificação por enquanto</div>
                        ) : (
                          notifications.map(n => (
                            <div key={n.id} className={`p-3 flex gap-3 border-b border-[var(--ad-border)] items-start hover:bg-[var(--ad-surface-alt)] transition-colors ${n.is_read ? 'opacity-70' : ''}`}>
                              <div className="w-8 h-8 rounded-md bg-[var(--ad-primary)]/10 text-[var(--ad-primary)] flex items-center justify-center shrink-0">
                                {n.type === 'like' ? <Heart size={14} weight="fill" /> : <MessageCircle size={14} />}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-[var(--ad-text)]">
                                  <span className="font-bold">{n.actor_name}</span> {n.type === 'like' ? 'curtiu seu post' : n.type === 'comment' ? 'comentou no seu post' : 'respondeu seu comentário'}
                                </p>
                                <span className="text-[10px] text-[var(--ad-text-secondary)] font-medium tracking-wide">
                                  {formatDistanceToNow(parseISO(n.created_at), { addSuffix: true, locale: ptBR })}
                                </span>
                              </div>
                              {n.post_image && (
                                <img src={n.post_image} className="w-10 h-10 rounded object-cover border border-[var(--ad-border)]" />
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>

          <button
            onClick={() => setIsNewPostOpen(true)}
            className="group bg-[var(--ad-primary)] text-white rounded-md px-4 py-2 sm:px-6 sm:py-2.5 flex items-center gap-2 hover:bg-[var(--ad-primary-hover)] transition-all shadow-sm active:scale-95"
          >
            <Plus size={18} weight="bold" className="transition-transform group-hover:rotate-90" />
            <span className="text-sm font-bold">Postar</span>
          </button>
        </div>

        {/* Linha Inferior: Segmented Control (Tabs) */}
        <div className="px-4 pb-4 sm:px-6">
          <div className="flex bg-[var(--ad-surface-alt)] p-1 rounded-md w-full sm:w-fit border border-[var(--ad-border)]">
            <button
              onClick={() => setFeedType('feed')}
              className={`flex-1 sm:flex-none sm:px-10 py-2 rounded text-xs sm:text-sm font-bold transition-all ${feedType === 'feed' ? 'bg-[var(--ad-surface)] text-[var(--ad-text)] shadow-sm' : 'text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)]'
                }`}
            >
              Meu Feed
            </button>
            <button
              onClick={() => setFeedType('saved')}
              className={`flex-1 sm:flex-none sm:px-10 py-2 rounded text-xs sm:text-sm font-bold transition-all ${feedType === 'saved' ? 'bg-[var(--ad-surface)] text-[var(--ad-text)] shadow-sm' : 'text-[var(--ad-text-secondary)] hover:text-[var(--ad-text)]'
                }`}
            >
              Salvos
            </button>
          </div>
        </div>
      </div>

      {loading && page === 1 ? (
        <div className="space-y-6">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-[var(--ad-surface)] sm:rounded-lg sm:border border-[var(--ad-border)] p-4 animate-pulse">
              <div className="flex gap-3 mb-4 items-center">
                <div className="w-10 h-10 bg-[var(--ad-surface-alt)] rounded-full"></div>
                <div className="space-y-2">
                  <div className="h-3 w-24 bg-[var(--ad-surface-alt)] rounded"></div>
                  <div className="h-2 w-16 bg-[var(--ad-surface-alt)] rounded"></div>
                </div>
              </div>
              <div className="w-full aspect-square bg-[var(--ad-surface-alt)] sm:rounded-md"></div>
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="text-center py-20 px-4 bg-[var(--ad-surface)] sm:rounded-lg border border-[var(--ad-border)] mt-6">
          <div className="w-20 h-20 bg-[var(--ad-primary)]/10 text-[var(--ad-primary)] rounded-md flex items-center justify-center mx-auto mb-4 border border-[var(--ad-primary)]/20">
            <ImageIcon size={32} />
          </div>
          <h2 className="text-xl font-bold text-[var(--ad-text)] mb-2">
            {feedType === 'feed' ? 'Bem-vindo à Comunidade!' : 'Nenhum post salvo'}
          </h2>
          <p className="text-[var(--ad-text-secondary)] max-w-md mx-auto mb-6">
            {feedType === 'feed'
              ? 'Seja o primeiro a compartilhar uma foto de uma receita deliciosa com outros chefs.'
              : 'Você ainda não salvou nenhuma receita. Quando gostar de algo, clique na bandeirinha para guardar para depois!'}
          </p>
          {feedType === 'feed' && (
            <button
              onClick={() => setIsNewPostOpen(true)}
              className="bg-[var(--ad-primary)] text-white px-6 py-3 rounded-md font-bold hover:bg-[var(--ad-primary-hover)] transition-colors"
            >
              Criar primeira postagem
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-0 sm:space-y-6 flex flex-col items-center">
          {posts.map(post => (
            <div key={post.id} className="w-full max-w-xl">
              <PostCard
                post={post}
                onCommentClick={(p) => {
                  setSelectedPost(p);
                  setIsCommentsOpen(true);
                }}
                onPostUpdate={handlePostUpdate}
                onDeletePost={(id) => setPostToDelete(id)}
              />
            </div>
          ))}

          {hasMore && posts.length > 0 && (
            <div className="py-8 w-full flex justify-center">
              <button
                onClick={loadMore}
                className="bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] font-bold px-6 py-2 rounded-md hover:bg-[var(--ad-surface-alt)] hover:text-[var(--ad-text)] transition-colors shadow-sm"
              >
                Carregar mais
              </button>
            </div>
          )}
        </div>
      )}

      {/* Moda de Criação de Post */}
      <AnimatePresence>
        {isNewPostOpen && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 sm:p-4">
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              className="bg-[var(--ad-surface)] w-full sm:max-w-lg rounded-t-lg sm:rounded-lg shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="flex items-center justify-between p-4 border-b border-[var(--ad-border)]">
                <h2 className="text-lg font-bold text-[var(--ad-text)]">Nova Postagem</h2>
                <button onClick={() => setIsNewPostOpen(false)} className="p-2 text-[var(--ad-text-secondary)] hover:bg-[var(--ad-surface-alt)] rounded-md"><X size={20} /></button>
              </div>

              <form onSubmit={createPost} className="p-4 flex flex-col gap-4 max-h-[80vh] overflow-y-auto">
                <div className="flex gap-3 items-start">
                  <div className="w-10 h-10 rounded-md bg-[var(--ad-primary)] text-white flex items-center justify-center font-bold flex-shrink-0 overflow-hidden">
                    {user?.profile_image_url ? (
                      <img src={user.profile_image_url} alt={user.name} className="w-full h-full object-cover" />
                    ) : (
                      user?.name.substring(0, 2).toUpperCase()
                    )}
                  </div>
                  <textarea
                    placeholder="Compartilhe suas receitas ou dicas..."
                    className="w-full h-24 sm:h-32 resize-none outline-none text-[var(--ad-text)] placeholder-[var(--ad-text-secondary)] pt-2 bg-transparent"
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                  ></textarea>
                </div>

                {/* Preview de Imagens (Carrossel) */}
                <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                  <label className="flex-shrink-0 w-24 h-24 rounded-md border-2 border-dashed border-[var(--ad-border)] flex flex-col items-center justify-center gap-1 cursor-pointer hover:border-[var(--ad-primary)] hover:bg-[var(--ad-primary)]/5 transition-all text-[var(--ad-text-secondary)] hover:text-[var(--ad-primary)]">
                    <Plus size={24} />
                    <span className="text-[10px] font-bold uppercase">Foto</span>
                    <input type="file" className="hidden" accept="image/*" multiple onChange={handleImageChange} />
                  </label>

                  {imagePreviews.map((url, idx) => (
                    <div key={idx} className="relative flex-shrink-0 w-24 h-24">
                      <img src={url} className="w-full h-full object-cover rounded-md border border-[var(--ad-border)]" />
                      <button
                        onClick={() => removeImage(idx)}
                        className="absolute -top-1 -right-1 bg-[var(--ad-surface)] rounded-md p-1 shadow-md text-[var(--ad-text-secondary)] hover:text-red-500 border border-[var(--ad-border)]"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={isPosting || (!description.trim() && imageFiles.length === 0)}
                  className="w-full bg-[var(--ad-primary)] text-white font-bold py-3.5 rounded-md hover:bg-[var(--ad-primary-hover)] transition-colors disabled:opacity-50 mt-2 flex justify-center"
                >
                  {isPosting ? <div className="h-5 w-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : 'Compartilhar'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal de Recorte (Cropper) */}
      <AnimatePresence>
        {currentImageToCrop && (
          <div className="fixed inset-0 bg-black/90 z-[70] flex flex-col items-center justify-center p-4">
            <div className="w-full max-w-lg mb-4 text-center">
              <h3 className="text-white font-bold text-lg">Ajuste a imagem para um formato quadrado (1:1)</h3>
              <p className="text-gray-400 pl-2">Para uma melhor visualização no feed.</p>
            </div>

            <div className="relative w-full max-w-lg aspect-square bg-gray-900 rounded-xl overflow-hidden shadow-2xl">
              <Cropper
                image={currentImageToCrop}
                crop={crop}
                zoom={zoom}
                aspect={1}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
                objectFit="contain"
              />
            </div>

            <div className="w-full max-w-lg mt-6 bg-gray-900 p-4 rounded-xl">
              <div className="flex items-center gap-4 mb-4">
                <span className="text-white font-bold text-sm">Zoom</span>
                <input
                  type="range"
                  value={zoom}
                  min={1}
                  max={3}
                  step={0.1}
                  aria-labelledby="Zoom"
                  onChange={(e) => {
                    setZoom(parseFloat(e.target.value))
                  }}
                  className="w-full accent-rose-500"
                />
              </div>

              <div className="flex justify-end gap-3 mt-4">
                <button
                  type="button"
                  onClick={cancelCrop}
                  className="px-6 py-2.5 bg-gray-800 text-white rounded-xl font-bold hover:bg-gray-700"
                >
                  Cancelar Foto
                </button>
                <button
                  type="button"
                  onClick={handleCropSave}
                  className="px-6 py-2.5 bg-rose-500 text-white rounded-xl font-bold hover:bg-rose-600 flex items-center gap-2"
                >
                  <Check size={18} /> Confirmar Recorte
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal de Comentários */}
      <CommentsModal
        isOpen={isCommentsOpen}
        onClose={() => {
          setIsCommentsOpen(false);
          setSelectedPost(null);
        }}
        post={selectedPost}
        onCommentsUpdate={handleCommentsUpdate}
      />

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {postToDelete && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[var(--ad-surface)] w-full max-w-sm rounded-lg p-6 shadow-2xl flex flex-col items-center text-center"
            >
              <div className="w-16 h-16 bg-red-50 border border-red-100 text-red-500 rounded-md flex items-center justify-center mb-4">
                <X size={32} weight="bold" />
              </div>
              <h3 className="text-xl font-bold text-[var(--ad-text)] mb-2">Apagar Postagem?</h3>
              <p className="text-[var(--ad-text-secondary)] text-sm mb-6">
                Tem certeza que deseja apagar esta postagem permanentemente? Essa ação não pode ser desfeita.
              </p>
              <div className="flex gap-3 w-full">
                <button
                  onClick={() => setPostToDelete(null)}
                  className="flex-1 px-4 py-3 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] text-[var(--ad-text)] font-bold rounded-md hover:bg-[var(--ad-border)] transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmDeletePost}
                  className="flex-1 px-4 py-3 bg-red-500 text-white font-bold rounded-md hover:bg-red-600 transition-colors shadow-sm"
                >
                  Sim, apagar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
