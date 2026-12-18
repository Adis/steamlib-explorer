import { useQuery } from "@tanstack/react-query";
import { fetchMe } from "./api.ts";

/** Unfinished features, shown only when the server switches them on (FEATURES). */
export const GAME_STATS = "game-stats";

/** Whether the server switched this feature on for the app. */
export function useFeature(name: string): boolean {
  const me = useQuery({ queryKey: ["me"], queryFn: fetchMe });
  return me.data?.features?.includes(name) ?? false;
}
