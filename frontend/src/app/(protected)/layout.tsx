import { AuthProvider } from "../../components/auth/AuthProvider";
import { LayoutShell } from "../../components/layout/LayoutShell";
import { requireCurrentUser } from "../../lib/server-auth";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireCurrentUser();

  return (
    <AuthProvider user={user}>
      <LayoutShell user={user}>{children}</LayoutShell>
    </AuthProvider>
  );
}
