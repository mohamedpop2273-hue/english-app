"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useApp } from "./AppProvider";
import { Card, Spinner } from "./ui";

type Need = "auth" | "name" | "placement";

/** Sends the user to the right screen: login → welcome → placement test → app. */
export function Guard({ need, children }: { need: Need; children: React.ReactNode }) {
  const { ready, userId, data, error } = useApp();
  const router = useRouter();

  let target: string | null = null;
  if (ready && !error) {
    if (!userId) target = "/login";
    else if (data && need !== "auth" && !data.profile.name) target = "/welcome";
    else if (data && need === "placement" && !data.placement) target = "/placement";
  }

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  if (error)
    return (
      <div className="py-10">
        <Card>
          <p className="font-bold text-bad">Something went wrong loading your data.</p>
          <p className="mt-2 text-sm text-muted break-words">{error}</p>
        </Card>
      </div>
    );
  if (!ready || target || (userId && !data)) return <Spinner />;
  return <>{children}</>;
}
