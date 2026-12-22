"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** S27-04 — Lists re-reads when the person comes back to the app. */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) router.refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);
  return null;
}
