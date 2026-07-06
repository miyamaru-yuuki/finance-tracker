import { HouseholdsClient } from "./HouseholdsClient";
import { listHouseholds } from "../../../lib/server-api";

function errorMessage(error: { message: string } | undefined, fallback: string): string | null {
  return error ? (error.message || fallback) : null;
}

export default async function HouseholdsPage() {
  const householdsRes = await listHouseholds();

  return (
    <HouseholdsClient
      initialHouseholds={householdsRes.data ?? []}
      initialHouseholdsError={errorMessage(householdsRes.error, "世帯を取得できませんでした")}
    />
  );
}
