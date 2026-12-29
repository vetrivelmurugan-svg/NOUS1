"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { useTheme } from "./ThemeProvider";

export interface ClientUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  emailVerifiedAt: string | Date | null;
  role: string;
  plan: string;
  timezone: string;
  timeFormat: string;
  preferredLanguage: string;
  explanationLevel: string;
  theme: string;
  memoryEnabled: boolean;
}

interface AuthContextValue {
  user: ClientUser;
  setUser: (user: ClientUser) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  initialUser,
  children,
}: {
  initialUser: ClientUser;
  children: React.ReactNode;
}) {
  const [user, setUserState] = useState<ClientUser>(initialUser);
  const { setTheme } = useTheme();

  const setUser = useCallback(
    (next: ClientUser) => {
      setUserState(next);
      if (next.theme === "light" || next.theme === "dark") {
        setTheme(next.theme);
      }
    },
    [setTheme]
  );

  const refreshUser = useCallback(async () => {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { user: ClientUser | null };
      if (data.user) setUser(data.user);
    }
  }, [setUser]);

  return (
    <AuthContext.Provider value={{ user, setUser, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

