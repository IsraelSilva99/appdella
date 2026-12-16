import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import LoadingSpinner from '../components/LoadingSpinner';
import { Layout, Browser as LayoutTemplate, Plus, FloppyDisk, Eye, Trash, Link as LinkIcon, Check, PencilSimple, X, Sparkle, ArrowUp, ArrowDown, DotsSixVertical, ArrowsClockwise, CaretDown, WarningCircle } from '@phosphor-icons/react';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import ImageUploader from '../components/ImageUploader';
import PageHeader from '../components/ui/PageHeader';
import ProUpgradeModal from '../components/ProUpgradeModal';
import { getApiError, isProPlanError } from '../utils/apiError';
import { technicalPrice } from '../utils/technicalPrice';

interface Recipe {
  id: number;
  name: string;
  description: string;
  unit_cost: number;
  profit_margin_percent: number;
}

interface SizeOption {
  id: string;
  name: string;
  price: number;
}

interface MenuItem {
  recipe_id: number;
  price: number;
  description_override: string;
  image_url?: string;
  variations?: { enabled: boolean; name: string; options: SizeOption[] };
}

interface MenuSection {
  id?: number;
  name: string;
  description?: string;
  items: MenuItem[];
}

interface Menu {
  id?: number;
  title: string;
  description?: string;
  theme_color?: string;
  banner_url?: string;
  contact_phone?: string;
  instagram?: string;
  font_family?: string;
  slug?: string;
  is_active?: boolean;
  sections: MenuSection[];
}

