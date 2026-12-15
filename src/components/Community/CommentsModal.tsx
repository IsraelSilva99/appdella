import React, { useState, useEffect, useRef } from 'react';
import { X, Send, MessageCircle, Heart, Search, Image as ImageIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import axios from 'axios';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { clsx } from 'clsx';
import type { Post } from './PostCard';

interface CommentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  post: Post | null;
  onCommentsUpdate?: (postId: number, newCount: number) => void;
}

interface Comment {
  id: number;
  comment_text: string;
  created_at: string;
  author_name: string;
  author_id: number;
  parent_id: number | null;
  gif_url: string | null;
  is_liked: boolean;
  likes_count: number;
  author_image?: string | null;
}

export default function CommentsModal({ isOpen, onClose, post, onCommentsUpdate }: CommentsModalProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [replyingTo, setReplyingTo] = useState<Comment | null>(null);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [isLiking, setIsLiking] = useState<number[]>([]);
  const commentsEndRef = useRef<HTMLDivElement>(null);
  const toast = useToast();

  const GIPHY_API_KEY = (import.meta as any).env.VITE_GIPHY_API_KEY;
  const [trendingGifs, setTrendingGifs] = useState<any[]>([]);
  const [gifSearchQuery, setGifSearchQuery] = useState('');

  // Fetch Giphy
  useEffect(() => {
    if (showGifPicker && trendingGifs.length === 0) {
      fetchGifs();
    }
  }, [showGifPicker]);

  const fetchGifs = async (query = '') => {
    try {
      const endpoint = query
        ? `https://api.giphy.com/v1/gifs/search?api_key=${GIPHY_API_KEY}&q=${encodeURIComponent(query)}&limit=10`
        : `https://api.giphy.com/v1/gifs/trending?api_key=${GIPHY_API_KEY}&limit=10`;

      const res = await axios.get(endpoint);
      setTrendingGifs(res.data.data);
    } catch (err) {
      console.error('Error fetching gifs:', err);
    }
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (showGifPicker) fetchGifs(gifSearchQuery);
    }, 500);
    return () => clearTimeout(delayDebounceFn);
  }, [gifSearchQuery]);

  useEffect(() => {
    if (isOpen && post) {
      fetchComments();
    } else {
      setComments([]);
      setNewComment('');
      setReplyingTo(null);
      setShowGifPicker(false);
    }
  }, [isOpen, post]);

  useEffect(() => {
    // Scroll to bottom when comments changes
    if (commentsEndRef.current) {
      commentsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [comments]);

  const fetchComments = async () => {
    if (!post) return;
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`/api/community/posts/${post.id}/comments`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setComments(res.data);
    } catch (error) {
      console.error('Erro ao buscar comentários:', error);
      toast.error('Erro ao carregar comentários');
    } finally {
      setLoading(false);
    }
  };

  const handlePostComment = async (e?: React.FormEvent, selectedGif?: string) => {
    if (e) e.preventDefault();
    const text = newComment.trim();

    if ((!text && !selectedGif) || !post || posting) return;

    setPosting(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.post(
        `/api/community/posts/${post.id}/comments`,
        {
          text,
          parent_id: replyingTo?.id || null,
          gif_url: selectedGif || null
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setComments(prev => [...prev, res.data]);
      setNewComment('');
      setReplyingTo(null);
      setShowGifPicker(false);

      if (onCommentsUpdate) {
        onCommentsUpdate(post.id, comments.length + 1);
      }
    } catch (error) {
      console.error('Erro ao postar comentário:', error);
      toast.error('Erro ao enviar comentário');
    } finally {
      setPosting(false);
    }
  };

  const handleLikeComment = async (commentId: number) => {
    if (isLiking.includes(commentId)) return;
    setIsLiking(prev => [...prev, commentId]);

    // Optimistic UI update
    setComments(prev => prev.map(c => {
      if (c.id === commentId) {
        return {
          ...c,
          is_liked: !c.is_liked,
          likes_count: c.is_liked ? c.likes_count - 1 : c.likes_count + 1
        };
      }
      return c;
    }));

    try {
      const token = localStorage.getItem('token');
      await axios.post(`/api/community/comments/${commentId}/like`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      toast.error('Erro ao curtir comentário');
      // Revert in case of failure
      fetchComments();
    } finally {
      setIsLiking(prev => prev.filter(id => id !== commentId));
    }
  };

  const getInitials = (name: string) => {
    if (!name) return '??';
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  };

  const topLevelComments = comments.filter(c => !c.parent_id);
  const getReplies = (parentId: number) => comments.filter(c => c.parent_id === parentId);

  // Função auxiliar para lidar com datas e timezone com segurança
  const getRelativeTime = (dateString: string) => {
    try {
      const isUTC = dateString.endsWith('Z');
      const date = new Date(isUTC ? dateString : dateString + 'Z');

      const now = new Date();
      const diffInSeconds = (now.getTime() - date.getTime()) / 1000;

      if (diffInSeconds < 0 && diffInSeconds > -14400) {
        return 'agora mesmo';
      }

      if (diffInSeconds >= 0 && diffInSeconds < 60) {
        return 'agora mesmo';
      }

      return formatDistanceToNow(date, { addSuffix: true, locale: ptBR });
    } catch (e) {
      return 'recentemente';
    }
  };

  // Componente interno para renderizar um comentário
  const CommentItem = ({ comment, isReply = false }: { comment: Comment, isReply?: boolean }) => (
    <div className={`flex gap-3 ${isReply ? 'ml-9 sm:ml-12 mt-3' : 'mt-5'}`}>
      <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gray-200 text-gray-600 font-bold flex items-center justify-center flex-shrink-0 text-xs overflow-hidden">
        {comment.author_image ? (
          <img src={comment.author_image} alt={comment.author_name} className="w-full h-full object-cover" />
        ) : (
          getInitials(comment.author_name)
        )}
      </div>
      <div className="flex-1 min-w-0">
        <span className="font-bold text-gray-900 text-sm mr-2">{comment.author_name}</span>
        {comment.comment_text && (
          <span className="text-sm text-gray-800 break-words">{comment.comment_text}</span>
        )}
        {comment.gif_url && (
          <div className="mt-2 rounded-xl overflow-hidden max-w-[200px] border border-gray-100 shadow-sm">
            <img src={comment.gif_url} alt="GIF" className="w-full h-auto object-cover" />
          </div>
        )}
        <div className="flex items-center gap-4 mt-1.5">
          <span className="text-xs text-gray-400">
            {getRelativeTime(comment.created_at)}
          </span>
          <button
            onClick={() => handleLikeComment(comment.id)}
            className={`text-xs font-semibold flex items-center gap-1 transition-colors ${comment.is_liked ? 'text-rose-500' : 'text-gray-500 hover:text-gray-700'}`}
          >
            <Heart size={12} fill={comment.is_liked ? 'currentColor' : 'none'} strokeWidth={comment.is_liked ? 0 : 2} />
            {comment.likes_count > 0 ? `${comment.likes_count} curtidas` : 'Curtir'}
          </button>
          {!isReply && (
            <button
              onClick={() => setReplyingTo(comment)}
              className="text-xs font-semibold text-gray-500 hover:text-gray-700 transition-colors"
            >
              Responder
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (!isOpen || !post) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center">
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="bg-white w-full sm:w-[500px] h-[85vh] sm:h-[600px] sm:max-h-[90vh] sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl relative"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-white z-10">
            <h2 className="text-lg font-bold text-gray-900 text-center flex-1">Comentários</h2>
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors absolute right-4"
            >
              <X size={24} />
            </button>
          </div>

          {/* Comentários List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-5 bg-gray-50/50">
            {/* Contexto do autor primeiro */}
            <div className="flex gap-3 pb-4 border-b border-gray-100">
              <div className="w-10 h-10 rounded-full bg-rose-500 text-white font-bold flex items-center justify-center flex-shrink-0 text-sm overflow-hidden">
                {post.author_image ? (
                  <img src={post.author_image} alt={post.author_name} className="w-full h-full object-cover" />
                ) : (
                  getInitials(post.author_name)
                )}
              </div>
              <div>
                <span className="font-bold text-gray-900 text-sm mr-2">{post.author_name}</span>
                <span className="text-sm text-gray-800">{post.description}</span>
                <p className="text-xs text-gray-400 mt-1">
                  {formatDistanceToNow(parseISO(post.created_at), { addSuffix: true, locale: ptBR })}
                </p>
              </div>
            </div>

            {loading ? (
              <div className="flex justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-500"></div>
              </div>
            ) : comments.length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                <MessageCircle size={48} strokeWidth={1} className="mx-auto mb-3 opacity-20" />
                <p>Nenhum comentário ainda.</p>
                <p className="text-sm">Seja o primeiro a comentar!</p>
              </div>
            ) : (
              topLevelComments.map((comment) => (
                <div key={comment.id}>
                  <CommentItem comment={comment} />
                  {getReplies(comment.id).map(reply => (
                    <CommentItem key={reply.id} comment={reply} isReply />
                  ))}
                </div>
              ))
            )}
            <div ref={commentsEndRef} />
          </div>

          {/* Form and Overlays */}
          <div className="relative border-t border-gray-100 bg-white">

            {/* Replying To Indicator */}
            <AnimatePresence>
              {replyingTo && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
                  className="px-4 py-2 bg-gray-50 text-xs text-gray-600 flex justify-between items-center border-b border-gray-100"
                >
                  <span>Respondendo a <span className="font-bold">{replyingTo.author_name}</span></span>
                  <button onClick={() => setReplyingTo(null)} className="p-1 hover:bg-gray-200 rounded-full transition-colors"><X size={14} /></button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Gif Picker Dropdown */}
            <AnimatePresence>
              {showGifPicker && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
                  className="absolute bottom-full left-0 w-full bg-white p-3 shadow-[0_-10px_20px_-10px_rgba(0,0,0,0.1)] border-t border-gray-100 z-30"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Escolha um GIF</span>
                    <button onClick={() => setShowGifPicker(false)} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
                  </div>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      className="w-full bg-gray-100 rounded-lg px-3 py-1.5 text-xs outline-none focus:ring-1 focus:ring-rose-500"
                      placeholder="Pesquisar GIFs..."
                      value={gifSearchQuery}
                      onChange={(e) => setGifSearchQuery(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar">
                    {trendingGifs.map((gif: any) => (
                      <img
                        key={gif.id}
                        src={gif.images.fixed_height_small.url}
                        onClick={(e) => {
                          e.preventDefault();
                          handlePostComment(undefined, gif.images.fixed_height.url);
                        }}
                        className="h-16 w-auto rounded-lg cursor-pointer hover:scale-105 transition-transform flex-shrink-0 border border-gray-100"
                        alt="GIF option"
                      />
                    ))}
                    {trendingGifs.length === 0 && (
                      <div className="text-xs text-gray-500 py-4 text-center w-full">Carregando GIFs...</div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handlePostComment} className="flex items-center gap-2 p-3 sm:p-4 bg-white relative z-40">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setShowGifPicker(!showGifPicker);
                }}
                className={`p-2 rounded-full transition-colors ${showGifPicker ? 'bg-rose-50 text-rose-500' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'}`}
                title="Adicionar GIF"
              >
                <div className="font-black text-[10px] tracking-tighter border-2 border-current rounded break-words px-1 leading-none py-0.5">GIF</div>
              </button>

              <input
                type="text"
                placeholder="Adicione um comentário..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                className="w-full bg-gray-100 rounded-full px-5 py-3 pr-12 text-sm outline-none focus:ring-2 focus:ring-rose-500/20 focus:bg-white transition-all border border-transparent focus:border-rose-100"
                maxLength={500}
                disabled={posting}
              />

              <button
                type="submit"
                disabled={!newComment.trim() || posting}
                className="absolute right-5 p-2 text-rose-500 hover:text-rose-600 hover:bg-rose-50 rounded-full transition-colors disabled:opacity-50 disabled:hover:bg-transparent"
              >
                {posting ? (
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-rose-500"></div>
                ) : (
                  <Send size={20} className="ml-1" />
                )}
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
