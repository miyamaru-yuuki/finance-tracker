"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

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
  const router = useRouter();
  const redirecting = useRef(false);

  useEffect(() => {
    const handleSessionExpired = () => {
      if (redirecting.current) return;
      redirecting.current = true;
      router.replace("/login");
      router.refresh();
    };

    window.addEventListener("finance-tracker:session-expired", handleSessionExpired);

    return () => {
      window.removeEventListener("finance-tracker:session-expired", handleSessionExpired);
    };
  }, [router]);

  return <AuthContext.Provider value={user}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const user = useContext(AuthContext);

  if (!user) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return user;
}
