import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { clubPublicKey } from "./public-api.ts";

export const adminPolling = {
  refetchInterval: 60000,
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: "always",
  retry: false,
  gcTime: 0,
} as const;

export const mediaKey = ["club-media"] as const;
export const newsKey = ["dashboard-news"] as const;
export const adminsKey = ["club-admin", "accounts"] as const;
export const requestsKey = ["club-admin", "requests"] as const;
export const resourcesKey = ["resources"] as const;
export const responseFormsKey = ["response-forms"] as const;
export const formResponsesKey = (formId: string) => ["form-responses", formId] as const;
export const registrationKey = ["dashboard-registration"] as const;

export async function refreshClub(client: QueryClient, keys: readonly QueryKey[]) {
  await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
}

export const refreshMembers = (client: QueryClient) =>
  refreshClub(client, [
    clubPublicKey,
    ["member-records"],
    ["member-skills"],
    ["member-private"],
    ["member-history"],
  ]);

export function clearAdminData(client: QueryClient) {
  for (const queryKey of [
    mediaKey,
    newsKey,
    ["club-admin"],
    ["member-records"],
    ["member-private"],
    ["member-skills"],
    ["club-feedback"],
    ["club-contributions"],
    ["dashboard-applications"],
    resourcesKey,
    responseFormsKey,
    ["form-responses"],
  ])
    client.removeQueries({ queryKey });
}
