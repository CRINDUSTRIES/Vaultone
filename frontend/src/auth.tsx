import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { api, setToken, getStoredToken } from './api';

type User = { id: string; email: string; name: string; currency?: string } | null;
type Ctx = {
  user: User;
  loading: boolean;
  biometricEnabled: boolean;
  setBiometricEnabled: (v: boolean) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthCtx = createContext<Ctx>({} as any);
const BIO_KEY = 'vaultbiz_biometric';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User>(null);
  const [loading, setLoading] = useState(true);
  const [bio, setBio] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const me = await api.me();
      setUser(me);
    } catch {
      setUser(null);
      await setToken(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const token = await getStoredToken();
      if (token) await refresh();
      try {
        const v = Platform.OS === 'web' ? null : await SecureStore.getItemAsync(BIO_KEY);
        setBio(v === '1');
      } catch {}
      setLoading(false);
    })();
  }, [refresh]);

  const login = async (email: string, password: string) => {
    const res = await api.login(email, password);
    await setToken(res.token);
    setUser(res.user);
  };

  const register = async (email: string, password: string, name: string) => {
    const res = await api.register(email, password, name);
    await setToken(res.token);
    setUser(res.user);
  };

  const logout = async () => {
    await setToken(null);
    setUser(null);
  };

  const setBiometricEnabled = async (v: boolean) => {
    setBio(v);
    if (Platform.OS !== 'web') {
      await SecureStore.setItemAsync(BIO_KEY, v ? '1' : '0');
    }
  };

  return (
    <AuthCtx.Provider value={{ user, loading, login, register, logout, refresh, biometricEnabled: bio, setBiometricEnabled }}>
      {children}
    </AuthCtx.Provider>
  );
};

export const useAuth = () => useContext(AuthCtx);
