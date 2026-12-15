import { productAvailable } from '../utils/availability';
import React, { createContext, useContext, useState, useEffect } from 'react';

export interface CartItem {
  id: number;
  recipe_name: string;
  is_available?: boolean | number;
  unavailable_reason?: string;
  recipe_id?: number;
  menu_id?: number;
  menu_item_id?: number;
  variation_id?: number;
  price: number;
  quantity: number;
  notes?: string;
  image_url?: string;
}

interface CartContextType {
  items: CartItem[];
  addItem: (item: Omit<CartItem, 'id' | 'quantity'>) => void;
  removeItem: (id: number) => void;
  updateQuantity: (id: number, quantity: number) => void;
  updateNotes: (id: number, notes: string) => void;
  clearCart: () => void;
  total: number;
  itemCount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const savedCart = localStorage.getItem('cart');
      if (savedCart) {
        return JSON.parse(savedCart);
      }
    } catch (e) {
      console.error('Erro ao carregar carrinho:', e);
    }
    return [];
  });

  // Salvar carrinho no localStorage
  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(items));
  }, [items]);

  const addItem = (item: Omit<CartItem, 'id' | 'quantity'>) => {
    if (!productAvailable(item)) return;
    // Para identificar se é exatamente o mesmo item, comparamos o nome da receita E as observações (que vão conter a variação escolhida, se houver)
    const existingIndex = items.findIndex(
      i => i.recipe_name === item.recipe_name && (i.notes || '') === (item.notes || '')
    );

    if (existingIndex >= 0) {
      // Incrementar quantidade do item existente
      const newItems = [...items];
      newItems[existingIndex].quantity += 1;
      setItems(newItems);
    } else {
      // Adicionar novo item
      const newItem: CartItem = {
        ...item,
        id: Date.now(),
        quantity: 1
      };
      setItems([...items, newItem]);
    }
  };

  const removeItem = (id: number) => {
    setItems(items.filter(item => item.id !== id));
  };

  const updateQuantity = (id: number, quantity: number) => {
    if (quantity <= 0) {
      removeItem(id);
      return;
    }
    setItems(items.map(item =>
      item.id === id ? { ...item, quantity } : item
    ));
  };

  const updateNotes = (id: number, notes: string) => {
    setItems(items.map(item =>
      item.id === id ? { ...item, notes } : item
    ));
  };

  const clearCart = () => {
    setItems([]);
  };

  const total = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider value={{
      items,
      addItem,
      removeItem,
      updateQuantity,
      updateNotes,
      clearCart,
      total,
      itemCount
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart deve ser usado dentro de CartProvider');
  }
  return context;
}
