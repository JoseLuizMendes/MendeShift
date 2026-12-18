"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { pastaDe } from "@/lib/lab-pastas";

/** Links antigos /ai-exploration#<id> (de antes das pastas) abrem a sala certa. */
export function LabHashRedirect({ base }: { base: string }) {
  const router = useRouter();
  useEffect(() => {
    const id = location.hash.slice(1);
    const pasta = id && pastaDe(id);
    if (pasta) router.replace(`${base}/${pasta}#${id}`);
  }, [base, router]);
  return null;
}
