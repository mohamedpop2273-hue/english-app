"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Guard } from "@/components/Guard";
import { Spinner } from "@/components/ui";

function GoHome() {
  const router = useRouter();
  useEffect(() => router.replace("/home"), [router]);
  return <Spinner />;
}

export default function Root() {
  return (
    <Guard need="placement">
      <GoHome />
    </Guard>
  );
}
