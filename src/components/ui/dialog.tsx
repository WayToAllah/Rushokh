"use client";
import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button, type ButtonStyle } from "./button";
import { Spinner } from "./spinner";

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  trigger,
  size = "md",
}: {
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  trigger?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <D.Trigger asChild>{trigger}</D.Trigger>}
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-brand/40 backdrop-blur-[2px] animate-fade-in" />
        <D.Content
          dir="rtl"
          className={cn(
            "fixed inset-x-3 top-[8vh] z-50 mx-auto max-h-[84vh] overflow-y-auto rounded-[var(--radius-lg)] bg-surface p-6 shadow-[var(--shadow-overlay)] animate-pop-in focus:outline-none",
            size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-2xl" : "max-w-lg",
          )}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <D.Title className="text-lg font-bold text-brand">{title}</D.Title>
              {description ? (
                <D.Description className="mt-1 text-sm text-ink-soft">{description}</D.Description>
              ) : (
                <D.Description className="sr-only">{title}</D.Description>
              )}
            </div>
            <D.Close className="rounded-md p-1 text-ink-faint hover:bg-sunken hover:text-ink" aria-label="إغلاق">
              <X className="h-5 w-5" />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/**
 * A confirmation before a sensitive action. It states the consequence plainly, and the confirm button names the action itself (not "OK").
 */
export function ConfirmButton({
  title,
  description,
  confirmText,
  onConfirm,
  children,
  variant = "secondary",
  confirmVariant = "danger",
  size = "sm",
  disabled,
}: {
  title: string;
  description: ReactNode;
  confirmText: string;
  onConfirm: () => Promise<boolean | void> | boolean | void;
  children: ReactNode;
  variant?: ButtonStyle["variant"];
  confirmVariant?: ButtonStyle["variant"];
  size?: ButtonStyle["size"];
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !busy && setOpen(o)}
      title={title}
      size="sm"
      trigger={
        <Button variant={variant} size={size} disabled={disabled}>
          {children}
        </Button>
      }
    >
      <div className="text-sm leading-7 text-ink-soft">{description}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
          إلغاء
        </Button>
        <Button
          variant={confirmVariant}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const keepOpen = (await onConfirm()) === false;
              if (!keepOpen) setOpen(false);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy && <Spinner />}
          {confirmText}
        </Button>
      </div>
    </Dialog>
  );
}
