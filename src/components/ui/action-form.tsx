"use client";
import { createContext, useContext, useTransition, type ComponentProps } from "react";

const PendingContext = createContext<boolean | null>(null);
/** Whether the nearest ActionForm is sending (null outside ActionForm) */
export const useActionFormPending = () => useContext(PendingContext);

/**
 * A form tied to a server action (from useActionState) that does NOT wipe the fields after sending.
 *
 * React 19 resets every `<form action={fn}>` once the action finishes, even when it returns a validation
 * error — so the user would retype everything because of one wrong field. Here we submit inside a transition
 * ourselves; the `action` attribute stays for browsers without JavaScript.
 */
export function ActionForm({ action, onSubmit, children, ...props }: Omit<ComponentProps<"form">, "action"> & { action: (data: FormData) => void }) {
  const [pending, startTransition] = useTransition();
  return (
    <PendingContext.Provider value={pending}>
      <form
        {...props}
        action={action}
        onSubmit={(e) => {
          onSubmit?.(e);
          if (e.defaultPrevented) return;
          e.preventDefault();
          if (pending) return;
          const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
          startTransition(() => action(data));
        }}
      >
        {children}
      </form>
    </PendingContext.Provider>
  );
}
