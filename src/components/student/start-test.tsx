"use client";
import { ActionForm } from "@/components/ui/action-form";
import { useActionState } from "react";
import { FormAlert } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { startAttemptAction } from "@/server/actions/learning";
import type { ActionResult } from "@/server/actions/run";

export function StartTestButton({ testId, label }: { testId: number; label: string }) {
  const [state, action] = useActionState<ActionResult<{ attemptId: number }> | null>(() => startAttemptAction({ testId }), null);
  return (
    <ActionForm action={action} className="space-y-3">
      {state && !state.ok && <FormAlert>{state.error}</FormAlert>}
      <SubmitButton size="lg" pendingText="جارٍ التجهيز...">
        {label}
      </SubmitButton>
    </ActionForm>
  );
}
