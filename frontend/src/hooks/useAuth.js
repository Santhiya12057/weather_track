import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  extractApiError,
  fetchCurrentUser,
  getStoredToken,
  loginUser,
  logoutUser,
  registerUser,
  setAuthToken,
} from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(Boolean(getStoredToken()));

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setInitializing(false);
      return;
    }

    let active = true;
    fetchCurrentUser()
      .then((res) => {
        if (active && res?.user) {
          setUser(res.user);
        }
      })
      .catch(() => {
        if (active) {
          setAuthToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    try {
      const res = await loginUser({ email, password });
      setAuthToken(res.token);
      setUser(res.user);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: extractApiError(err).message };
    }
  }, []);

  const signUp = useCallback(async (name, email, password) => {
    try {
      const res = await registerUser({ name, email, password });
      setAuthToken(res.token);
      setUser(res.user);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: extractApiError(err).message };
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logoutUser();
    } catch {
      // Ignore network/token errors when clearing local session
    } finally {
      setAuthToken(null);
      setUser(null);
    }
  }, []);

  return React.createElement(
    AuthContext.Provider,
    {
      value: {
        user,
        isAuthenticated: Boolean(user),
        initializing,
        signIn,
        signUp,
        signOut,
      },
    },
    children
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
