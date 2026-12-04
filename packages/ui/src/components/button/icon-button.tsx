"use client";

import { Button, type ButtonProps } from "./button";
import { clsx } from "clsx";
import { VisuallyHidden } from "../visually-hidden";
import styles from "./button.module.css";

export type IconButtonProps = Omit<ButtonProps, "leadingIcon" | "aria-label"> & {
  label: string;
  /** The glyph is a live value (a countdown), not an icon: name the button with hidden text, so the value on screen is never taken for its label. */
  live?: boolean;
};

export function IconButton({ label, live = false, className, children, ...props }: IconButtonProps) {
  return <Button {...props} aria-label={live ? undefined : label} title={props.title ?? label} className={clsx(styles.iconButton, className)} data-slot="icon-button">
    {live && <VisuallyHidden>{label}</VisuallyHidden>}
    <span className={styles.icon} aria-hidden="true">{children}</span>
  </Button>;
}
