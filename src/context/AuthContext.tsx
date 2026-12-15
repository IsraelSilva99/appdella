import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import axios from 'axios';
import { normalizeUserSubscription } from '../utils/subscription';

interface User {
  id: number;
  name: string;
  email: string;
  profile_image_url?: string;
  is_pro?: boolean;
  is_admin?: boolean;
  pro_expires_at?: string;
  pro_status?: 'free' | 'active' | 'expired';
  has_seen_tour?: boolean;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (token: string, user: User) => void;
  logout: () => void;
  refreshUser: () => Promise<User | null>;
  isAuthenticated: boolean;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const savedUser = localStorage.getItem('user');
    return savedUser ? normalizeUserSubscription(JSON.parse(savedUser)) : null;
  });
  const [token, setToken] = useState<string | null>(() => {
    const savedToken = localStorage.getItem('token');
    if (savedToken) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
    }
    return savedToken;
  });
  // isLoading only true if we have a token but no user data yet
  const [isLoading, setIsLoading] = useState(() => !localStorage.getItem('user') && !!localStorage.getItem('token'));

  useEffect(() => {
    const initAuth = async () => {
      // Se já temos token, o header já foi setado no useState acima
      if (token) {
        try {
          const res = await axios.get('/api/auth/me');
          const normalizedUser = normalizeUserSubscription(res.data);
          setUser(normalizedUser);
          localStorage.setItem('user', JSON.stringify(normalizedUser));
        } catch (error) {
          logout();
        }
      } else {
        setIsLoading(false);
      }
      setIsLoading(false);
    };

    initAuth();
  }, [token]);

  const login = (newToken: string, newUser: User) => {
    const normalizedUser = normalizeUserSubscription(newUser);
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(normalizedUser));
    setToken(newToken);
    setUser(normalizedUser);
    axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
    delete axios.defaults.headers.common['Authorization'];
  };

  const refreshUser = async (): Promise<User | null> => {
    if (token) {
      try {
        const res = await axios.get('/api/auth/me');
        const normalizedUser = normalizeUserSubscription(res.data);
        setUser(normalizedUser);
        localStorage.setItem('user', JSON.stringify(normalizedUser));
        return normalizedUser;
      } catch (error) {
        console.error('Failed to refresh user:', error);
      }
    }
    return null;
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, refreshUser, isAuthenticated: !!user, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