export default function MenuBuilder() {
  const toast = useToast();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [menus, setMenus] = useState<Menu[]>([]);
  const [selectedMenuId, setSelectedMenuId] = useState<number | null>(null);
  const [menu, setMenu] = useState<Menu>({
    title: 'Meu Cardápio',
    description: '',
    theme_color: '#f43f5e',
    banner_url: '',
    contact_phone: '',
    instagram: '',
    font_family: '',
    slug: '',
    is_active: true,
    sections: []
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isPro, setIsPro] = useState<boolean>(true);
  const [draftUserId, setDraftUserId] = useState<string>('anon');
  const [savedDraft, setSavedDraft] = useState<Menu | null>(null);
  const [proModal, setProModal] = useState<{ open: boolean; message?: string }>({ open: false });
  const [userSlug, setUserSlug] = useState<string>('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [editingSlug, setEditingSlug] = useState(false);
  const [newSlug, setNewSlug] = useState('');
  const [savingSlug, setSavingSlug] = useState(false);
  const [sectionToDelete, setSectionToDelete] = useState<number | null>(null);
  const [menuToDelete, setMenuToDelete] = useState<{ id: number; title: string } | null>(null);
  const [showAdvancedMenuFields, setShowAdvancedMenuFields] = useState(false);
  const [expandedSectionIndex, setExpandedSectionIndex] = useState<number | null>(null);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [isCreating, setIsCreating] = useState(false);

  // Refs for scroll-to-step
  const stepRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const scrollToStep = (step: 1 | 2 | 3) => {
    setActiveStep(step);
    setTimeout(() => {
      stepRefs.current[step]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const blankMenu = (): Menu => ({
    title: 'Novo Cardápio',
    description: '',
    theme_color: '#f43f5e',
    banner_url: '',
    contact_phone: '',
    instagram: '',
    font_family: '',
    slug: '',
    is_active: true,
    sections: []
  });

  const sanitizeMenu = (raw: any): Menu => ({
    id: raw.id,
    title: raw.title || 'Meu Cardápio',
    description: raw.description || '',
    theme_color: raw.theme_color || '#f43f5e',
    banner_url: raw.banner_url || '',
    contact_phone: raw.contact_phone || '',
    instagram: raw.instagram || '',
    font_family: raw.font_family || '',
    slug: raw.slug || '',
    is_active: !!raw.is_active,
    sections: (raw.sections || []).map((section: any) => ({
      ...section,
      items: (section.items || []).map((item: any) => {
        let variations = item.variations;
        if (typeof variations === 'string' && variations.trim() !== '') {
          try { variations = JSON.parse(variations); } catch { variations = undefined; }
        }
        return { ...item, variations };
      })
    }))
  });

  const syncMenuState = (menuId: number | null, list: Menu[]) => {
    setMenus(list);
    setSelectedMenuId(menuId);
    setIsCreating(false);
    const selected = menuId ? list.find(m => m.id === menuId) || list[0] : list[0];
    setMenu(selected || blankMenu());
    setShowAdvancedMenuFields(false);
    setExpandedSectionIndex(selected?.sections?.length ? 0 : null);
  };

  useEffect(() => {
    const init = async () => {
      try {
        const [recipesRes, menuRes, userRes, statusRes] = await Promise.all([
          axios.get('/api/recipes'),
          axios.get('/api/menus'),
          axios.get('/api/auth/me'),
          axios.get('/api/users/status').catch(() => ({ data: { is_pro: true } }))
        ]);
        setRecipes(recipesRes.data);
        setIsPro(!!statusRes.data?.is_pro);
        const uid = String(userRes.data?.id || userRes.data?.slug || 'anon');
        setDraftUserId(uid);
        const draftKey = `appdella_menu_draft_${uid}`;
        const menuList = Array.isArray(menuRes.data) ? menuRes.data.map(sanitizeMenu) : [];
        syncMenuState(menuList[0]?.id || null, menuList);
        try {
          const rawDraft = localStorage.getItem(draftKey);
          if (rawDraft) {
            const parsed = sanitizeMenu(JSON.parse(rawDraft));
            setSavedDraft(parsed);
          }
        } catch { /* ignore invalid draft */ }
        if (userRes.data.slug) {
          setUserSlug(userRes.data.slug);
        }
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (!loading && isCreating && !menu.id && draftUserId !== 'anon' && (menu.sections.length > 0 || menu.title.trim() !== 'Novo Cardápio' || menu.description.trim() !== '')) {
      try {
        localStorage.setItem(`appdella_menu_draft_${draftUserId}`, JSON.stringify(menu));
        setSavedDraft(menu);
      } catch {}
    }
  }, [menu, loading, isCreating, draftUserId]);

  const resumeDraft = () => {
    if (!savedDraft) return;
    setMenu(savedDraft);
    setSelectedMenuId(null);
    setIsCreating(true);
    setShowAdvancedMenuFields(false);
    setExpandedSectionIndex(savedDraft.sections?.length ? 0 : null);
    setActiveStep(2);
  };

  const discardDraft = () => {
    try {
      if (draftUserId !== 'anon') {
        localStorage.removeItem(`appdella_menu_draft_${draftUserId}`);
      }
    } catch {}
    setSavedDraft(null);
    if (isCreating) {
      syncMenuState(menus[0]?.id || null, menus);
      setActiveStep(1);
    }
    toast.success('Rascunho descartado.');
  };

  const handleSave = async () => {
    if (!isPro) {
      setProModal({ open: true, message: 'Publicar o Cardápio Digital é exclusivo do Plano Pro. Seu rascunho fica salvo aqui para quando você ativar o Pro!' });
      return;
    }
    setSaving(true);
    try {
      await axios.post('/api/menus', {
        ...menu,
        id: menu.id || selectedMenuId || undefined,
        is_active: menu.is_active,
      });
      try { localStorage.removeItem(`appdella_menu_draft_${draftUserId}`); } catch {}
      setSavedDraft(null);
      toast.success('Alterações publicadas!');
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 4000);
      const res = await axios.get('/api/menus');
      const menuList = Array.isArray(res.data) ? res.data.map(sanitizeMenu) : [];
      // After save, select the newly-created or existing menu by matching id from response
      const savedId = menu.id || selectedMenuId || menuList[0]?.id || null;
      syncMenuState(savedId, menuList);
    } catch (error) {
      const msg = getApiError(error, 'Erro ao publicar cardápio');
      if (isProPlanError(error)) {
        setProModal({ open: true, message: msg });
      }
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMenuClick = (menuId: number, title: string) => {
    setMenuToDelete({ id: menuId, title });
  };

  const confirmDeleteMenu = async () => {
    if (!menuToDelete) return;
    try {
      await axios.delete(`/api/menus/${menuToDelete.id}`);
      toast.success('Cardápio excluído!');
      if (selectedMenuId === menuToDelete.id) {
        setMenu(blankMenu());
        setSelectedMenuId(null);
      }
      const res = await axios.get('/api/menus');
      const menuList = Array.isArray(res.data) ? res.data.map(sanitizeMenu) : [];
      let nextId = null;
      if (menuList.length > 0) {
        nextId = menuList[0].id || null;
      }
      syncMenuState(nextId, menuList);
    } catch {
      toast.error('Erro ao excluir cardápio');
    } finally {
      setMenuToDelete(null);
    }
  };

  const handlePreview = () => {
    if (menu.slug) {
      window.open(`/menu/${menu.slug}`, '_blank');
    } else if (userSlug) {
      window.open(`/menu/${userSlug}`, '_blank');
    }
  };

  const linktreeUrl = userSlug ? `${window.location.origin}/links/${userSlug}` : '';

  const handleOpenLinktree = () => {
    if (userSlug) window.open(`/links/${userSlug}`, '_blank');
  };

  const handleEditSlug = () => {
    setNewSlug(userSlug);
    setEditingSlug(true);
  };

  const handleSaveSlug = async () => {
    if (!newSlug || newSlug === userSlug) {
      setEditingSlug(false);
      return;
    }

    if (newSlug.length < 3) {
      toast.error('Mínimo 3 letras');
      return;
    }

    setSavingSlug(true);
    try {
      await axios.put('/api/users/slug', { slug: newSlug });
      setUserSlug(newSlug);
      setEditingSlug(false);
      toast.success('Endereço atualizado!');
    } catch (error: any) {
      toast.error('Erro ao salvar endereço');
    } finally {
      setSavingSlug(false);
    }
  };

  const createNewMenu = () => {
    const nextMenu = blankMenu();
    setMenu(nextMenu);
    setSelectedMenuId(null);
    setIsCreating(true);
    setShowAdvancedMenuFields(false);
    setExpandedSectionIndex(null);
    setActiveStep(2);
  };

  const selectMenu = (menuId: number) => {
    const selected = menus.find(m => m.id === menuId);
    if (!selected) return;
    setMenu(selected);
    setSelectedMenuId(menuId);
    setIsCreating(false);
    setShowAdvancedMenuFields(false);
    setExpandedSectionIndex(selected.sections.length ? 0 : null);
    setActiveStep(2);
  };

  const toggleActiveMenu = async (menuId: number, nextValue: boolean) => {
    const target = menus.find(m => m.id === menuId);
    if (!target) return;
    const nextMenu = { ...target, is_active: nextValue };
    const nextMenus = menus.map(m => m.id === menuId ? nextMenu : m);
    setMenus(nextMenus);
    if (selectedMenuId === menuId) setMenu(nextMenu);
    try {
      await axios.post('/api/menus', { ...nextMenu, id: menuId });
      toast.success(nextValue ? 'Cardápio ativado' : 'Cardápio desativado');
    } catch {
      toast.error('Erro ao atualizar status');
      const res = await axios.get('/api/menus');
      const menuList = Array.isArray(res.data) ? res.data.map(sanitizeMenu) : [];
      syncMenuState(selectedMenuId, menuList);
    }
  };

  const addSection = () => {
    setActiveStep(3);
    setMenu(prev => {
      const nextSections = [...prev.sections, { name: '', description: '', items: [] }];
      setExpandedSectionIndex(nextSections.length - 1);
      return { ...prev, sections: nextSections };
    });
  };

  const updateSectionField = (index: number, field: 'name' | 'description', value: string) => {
    const newSections = [...menu.sections];
    newSections[index][field] = value;
    setMenu(prev => ({ ...prev, sections: newSections }));
  };

  const confirmDeleteSection = () => {
    if (sectionToDelete !== null) {
      const newSections = menu.sections.filter((_, i) => i !== sectionToDelete);
      setMenu(prev => ({ ...prev, sections: newSections }));
      setExpandedSectionIndex(newSections.length ? Math.min(sectionToDelete, newSections.length - 1) : null);
      setSectionToDelete(null);
      toast.success('Seção removida');
    }
  };

  const addItemToSection = (sectionIndex: number) => {
    if (recipes.length === 0) return toast.warning('Nenhum produto base encontrado');
    const recipe = recipes[0];
    const price = technicalPrice(Number(recipe.unit_cost), Number(recipe.profit_margin_percent), Number((recipe as any).tax_percentage || 0));

    const newSections = [...menu.sections];
    newSections[sectionIndex].items.push({
      recipe_id: recipe.id,
      price: parseFloat(price.toFixed(2)),
      description_override: recipe.description || '',
      variations: { enabled: false, name: 'Escolha a opção', options: [] }
    });
    setMenu(prev => ({ ...prev, sections: newSections }));
  };

  const updateItem = (sectionIndex: number, itemIndex: number, field: keyof MenuItem, value: string | number) => {
    const newSections = [...menu.sections];
    const item = newSections[sectionIndex].items[itemIndex];

    if (field === 'recipe_id') {
      const recipe = recipes.find(r => r.id === Number(value));
      if (recipe) {
        item.recipe_id = recipe.id;
        item.price = parseFloat(technicalPrice(Number(recipe.unit_cost), Number(recipe.profit_margin_percent), Number((recipe as any).tax_percentage || 0)).toFixed(2));
        item.description_override = recipe.description || '';
      }
    } else {
      (item as any)[field] = value;
    }
    setMenu(prev => ({ ...prev, sections: newSections }));
  };

  const removeItem = (sectionIndex: number, itemIndex: number) => {
    const newSections = [...menu.sections];
    newSections[sectionIndex].items = newSections[sectionIndex].items.filter((_, i) => i !== itemIndex);
    setMenu(prev => ({ ...prev, sections: newSections }));
  };

  const toggleVariations = (sIdx: number, iIdx: number) => {
    const newSections = [...menu.sections];
    const item = newSections[sIdx].items[iIdx];

    if (typeof item.variations === 'string') {
      try { item.variations = JSON.parse(item.variations); } catch { item.variations = undefined; }
    }

    if (!item.variations) item.variations = { enabled: false, name: 'Opções', options: [] };
    item.variations.enabled = !item.variations.enabled;
    setMenu(prev => ({ ...prev, sections: newSections }));
  };

  const updateVariationOption = (sIdx: number, iIdx: number, oIdx: number, field: 'name' | 'price', value: string | number) => {
    const newSections = [...menu.sections];
    const opt = newSections[sIdx].items[iIdx].variations?.options[oIdx];
    if (opt) {
      if (field === 'price') opt.price = parseFloat(value as string) || 0;
      else opt.name = value as string;
    }
    setMenu(prev => ({ ...prev, sections: newSections }));
  };

  const addVariationOption = (sIdx: number, iIdx: number) => {
    const newSections = [...menu.sections];
    const item = newSections[sIdx].items[iIdx];
    if (item.variations) {
      item.variations.options.push({ id: Math.random().toString(36).substr(2, 9), name: '', price: item.price });
    }
    setMenu(prev => ({ ...prev, sections: newSections }));
  };

  const removeVariationOption = (sIdx: number, iIdx: number, oIdx: number) => {
    const newSections = [...menu.sections];
    const item = newSections[sIdx].items[iIdx];
    if (item.variations) {
      item.variations.options = item.variations.options.filter((_, idx) => idx !== oIdx);
    }
    setMenu(prev => ({ ...prev, sections: newSections }));
  };

  if (loading) return <LoadingSpinner message="Sua vitrine está quase pronta..." />;

  return (
    <div className="min-h-screen pb-32 sm:pb-40 bg-[var(--ad-surface-alt)]">

      {/* Barra fixa mobile para Salvar Rápido */}
      <div className="fixed bottom-[calc(64px+env(safe-area-inset-bottom))] left-0 right-0 p-4 bg-[var(--ad-surface)]/90 backdrop-blur-md border-t border-[var(--ad-border)] z-40 sm:hidden flex justify-between items-center shadow-sm">
        <div className="flex flex-col">
          <span className="text-xs font-bold text-[var(--ad-text)] truncate max-w-[120px]">{menu.title || 'Cardápio'}</span>
          <span className="text-[10px] text-[var(--ad-text-secondary)] font-medium uppercase tracking-widest">{menu.sections.length} seções</span>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="h-11 px-6 bg-[var(--ad-primary)] text-white rounded-md font-bold text-xs uppercase tracking-widest hover:bg-[var(--ad-primary-hover)] transition-all shadow-sm flex items-center gap-2"
        >
          {saving ? <ArrowsClockwise size={16} className="animate-spin" /> : <FloppyDisk size={16} />}
          <span>{saving ? 'Salvando...' : 'Publicar'}</span>
          {!isPro && <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-white/25 text-white">PRO</span>}
        </button>
      </div>

      <AnimatePresence>
        {showSuccess && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="fixed bottom-[160px] sm:bottom-10 left-1/2 -translate-x-1/2 z-50 px-6 py-4 bg-[var(--ad-surface)] border border-emerald-100 rounded-lg shadow-xl flex items-center gap-4"
          >
            <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-md flex items-center justify-center">
              <Check size={20} />
            </div>
            <span className="text-sm font-bold text-[var(--ad-text)] tracking-tight">Alterações publicadas!</span>
          </motion.div>
        )}
      </AnimatePresence>

      <PageHeader
        title="Meus Cardápios"
        subtitle="Gestor de cardápios públicos sazonais"
        extraActions={
          <>
            {userSlug && (
              <>
                <button
                  onClick={handleOpenLinktree}
                  className="w-full sm:w-auto h-[48px] px-5 bg-purple-50/50 border border-purple-200 text-purple-700 rounded-md hover:bg-purple-100/50 transition-all font-semibold text-sm flex justify-center items-center gap-2 shadow-sm"
                >
                  <Layout size={18} />
                  <span>Linktree</span>
                </button>
                <button
                  onClick={handlePreview}
                  disabled={isCreating && !menu.slug}
                  title={isCreating && !menu.slug ? 'Salve o cardápio primeiro para poder visualizar' : undefined}
                  className="w-full sm:w-auto h-[48px] px-5 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded-md hover:bg-[var(--ad-surface-alt)] transition-all font-semibold text-sm flex justify-center items-center gap-2 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Eye size={18} />
                  <span>Ver Menu</span>
                </button>
              </>
            )}
            <button
              onClick={handleSave}
              disabled={saving}
              className="hidden sm:flex h-[48px] items-center justify-center gap-2 px-5 rounded-md font-semibold transition-all shadow-sm active:scale-[0.98] bg-[var(--ad-primary)] text-white hover:bg-[var(--ad-primary-hover)] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {saving ? <ArrowsClockwise size={18} className="animate-spin" /> : <FloppyDisk size={18} />}
              <span>{saving ? 'Gravando...' : 'Publicar cardápio'}</span>
              {!isPro && <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-white/25 text-white">PRO</span>}
            </button>
          </>
        }
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-6 sm:mt-8 space-y-6 sm:space-y-8">

        {/* Linktree / Raiz da Marca (Header Box) */}
        {userSlug && (
          <div className="bg-[var(--ad-primary)]/5 rounded-lg p-5 sm:p-6 border border-[var(--ad-primary)]/20 shadow-sm relative overflow-hidden">
            <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] tracking-tight mb-1">Seu Linktree (Hub Central)</h2>
            <p className="text-xs sm:text-sm text-[var(--ad-text-secondary)] mb-4 font-medium">Este é o endereço principal da sua marca que guarda todos os seus cardápios. Coloque-o na sua biografia.</p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div onClick={() => { navigator.clipboard.writeText(linktreeUrl); toast.success('Linktree copiado!'); }} className="flex-1 bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md h-12 sm:h-14 flex items-center px-4 cursor-pointer overflow-hidden shadow-sm hover:border-[var(--ad-border-hover)] transition-colors">
                <span className="text-xs sm:text-sm font-mono font-bold text-[var(--ad-primary)] truncate">{linktreeUrl}</span>
              </div>
              <div className="flex gap-2">
                <button onClick={() => { navigator.clipboard.writeText(linktreeUrl); toast.success('Linktree copiado!'); }} className="flex-1 sm:flex-none h-12 sm:h-14 px-6 bg-[var(--ad-primary)] text-white rounded-md font-bold text-xs uppercase tracking-widest hover:bg-[var(--ad-primary-hover)] transition-all shadow-sm">
                  Copiar
                </button>
                <button onClick={handleEditSlug} className="h-12 sm:h-14 w-12 sm:w-14 flex items-center justify-center rounded-md bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] hover:text-[var(--ad-primary)] hover:border-[var(--ad-primary)] shadow-sm transition-colors" title="Mudar meu link root">
                  <PencilSimple size={18} />
                </button>
              </div>
            </div>

            <AnimatePresence>
              {editingSlug && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mt-3 overflow-hidden">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1 bg-[var(--ad-surface)] border border-[var(--ad-primary)] rounded-md px-4 flex items-center h-12 sm:h-14 shadow-sm relative">
                      <span className="text-[10px] sm:text-xs font-black text-[var(--ad-text-secondary)] mr-2 border-r border-[var(--ad-border)] pr-2 whitespace-nowrap opacity-60">appdella.com/links/</span>
                      <input
                        type="text"
                        value={newSlug}
                        onChange={(e) => setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                        className="flex-1 w-full text-sm font-bold text-[var(--ad-text)] bg-transparent outline-none py-2"
                        placeholder="suamarca"
                        autoFocus
                      />
                    </div>
                    <button onClick={handleSaveSlug} disabled={savingSlug} className="flex-1 sm:flex-none h-12 sm:h-14 px-6 bg-[var(--ad-primary)] hover:bg-[var(--ad-primary-hover)] text-white rounded-md font-bold text-xs uppercase tracking-widest shadow-sm transition-all disabled:opacity-50">
                      {savingSlug ? 'Salvando...' : 'Salvar URL'}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Indicador de passo — mobile only */}
        <div className="flex sm:hidden items-center justify-between gap-1 bg-[var(--ad-surface)] rounded-lg p-3 border border-[var(--ad-border)] shadow-sm">
          {([1, 2, 3] as const).map((step) => (
            <button
              key={step}
              onClick={() => scrollToStep(step)}
              className={`flex-1 flex flex-col items-center gap-1 py-2 rounded-md transition-all ${
                activeStep === step ? 'bg-[var(--ad-primary)]/10' : 'hover:bg-[var(--ad-surface-alt)]'
              }`}
            >
              <span className={`w-6 h-6 rounded text-[10px] font-black flex items-center justify-center ${
                activeStep === step ? 'bg-[var(--ad-primary)] text-white' : activeStep > step ? 'bg-emerald-100 text-emerald-700' : 'bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)]'
              }`}>{activeStep > step ? <Check size={12} /> : step}</span>
              <span className={`text-[9px] font-black uppercase tracking-wider leading-tight text-center ${
                activeStep === step ? 'text-[var(--ad-primary)]' : 'text-[var(--ad-text-secondary)]'
              }`}>{step === 1 ? 'Cardápio' : step === 2 ? 'Dados' : 'Seções'}</span>
            </button>
          ))}
        </div>

        {/* Passos — desktop only */}
        <div className="bg-[var(--ad-primary)]/5 border border-[var(--ad-primary)]/20 rounded-lg p-4 sm:p-6 hidden sm:block">
          <h3 className="text-base sm:text-lg font-bold text-[var(--ad-text)] tracking-tight">Passo a passo</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
            {([1, 2, 3] as const).map((step) => (
              <button
                key={step}
                onClick={() => scrollToStep(step)}
                className={`text-left border rounded-md p-3 sm:p-4 transition-all ${activeStep === step ? 'bg-[var(--ad-primary)]/10 border-[var(--ad-primary)]/40 shadow-sm' : 'bg-[var(--ad-surface)] border-[var(--ad-border)] hover:border-[var(--ad-border-hover)]'}`}
              >
                <p className="text-[10px] font-black uppercase tracking-widest text-[var(--ad-primary)]">Passo {step}</p>
                <p className="text-sm font-semibold text-[var(--ad-text)] mt-1">
                  {step === 1 ? 'Escolha ou crie o cardápio' : step === 2 ? 'Ajuste nome e publicação' : 'Monte as seções e publique'}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Passo 1 */}
        <div ref={(el) => { stepRefs.current[1] = el; }} className="bg-[var(--ad-surface)] rounded-lg p-5 sm:p-6 border border-[var(--ad-border)] shadow-sm scroll-mt-4">
          <div className="w-full flex items-center justify-between gap-4 text-left">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] tracking-tight">1. Escolha o cardápio</h2>
            </div>
          </div>

          <div className="overflow-hidden">
            <div className="pt-5 space-y-4">
              <button onClick={createNewMenu} className="h-12 w-full sm:w-auto px-6 bg-[var(--ad-primary)] text-white rounded-md font-bold text-xs uppercase tracking-widest hover:bg-[var(--ad-primary-hover)] transition-all">
                Novo cardápio
              </button>

              {!isPro && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-rose-200 bg-rose-50/70">
                  <div className="flex items-start gap-2.5">
                    <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-rose-600 text-white shrink-0 mt-0.5">PRO</span>
                    <p className="text-xs sm:text-sm text-rose-900 font-medium">
                      No plano Gratuito você monta e vê a prévia do seu cardápio; <strong>publicar o link para clientes é PRO</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setProModal({ open: true, message: 'Publique seu Cardápio Digital com link próprio e receba pedidos no WhatsApp e Pix no Plano Pro!' })}
                    className="px-3.5 py-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0 transition-colors self-start sm:self-auto"
                  >
                    Ver Planos PRO
                  </button>
                </div>
              )}

              {savedDraft && !isCreating && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-amber-300 bg-amber-50">
                  <div className="flex items-start gap-3 min-w-0">
                    <WarningCircle size={20} className="text-amber-600 flex-shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-amber-900 truncate">
                        Rascunho não publicado: {savedDraft.title || 'Novo Cardápio'}
                      </p>
                      <p className="text-xs text-amber-800">
                        {savedDraft.sections.length} seção(ões) · {savedDraft.sections.reduce((acc, s) => acc + (s.items?.length || 0), 0)} item(ns) salvos localmente
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={resumeDraft}
                      className="px-3.5 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
                    >
                      Continuar rascunho
                    </button>
                    <button
                      type="button"
                      onClick={discardDraft}
                      className="px-3 py-2 rounded-md border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 text-xs font-semibold transition-colors"
                    >
                      Descartar
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {menus.length === 0 && !isCreating ? (
                  <div className="col-span-full flex flex-col items-center justify-center py-10 text-center gap-3 border-2 border-dashed border-[var(--ad-border)] rounded-lg bg-[var(--ad-surface-alt)]">
                    <Sparkle size={32} className="text-[var(--ad-text-secondary)]" />
                    <p className="text-sm font-bold text-[var(--ad-text)]">Nenhum cardápio ainda</p>
                    <p className="text-xs text-[var(--ad-text-secondary)]">Clique em "Novo cardápio" para criar o primeiro</p>
                  </div>
                ) : (
                  menus.map((m) => {
                    const isSelected = selectedMenuId === m.id;
                    return (
                    <div
                      key={m.id || m.slug || m.title}
                      className={`text-left p-4 rounded-lg border transition-all ${isSelected ? 'border-[var(--ad-primary)] bg-[var(--ad-primary)]/5 shadow-sm ring-1 ring-[var(--ad-primary)]/20' : 'border-[var(--ad-border)] bg-[var(--ad-surface)] hover:border-[var(--ad-border-hover)]'}`}
                    >
                      <div className="flex items-center gap-3 cursor-pointer" onClick={() => m.id ? selectMenu(m.id) : setMenu(m)}>
                        <div className="w-12 h-12 rounded-md overflow-hidden bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] flex-shrink-0">
                          {m.banner_url ? <img src={m.banner_url} alt={m.title} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-[var(--ad-text-secondary)]"><Sparkle size={18} /></div>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-bold text-[var(--ad-text)] truncate text-sm">{m.title || 'Sem título'}</h3>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-sm ${m.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)] border border-[var(--ad-border)]'}`}>
                              {m.is_active ? 'Ativo' : 'Inativo'}
                            </span>
                            <span className="text-xs text-[var(--ad-text-secondary)] truncate">/{m.slug || 'novo'}</span>
                          </div>
                        </div>
                      </div>
                      {/* Ações rápidas */}
                      {m.id && (
                        <div className="flex items-center justify-end gap-2 mt-3 pt-3 border-t border-[var(--ad-border)]">
                          <button
                            onClick={() => toggleActiveMenu(m.id!, !m.is_active)}
                            className={`h-8 px-3 rounded-md text-[10px] font-bold uppercase flex items-center gap-1.5 transition-all ${m.is_active ? 'bg-[var(--ad-surface-alt)] text-[var(--ad-text-secondary)] hover:bg-[var(--ad-surface)]' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'}`}
                          >
                            <Eye size={12} className={m.is_active ? "opacity-50" : ""} />
                            {m.is_active ? 'Ocultar' : 'Ativar'}
                          </button>
                          <button
                            onClick={() => handleDeleteMenuClick(m.id!, m.title || 'Sem título')}
                            className="h-8 w-8 flex items-center justify-center rounded-md bg-red-50 text-red-500 hover:bg-red-100 transition-all font-bold"
                            title="Excluir Cardápio"
                          >
                            <Trash size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Passo 2 */}
        <div ref={(el) => { stepRefs.current[2] = el; }} className="bg-[var(--ad-surface)] rounded-lg p-5 sm:p-6 border border-[var(--ad-border)] shadow-sm scroll-mt-4">
          <button onClick={() => scrollToStep(2)} className="w-full flex items-center justify-between gap-4 text-left">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] tracking-tight">2. Dados do Cardápio</h2>
            </div>
            <CaretDown size={20} className={`text-[var(--ad-text-secondary)] transition-transform ${activeStep === 2 ? 'rotate-180' : ''}`} />
          </button>

          <AnimatePresence initial={false}>
            {activeStep === 2 && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="pt-5 space-y-6">

                  {/* Banner de novo cardápio não salvo */}
                  {isCreating && (
                    <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-md p-3">
                      <WarningCircle size={16} className="text-amber-500 mt-0.5 flex-shrink-0" />
                      <p className="text-xs font-semibold text-amber-700">
                        Novo cardápio <span className="font-black">ainda não salvo</span>. Preencha os dados e clique em Publicar para salvar.
                      </p>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-4 flex-wrap bg-[var(--ad-surface-alt)] p-3 rounded-md border border-[var(--ad-border)]">
                    <label className="flex items-center gap-3 text-sm font-bold text-[var(--ad-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!menu.is_active}
                        onChange={(e) => setMenu(prev => ({ ...prev, is_active: e.target.checked }))}
                        className="w-5 h-5 rounded text-[var(--ad-primary)] border-[var(--ad-border)] focus:ring-[var(--ad-primary)]"
                      />
                      Cardápio visível ao público
                    </label>
                    <button
                      onClick={() => setShowAdvancedMenuFields(prev => !prev)}
                      className="text-[10px] font-black uppercase tracking-widest text-[var(--ad-text-secondary)] hover:text-[var(--ad-primary)] transition-all"
                    >
                      {showAdvancedMenuFields ? 'Ocultar Cores' : 'Mudar Cor'}
                    </button>
                  </div>

                  <div className="flex flex-col md:flex-row gap-6 items-start">
                    <ImageUploader
                      currentImage={menu.banner_url}
                      onUploadComplete={(url) => setMenu(prev => ({ ...prev, banner_url: url }))}
                      variant="compact"
                      cropShape="round"
                      className="w-full md:w-[220px]"
                      label="Logo/Ícone"
                    />

                    <div className="flex-1 w-full space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-[var(--ad-text-secondary)]">Nome do Cardápio</label>
                        <input
                          type="text"
                          value={menu.title}
                          onChange={(e) => setMenu(prev => ({ ...prev, title: e.target.value }))}
                          className="w-full h-12 px-4 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] font-bold text-[var(--ad-text)] focus:border-[var(--ad-primary)] outline-none transition-all shadow-sm"
                          placeholder="Ex: Páscoa 2026"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-[var(--ad-text-secondary)]">Descrição curta</label>
                        <textarea
                          value={menu.description || ''}
                          onChange={(e) => setMenu(prev => ({ ...prev, description: e.target.value }))}
                          rows={2}
                          className="w-full p-4 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] text-sm font-medium text-[var(--ad-text)] focus:border-[var(--ad-primary)] outline-none transition-all resize-none shadow-sm"
                          placeholder="Ex: Encomendas limitadas..."
                        />
                      </div>

                      <AnimatePresence>
                        {showAdvancedMenuFields && (
                          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                            <div className="space-y-1.5 pt-2">
                              <label className="text-xs font-bold text-[var(--ad-text-secondary)]">Cor do Tema</label>
                              <div className="flex gap-2 items-center">
                                <input
                                  type="color"
                                  value={menu.theme_color || '#F772A3'}
                                  onChange={(e) => setMenu(prev => ({ ...prev, theme_color: e.target.value }))}
                                  className="w-12 h-12 rounded-md border-0 cursor-pointer p-0 overflow-hidden bg-transparent"
                                />
                                <span className="text-sm text-[var(--ad-text-secondary)] font-mono">{menu.theme_color || '#F772A3'}</span>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Links */}
        {activeStep === 2 && menu.slug && (
          <div className="space-y-4">
            {/* Link do Cardápio Atual */}
            <div className="bg-indigo-50 rounded-2xl p-5 border border-indigo-100 shadow-sm relative overflow-hidden">
              <h2 className="text-base font-bold text-slate-900 tracking-tight mb-3 flex items-center gap-2">
                Link Restrito deste Cardápio
              </h2>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex-1 bg-white border border-indigo-200 rounded-xl h-12 flex items-center px-4 text-xs font-mono font-bold text-indigo-600 truncate shadow-sm">
                  {window.location.origin}/menu/{menu.slug}
                </div>
                <button onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/menu/${menu.slug}`); toast.success('Link copiado!'); }} className="h-12 px-6 bg-indigo-500 text-white rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-indigo-600 transition-all shadow-sm">
                  Copiar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Passo 3 */}
        <div ref={(el) => { stepRefs.current[3] = el; }} className="bg-[var(--ad-surface)] rounded-lg p-5 sm:p-6 border border-[var(--ad-border)] shadow-sm scroll-mt-4">
          <button onClick={() => scrollToStep(3)} className="w-full flex items-center justify-between gap-4 text-left">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--ad-text)] tracking-tight">3. Seções e Produtos</h2>
            </div>
            <CaretDown size={20} className={`text-[var(--ad-text-secondary)] transition-transform ${activeStep === 3 ? 'rotate-180' : ''}`} />
          </button>

          <AnimatePresence initial={false}>
            {activeStep === 3 && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <div className="pt-5 space-y-4">
                  {menu.sections.map((section, sIdx) => {
                    const isExpanded = expandedSectionIndex === sIdx;

                    return (
                      <div key={sIdx} className="bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] shadow-sm overflow-hidden">
                        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="flex-1 space-y-2 w-full">
                            <input
                              type="text"
                              value={section.name}
                              onChange={(e) => updateSectionField(sIdx, 'name', e.target.value)}
                              className="w-full bg-transparent text-lg font-bold text-[var(--ad-text)] border-none focus:ring-0 p-0 placeholder-[var(--ad-text-secondary)] opacity-80 tracking-tight"
                              placeholder="Nome da categoria (Ex: Páscoa, Bebidas)"
                            />
                            <input
                              type="text"
                              value={section.description || ''}
                              onChange={(e) => updateSectionField(sIdx, 'description', e.target.value)}
                              className="w-full bg-transparent text-xs text-[var(--ad-text-secondary)] font-medium border-none focus:ring-0 p-0 placeholder-[var(--ad-border-hover)]"
                              placeholder="Descrição opcional da seção"
                            />
                          </div>

                          <div className="flex items-center gap-2 w-full sm:w-auto">
                            <button
                              onClick={() => setExpandedSectionIndex(isExpanded ? null : sIdx)}
                              className="flex-1 sm:flex-none h-11 px-4 rounded-md border border-[var(--ad-border)] text-xs font-bold text-[var(--ad-text-secondary)] bg-[var(--ad-surface-alt)] hover:bg-[var(--ad-surface)] transition-all flex items-center justify-center gap-2"
                            >
                              {isExpanded ? 'Ocultar itens' : `Ver ${section.items.length} itens`}
                            </button>
                            <button
                              onClick={() => setSectionToDelete(sIdx)}
                              className="w-11 h-11 flex items-center justify-center bg-[var(--ad-surface)] border border-red-200 text-red-500 hover:bg-red-50 rounded-md transition-all shrink-0"
                            >
                              <Trash size={18} />
                            </button>
                          </div>
                        </div>

                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                              <div className="px-3 pb-3 sm:px-5 sm:pb-5 space-y-3 pt-2 border-t border-[var(--ad-border)] bg-[var(--ad-surface-alt)]">
                                <AnimatePresence>
                                  {section.items.map((item, iIdx) => (
                                    <motion.div
                                      key={iIdx}
                                      initial={{ opacity: 0, y: 10 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      exit={{ opacity: 0, scale: 0.98 }}
                                      className="flex flex-col gap-4 bg-[var(--ad-surface)] border border-[var(--ad-border)] rounded-md p-4 shadow-sm relative"
                                    >
                                      {/* Fechar Item Mobile */}
                                      <button
                                        onClick={() => removeItem(sIdx, iIdx)}
                                        className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center bg-red-50 text-red-500 rounded-full sm:hidden z-10"
                                      >
                                        <X size={14} />
                                      </button>

                                      <div className="flex flex-col sm:flex-row gap-4">
                                        <div className="w-full sm:w-32 shrink-0 h-32 sm:h-auto">
                                          <ImageUploader
                                            currentImage={item.image_url}
                                            onUploadComplete={(url) => updateItem(sIdx, iIdx, 'image_url', url)}
                                            variant="compact"
                                            className="h-full w-full rounded-md object-cover"
                                          />
                                        </div>

                                        <div className="flex-1 space-y-3">
                                          <div className="flex justify-between items-start gap-4">
                                            <div className="flex-1 space-y-1">
                                              <label className="text-[10px] font-bold text-[var(--ad-text-secondary)] uppercase tracking-widest">Produto (Estoque)</label>
                                              <select
                                                value={item.recipe_id}
                                                onChange={(e) => updateItem(sIdx, iIdx, 'recipe_id', e.target.value)}
                                                className="w-full h-11 px-3 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface-alt)] font-bold text-[var(--ad-text)] text-sm focus:border-[var(--ad-primary)] outline-none"
                                              >
                                                {recipes.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                                              </select>
                                            </div>

                                            {/* Fechar Item Desktop */}
                                            <button
                                              onClick={() => removeItem(sIdx, iIdx)}
                                              className="hidden sm:flex mt-6 w-9 h-9 items-center justify-center text-[var(--ad-text-secondary)] hover:text-red-500 hover:bg-red-50 rounded-md transition-all"
                                            >
                                              <X size={18} />
                                            </button>
                                          </div>

                                          <div className="space-y-1">
                                            <label className="text-[10px] font-bold text-[var(--ad-text-secondary)] uppercase tracking-widest">Preço Padrão</label>
                                            <div className="relative">
                                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--ad-text-secondary)]">R$</span>
                                              <input
                                                type="number"
                                                step="0.01"
                                                value={item.price}
                                                onChange={(e) => updateItem(sIdx, iIdx, 'price', e.target.value)}
                                                className="w-full sm:w-40 h-11 pl-10 pr-3 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] font-bold text-[var(--ad-text)] text-sm focus:border-[var(--ad-primary)] outline-none shadow-sm"
                                              />
                                            </div>
                                          </div>

                                          <div className="space-y-1">
                                            <textarea
                                              value={item.description_override}
                                              onChange={(e) => updateItem(sIdx, iIdx, 'description_override', e.target.value)}
                                              rows={2}
                                              className="w-full p-3 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] rounded-md text-sm font-medium text-[var(--ad-text)] focus:border-[var(--ad-primary)] focus:bg-[var(--ad-surface)] outline-none transition-all resize-none placeholder-[var(--ad-text-secondary)]"
                                              placeholder="Descrição para a vitrine (Opcional)"
                                            />
                                          </div>
                                        </div>
                                      </div>

                                      {/* Bloco de Variações Refatorado para Mobile */}
                                      <div className="mt-2 border-t border-[var(--ad-border)] pt-3">
                                        <label className="flex items-center gap-3 cursor-pointer p-2 -ml-2 rounded-md hover:bg-[var(--ad-surface-alt)] w-fit">
                                          <input
                                            type="checkbox"
                                            checked={item.variations?.enabled || false}
                                            onChange={() => toggleVariations(sIdx, iIdx)}
                                            className="w-4 h-4 rounded text-[var(--ad-primary)] border-[var(--ad-border)] focus:ring-[var(--ad-primary)]"
                                          />
                                          <span className="text-xs font-bold text-[var(--ad-text)]">Adicionar Variações (Tamanhos/Opções)</span>
                                        </label>

                                        <AnimatePresence>
                                          {item.variations?.enabled && (
                                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mt-3 space-y-3">
                                              <input
                                                type="text"
                                                value={item.variations.name}
                                                onChange={(e) => {
                                                  const newSections = [...menu.sections];
                                                  if (newSections[sIdx].items[iIdx].variations) {
                                                    newSections[sIdx].items[iIdx].variations!.name = e.target.value;
                                                    setMenu({ ...menu, sections: newSections });
                                                  }
                                                }}
                                                placeholder="Nome do grupo (Ex: Escolha o tamanho)"
                                                className="w-full h-11 px-3 rounded-md border border-[var(--ad-border)] bg-[var(--ad-surface)] text-sm font-bold focus:border-[var(--ad-primary)] outline-none"
                                              />

                                              <div className="space-y-2">
                                                {item.variations.options.map((opt, oIdx) => (
                                                  <div key={opt.id} className="flex flex-col sm:flex-row gap-2 bg-[var(--ad-surface-alt)] p-2 rounded-md border border-[var(--ad-border)]">
                                                    <input
                                                      type="text"
                                                      value={opt.name}
                                                      onChange={(e) => updateVariationOption(sIdx, iIdx, oIdx, 'name', e.target.value)}
                                                      placeholder="Ex: 500g"
                                                      className="w-full sm:flex-1 h-11 px-3 rounded-md border border-[var(--ad-border)] text-sm focus:border-[var(--ad-primary)] outline-none bg-[var(--ad-surface)]"
                                                    />
                                                    <div className="flex gap-2 w-full sm:w-auto">
                                                      <div className="relative flex-1 sm:w-32">
                                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--ad-text-secondary)]">R$</span>
                                                        <input
                                                          type="number"
                                                          step="0.01"
                                                          value={opt.price}
                                                          onChange={(e) => updateVariationOption(sIdx, iIdx, oIdx, 'price', e.target.value)}
                                                          className="w-full h-11 pl-9 pr-2 rounded-md border border-[var(--ad-border)] font-bold text-[var(--ad-text)] text-sm focus:border-[var(--ad-primary)] outline-none bg-[var(--ad-surface)]"
                                                        />
                                                      </div>
                                                      <button onClick={() => removeVariationOption(sIdx, iIdx, oIdx)} className="w-11 h-11 flex items-center justify-center bg-[var(--ad-surface)] border border-red-200 text-red-500 hover:bg-red-50 rounded-md shrink-0">
                                                        <X size={16} />
                                                      </button>
                                                    </div>
                                                  </div>
                                                ))}
                                              </div>

                                              <button onClick={() => addVariationOption(sIdx, iIdx)} className="h-10 px-4 rounded-md border border-dashed border-[var(--ad-primary)] text-xs font-bold text-[var(--ad-primary)] hover:bg-[var(--ad-primary)]/10 w-full sm:w-auto flex items-center justify-center gap-2">
                                                <Plus size={14} /> Nova Opção
                                              </button>
                                            </motion.div>
                                          )}
                                        </AnimatePresence>
                                      </div>
                                    </motion.div>
                                  ))}
                                </AnimatePresence>

                                <button
                                  onClick={() => addItemToSection(sIdx)}
                                  className="w-full h-14 border-2 border-dashed border-[var(--ad-border)] bg-[var(--ad-surface)] rounded-md flex items-center justify-center gap-2 text-[var(--ad-text-secondary)] font-bold text-xs hover:border-[var(--ad-primary)] hover:text-[var(--ad-primary)] transition-all shadow-sm"
                                >
                                  <Plus size={16} /> Adicionar Produto nesta Seção
                                </button>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}

                  <button onClick={addSection} className="w-full h-14 bg-[var(--ad-surface)] border border-[var(--ad-border)] text-[var(--ad-text-secondary)] rounded-md shadow-sm flex items-center justify-center gap-2 hover:border-[var(--ad-primary)] hover:text-[var(--ad-primary)] transition-all">
                    <LayoutTemplate size={18} />
                    <span className="text-sm font-bold tracking-tight">Criar Nova Seção</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Modal Exclusão */}
      <AnimatePresence>
        {sectionToDelete !== null && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSectionToDelete(null)} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="relative w-full max-w-sm bg-[var(--ad-surface)] rounded-lg p-6 shadow-2xl text-center space-y-6">
              <div className="mx-auto w-14 h-14 bg-red-50 text-red-500 rounded-md flex items-center justify-center border border-red-100">
                <Trash size={24} />
              </div>
              <div>
                <h3 className="text-lg font-black text-[var(--ad-text)]">Excluir Seção?</h3>
                <p className="text-sm text-[var(--ad-text-secondary)] mt-2">
                  Você vai remover <span className="font-bold text-red-500">"{menu.sections[sectionToDelete].name}"</span> e todos os produtos dela.
                </p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setSectionToDelete(null)} className="flex-1 h-12 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] text-[var(--ad-text)] font-bold rounded-md hover:bg-[var(--ad-border)]">Cancelar</button>
                <button onClick={confirmDeleteSection} className="flex-1 h-12 bg-red-500 text-white font-bold rounded-md hover:bg-red-600">Excluir</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Exclusão de Cardápio */}
      <AnimatePresence>
        {menuToDelete !== null && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenuToDelete(null)} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="relative w-full max-w-sm bg-[var(--ad-surface)] rounded-lg p-6 shadow-2xl text-center space-y-6">
              <div className="mx-auto w-14 h-14 bg-red-50 text-red-500 rounded-md flex items-center justify-center border border-red-100">
                <Trash size={24} />
              </div>
              <div>
                <h3 className="text-lg font-black text-[var(--ad-text)]">Excluir Cardápio?</h3>
                <p className="text-sm text-[var(--ad-text-secondary)] mt-2">
                  Você vai remover completamente o cardápio <span className="font-bold text-red-500">"{menuToDelete.title}"</span>. E todos os seus links deixarão de funcionar.
                </p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setMenuToDelete(null)} className="flex-1 h-12 bg-[var(--ad-surface-alt)] border border-[var(--ad-border)] text-[var(--ad-text)] font-bold rounded-md hover:bg-[var(--ad-border)]">Cancelar</button>
                <button onClick={confirmDeleteMenu} className="flex-1 h-12 bg-red-500 text-white font-bold rounded-md hover:bg-red-600 flex justify-center items-center gap-2">
                  <Trash size={18} />
                  Excluir
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ProUpgradeModal
        isOpen={proModal.open}
        onClose={() => setProModal({ open: false })}
        message={proModal.message}
      />
    </div>
  );
}