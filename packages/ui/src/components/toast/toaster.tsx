"use client";

import { X } from "lucide-react";
import { Toaster as SonnerToaster } from "sonner";
import type { ToasterProps } from "./toast";
import styles from "./toast.module.css";

// Notices sit at the bottom so they never cover a header, its back button or a page title.
const inset = { bottom: "var(--ui-toast-inset-bottom, 12px)", left: 12, right: 12 };

/** Sonner keeps stacking, hover pause, swipe and timing; product tokens supply every visual. */
export default function Toaster({ label, closeLabel }: Omit<ToasterProps, "held">) {
  return <SonnerToaster
    className={styles.toaster}
    position="bottom-center"
    offset={inset}
    mobileOffset={inset}
    gap={8}
    visibleToasts={3}
    duration={4500}
    hotkey={[]}
    containerAriaLabel={label}
    closeButton
    icons={{ close: <X size={14} aria-hidden="true" /> }}
    toastOptions={{
      unstyled: true,
      closeButtonAriaLabel: closeLabel,
      classNames: { toast: styles.toast, content: styles.content, title: styles.title, actionButton: styles.action, closeButton: styles.close },
    }}
  />;
}
