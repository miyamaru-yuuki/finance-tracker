"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button, Skeleton, useToast } from "@/components/ui-kit";
import { HouseholdInvitation } from "../../../../lib/api-types";
import { acceptHouseholdInvitation, fetchHouseholdInvitation } from "../../../../lib/api";

const getApiErrorMessage = (error: unknown, fallback: string) =>
  error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message
    : fallback;

export default function HouseholdInvitationPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { addToast } = useToast();
  const [invitation, setInvitation] = useState<HouseholdInvitation | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);

  const loadInvitation = useCallback(async () => {
    setLoading(true);
    const { data, error } = await fetchHouseholdInvitation(token);
    if (error) {
      addToast({ variant: "destructive", title: "取得失敗", description: getApiErrorMessage(error, "招待を取得できませんでした") });
    } else {
      setInvitation(data ?? null);
    }
    setLoading(false);
  }, [addToast, token]);

  useEffect(() => {
    void Promise.resolve().then(loadInvitation);
  }, [loadInvitation]);

  const handleAccept = async () => {
    setAccepting(true);
    const { data, error, sessionExpired } = await acceptHouseholdInvitation(token);
    setAccepting(false);

    if (sessionExpired) return;
    if (error) {
      addToast({ variant: "destructive", title: "参加失敗", description: getApiErrorMessage(error, "世帯に参加できませんでした") });
      return;
    }

    addToast({ title: "世帯に参加しました" });
    router.push(`/households/${data?.id}`);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Invitation</p>
        <h1 className="text-3xl font-semibold text-slate-900">世帯招待</h1>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-5 w-full" />
          </div>
        ) : invitation ? (
          <div className="space-y-5">
            <div>
              <p className="text-sm text-slate-500">招待先</p>
              <p className="font-semibold text-slate-900">{invitation.invited_email}</p>
            </div>
            <div>
              <p className="text-sm text-slate-500">世帯</p>
              <p className="font-semibold text-slate-900">{invitation.household?.name ?? `#${invitation.household_id}`}</p>
            </div>
            <Button onClick={handleAccept} disabled={accepting || Boolean(invitation.accepted_at)}>
              {accepting ? "参加中..." : invitation.accepted_at ? "参加済み" : "参加する"}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-slate-600">招待が見つかりません。</p>
        )}
      </section>
    </div>
  );
}
