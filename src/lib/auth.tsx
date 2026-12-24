import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthResponse, GoogleStartResponse, Role, User } from '../../shared/types';
import { api } from './api';

export interface RegisterPayload {
  name: string;
  phone: string;
  password: string;
  role: Role;
  acceptedTerms: boolean;
  ageConfirmed: boolean;
  dob?: string;
  shopName?: string;
  licenceNo?: string;
  area?: string;
  address?: string;
  lat?: number;
  lng?: number;
  photoUrl?: string;
  licencePhotoUrl?: string;
  vehicleType?: string;
  vehicleNo?: string;
  dlNo?: string;
}

export interface GoogleCompletePayload {
  pendingToken: string;
  role: 'customer' | 'shop';
  name: string;
  phone: string;
  acceptedTerms: boolean;
  ageConfirmed: boolean;
  dob?: string;
  shopName?: string;
  licenceNo?: string;
  area?: string;
  address?: string;
  lat?: number;
  lng?: number;
  photoUrl?: string;
  licencePhotoUrl?: string;
}

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (phone: string, password: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  startGoogle: (credential: string) => Promise<GoogleStartResponse>;
  completeGoogle: (payload: GoogleCompletePayload) => Promise<User>;
  acceptTerms: () => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<User | null>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (): Promise<User | null> => {
    try {
      const res = await api<AuthResponse>('/api/auth/me');
      setUser(res.user);
      return res.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onUnauthorized = () => setUser(null);
    window.addEventListener('br-unauthorized', onUnauthorized);
    return () => window.removeEventListener('br-unauthorized', onUnauthorized);
  }, [refresh]);

  const login = useCallback(async (phone: string, password: string) => {
    const res = await api<AuthResponse>('/api/auth/login', { method: 'POST', body: { phone, password } });
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const res = await api<AuthResponse>('/api/auth/register', { method: 'POST', body: payload });
    setUser(res.user);
    return res.user;
  }, []);

  const startGoogle = useCallback(async (credential: string) => {
    const res = await api<GoogleStartResponse>('/api/auth/google', { method: 'POST', body: { credential } });
    if (res.user) setUser(res.user);
    return res;
  }, []);

  const completeGoogle = useCallback(async (payload: GoogleCompletePayload) => {
    const res = await api<AuthResponse>('/api/auth/google/complete', { method: 'POST', body: payload });
    setUser(res.user);
    return res.user;
  }, []);

  const acceptTerms = useCallback(async () => {
    const res = await api<AuthResponse>('/api/auth/accept-terms', { method: 'POST', body: { acceptedTerms: true, ageConfirmed: true } });
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST', body: {} });
    } catch { /* clear local state anyway */ }
    setUser(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({ user, loading, login, register, startGoogle, completeGoogle, acceptTerms, logout, refresh }),
    [user, loading, login, register, startGoogle, completeGoogle, acceptTerms, logout, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
