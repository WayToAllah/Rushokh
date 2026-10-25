"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

export function VerifyCertificateForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const c = code.trim().toUpperCase();
        if (c) router.push(`/certificates/${encodeURIComponent(c)}` as "/");
      }}
    >
      <Input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="RSK-XXXX-XXXX"
        dir="ltr"
        className="text-center tracking-widest"
        aria-label="رمز الشهادة"
      />
      <Button type="submit" variant="secondary">
        تحقق
      </Button>
    </form>
  );
}
