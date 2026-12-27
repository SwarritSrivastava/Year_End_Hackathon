"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { getSession } from "@/lib/session";
import { StudioAuthLayout } from "@/components/studio/auth-layout";
import { pillDark, pillOutline } from "@/components/studio/styles";

export function LoginLanding({ children, signup = false }: { children: React.ReactNode; signup?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (getSession()) router.replace("/dashboard");
  }, [router]);
  return (
    <StudioAuthLayout action={signup ? (
      <Link href="/login" className={pillOutline}>Sign in</Link>
    ) : (
      <Link href="/signup" className={pillDark + " px-6"}>Create your plan</Link>
    )}>
      {children}
    </StudioAuthLayout>
  );
}
