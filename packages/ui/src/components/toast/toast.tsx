"use client";

import { lazy, Suspense } from "react";
import type { ExternalToast } from "sonner";

export type ToasterProps = {
  /** Translated accessible name of the toast region. */
  label: string;
  /** Translated accessible name of each toast's close button. */
  closeLabel: string;
  /**
   * A higher layer owns the moment (a blocking state, a confirmation, a guide): notices wait unseen, their timers not started,
   * and appear once it ends. Only one kind of message is on screen at a time.
   */
  held?: boolean;
};

// Notices are never part of the first frame, so Sonner loads after the panel does.
// Calls made before it arrives run in order once it has; Sonner replays toasts still active when the Toaster subscribes.
const sonner = () => import("sonner");
const LazyToaster = lazy(() => import("./toaster"));

/**
 * Sonner keeps stacking, hover pause, swipe and timing; product tokens supply every visual. One per host, at the bottom:
 * the host sets `--ui-toast-inset-bottom` to lift it above a fixed bottom bar such as a composer.
 */
export function Toaster({ held, ...props }: ToasterProps) {
  // Unmounted, Sonner keeps every active notice in its store and replays it to the next Toaster, timer unstarted.
  if (held) return null;
  return <Suspense fallback={null}><LazyToaster {...props} /></Suspense>;
}

/** Shows a translated one-line notice; the same `id` updates it in place. */
export function toast(message: string, options?: ExternalToast) {
  void sonner().then(module => { module.toast(message, options); });
}

/** Dismisses one notice, or every notice without an id. */
toast.dismiss = (id?: string | number) => {
  void sonner().then(module => { module.toast.dismiss(id); });
};
