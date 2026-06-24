import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem('token') || null);
  const [user, setUser] = useState(() => {
    const initialToken = localStorage.getItem('token');
    return initialToken ? { id: 'authenticated_user' } : null;
  });
  const [isAuthModalOpen, setAuthModalOpen] = useState(false);
  
  // Basic token decoding to get user ID or set simple state
  useEffect(() => {
    if (token) {
      localStorage.setItem('token', token);
      setUser({ id: 'authenticated_user' }); // Wait until decode or just assume logged in
    } else {
      localStorage.removeItem('token');
      setUser(null);
    }
  }, [token]);

  const login = async (email, password) => {
    try {
      const res = await fetch('http://localhost:8000/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password })
      });
      if (!res.ok) {
         const errorData = await res.json();
         throw new Error(errorData.detail || 'Login failed');
      }
      const data = await res.json();
      setToken(data.access_token);
      return true;
    } catch (err) {
      console.error(err);
      throw err;
    }
  };

  const register = async (email, password) => {
    try {
      const res = await fetch('http://localhost:8000/api/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password })
      });
      if (!res.ok) {
         const errorData = await res.json();
         throw new Error(errorData.detail || 'Registration failed');
      }
      const data = await res.json();
      setToken(data.access_token);
      return true;
    } catch (err) {
      console.error(err);
      throw err;
    }
  };

  const logout = () => {
    setToken(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, login, register, logout, isAuthModalOpen, setAuthModalOpen }}>
      {children}
    </AuthContext.Provider>
  );
};
