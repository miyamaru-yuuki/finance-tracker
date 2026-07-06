import "server-only";

import type { AuditLog } from "../api";
import { serverApiFetch } from "./client";
import type { PaginatedResponse } from "./types";

type AuditLogParams = Partial<{
  page: number;
  per_page: number;
  actor_id: number;
  action: string;
  target_type: string;
  from: string;
  to: string;
}>;

export async function listAuditLogs(params: AuditLogParams = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, String(value));
  });
  const qs = search.toString();

  return serverApiFetch<PaginatedResponse<AuditLog>>(qs ? `/api/admin/audit-logs?${qs}` : "/api/admin/audit-logs");
}
