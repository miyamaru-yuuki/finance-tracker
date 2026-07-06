import "server-only";

import type { Household } from "../api-types";
import { serverApiFetch } from "./client";

export async function listHouseholds() {
  return serverApiFetch<Household[]>("/api/households");
}
