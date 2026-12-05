"use client";

import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/** A submit button that asks first (for things that can't be undone). */
export function ConfirmSubmit({ children, message, className }: { children: ReactNode; message: string; className?: string }) {
  return (
    <button type="submit" className={className} onClick={(e) => !window.confirm(message) && e.preventDefault()}>
      {children}
    </button>
  );
}

export function SubmitButton({ children, pending: pendingLabel, className = "btn-primary" }: { children: ReactNode; pending?: ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending && <Loader2 className="size-4 animate-spin" />}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
