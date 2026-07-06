import { requireCurrentUser } from "../../../lib/server-auth";
import { listAuditLogs } from "../../../lib/server-api";
import { AuditLogsClient } from "./AuditLogsClient";

const perPage = 20;

const emptyMeta = {
  current_page: 1,
  last_page: 1,
  per_page: perPage,
  total: 0,
};

function errorMessage(error: { message: string } | undefined, fallback: string): string | null {
  return error ? (error.message || fallback) : null;
}

export default async function AuditLogsPage() {
  const user = await requireCurrentUser();

  if (!user.is_admin) {
    return (
      <AuditLogsClient
        isAdmin={false}
        initialLogs={[]}
        initialMeta={emptyMeta}
      />
    );
  }

  const auditLogsRes = await listAuditLogs({ page: 1, per_page: perPage });

  return (
    <AuditLogsClient
      isAdmin
      initialLogs={auditLogsRes.data?.data ?? []}
      initialMeta={auditLogsRes.data?.meta ?? emptyMeta}
      initialError={errorMessage(auditLogsRes.error, "操作ログを取得できませんでした")}
    />
  );
}
