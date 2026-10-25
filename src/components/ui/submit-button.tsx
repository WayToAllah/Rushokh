"use client";
import { useFormStatus } from "react-dom";
import type { ComponentProps } from "react";
import { Button, type ButtonStyle } from "./button";
import { Spinner } from "./spinner";
import { useActionFormPending } from "./action-form";

/** A submit button that shows a spinner and disables itself while sending, so the user doesn't submit twice */
export function SubmitButton({
  children,
  pendingText,
  pending: forced,
  ...props
}: ComponentProps<"button"> & ButtonStyle & { pendingText?: string; pending?: boolean }) {
  const { pending } = useFormStatus();
  const inActionForm = useActionFormPending();
  const busy = forced ?? inActionForm ?? pending;
  return (
    <Button type="submit" disabled={busy || props.disabled} aria-busy={busy} {...props}>
      {busy && <Spinner />}
      {busy && pendingText ? pendingText : children}
    </Button>
  );
}
