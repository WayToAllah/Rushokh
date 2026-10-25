"use client";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { markNotificationsReadAction } from "@/server/actions/learning";

export function MarkAllRead() {
  const [pending, start] = useTransition();
  return (
    <Button variant="ghost" size="sm" disabled={pending} onClick={() => start(async () => void (await markNotificationsReadAction()))}>
      {pending && <Spinner />}
      تعليم الكل كمقروء
    </Button>
  );
}
