import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, setTokens } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      if (!getToken()) { setLoading(false); return; }
      try {
        const { user } = await api('/auth/me');
        setUser(user);
      } catch (e) {
        setTokens({});
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function login(email, password) {
    const { token, refreshToken, user } = await api('/auth/login', { method: 'POST', body: { email, password } });
    setTokens({ token, refreshToken });
    setUser(user);
    return user;
  }

  function logout() {
    setTokens({});
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, setUser, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
