"use client";
import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function CopyButton({ text, label }: { text: string; label: string }) {
  return (
    <Button
      variant="ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast.success("تم نسخ الرابط.");
        } catch {
          toast.error("تعذّر النسخ. انسخ الرابط من شريط العنوان.");
        }
      }}
    >
      <Link2 className="h-4 w-4" /> {label}
    </Button>
  );
}
