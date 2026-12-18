import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { firebaseAuth } from '../firebase/config.js';
import { ensureUserProfileDoc } from '../services/firebaseDb.js';
import {
  fetchCurrentUser,
  getStoredToken,
  isFirebaseSession,
  logoutSession,
  setAuthMode,
  setStoredToken,
} from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(firebaseAuth, async (fbUser) => {
      if (!active) return;

      if (fbUser) {
        setAuthMode('firebase');
        const pendingRole = sessionStorage.getItem('medcare_pending_role') || undefined;
        try {
          const profileUser = await ensureUserProfileDoc(
            fbUser,
            pendingRole ? { role: pendingRole } : {}
          );
          if (active) setUser(profileUser);
        } catch {
          if (active) {
            setUser({
              id: fbUser.uid,
              uid: fbUser.uid,
              name: fbUser.displayName || fbUser.email?.split('@')[0] || 'MedCare User',
              email: fbUser.email || '',
              phone: fbUser.phoneNumber || '',
              role: pendingRole || 'patient',
            });
          }
        } finally {
          sessionStorage.removeItem('medcare_pending_role');
          if (active) setLoading(false);
        }
        return;
      }

      if (isFirebaseSession()) {
        setAuthMode(null);
      }

      const token = getStoredToken();
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }

      fetchCurrentUser()
        .then((data) => {
          if (active) {
            setAuthMode('express');
            setUser(data.user);
          }
        })
        .catch(() => {
          if (active) {
            setStoredToken(null);
            setUser(null);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const loginSuccess = useCallback((token, userData, mode = 'express') => {
    setStoredToken(token);
    setAuthMode(mode);
    setUser(userData);
  }, []);

  const logout = useCallback(() => {
    logoutSession();
    setUser(null);
  }, []);

  const updateUser = useCallback((updatedUser) => {
    setUser(updatedUser);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, loginSuccess, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
