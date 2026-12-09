import { createContext, useContext, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem('sc_admin_token'));
  const [admin, setAdmin] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('sc_admin_user'));
    } catch {
      return null;
    }
  });

  const login = async (username, password) => {
    const { data } = await api.post('/admin/login', { username, password });
    sessionStorage.setItem('sc_admin_token', data.token);
    sessionStorage.setItem('sc_admin_user', JSON.stringify(data.admin));
    setToken(data.token);
    setAdmin(data.admin);
  };

  const logout = () => {
    sessionStorage.removeItem('sc_admin_token');
    sessionStorage.removeItem('sc_admin_user');
    setToken(null);
    setAdmin(null);
  };

  return (
    <AuthContext.Provider value={{ token, admin, login, logout, isAuthenticated: !!token }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
