"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { Button, Card, Spinner } from "./ui";

type Need = "auth" | "name" | "placement";

/** Sends the user to the right screen: login → welcome → placement test → app. */
export function Guard({ need, children }: { need: Need; children: React.ReactNode }) {
  const { ready, userId, data, error, reload, signOut } = useApp();
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);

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
        <Card className="flex flex-col gap-3">
          <p className="font-bold text-bad">Something went wrong loading your data.</p>
          <p className="text-sm text-muted break-words">{error}</p>
          <Button
            disabled={retrying}
            onClick={async () => {
              setRetrying(true);
              await reload();
              setRetrying(false);
            }}
          >
            {retrying ? "Trying…" : "Try again"}
          </Button>
          {userId && (
            <Button variant="ghost" onClick={() => signOut().catch(() => {})}>
              Sign out
            </Button>
          )}
        </Card>
      </div>
    );
  if (!ready || target || (userId && !data)) return <Spinner />;
  return <>{children}</>;
}
