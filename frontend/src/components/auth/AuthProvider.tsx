"use client";

import { createContext, useContext } from "react";

export type AuthUser = {
  id: number;
  name: string;
  email: string;
  is_admin?: boolean;
};

const AuthContext = createContext<AuthUser | null>(null);

export function AuthProvider({
  children,
  user,
}: {
  children: React.ReactNode;
  user: AuthUser;
}) {
  return <AuthContext.Provider value={user}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const user = useContext(AuthContext);

  if (!user) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return user;
}
