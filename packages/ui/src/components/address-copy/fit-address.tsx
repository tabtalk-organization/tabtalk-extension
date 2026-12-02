"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import styles from "./fit-address.module.css";

/** The one shortened form: first six and last four characters. */
const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/**
 * An address that is shown whole while it fits and shortened once its box is narrower.
 * Each check briefly lays out the hidden full address to learn the room it would get, then the box keeps only the width of
 * the form it shows, so a shortened address leaves no gap beside it. Checks run on mount, font load, its own resize and the
 * viewport's.
 */
export function FitAddress({ address, className }: { address: string; className?: string }) {
  const box = useRef<HTMLSpanElement>(null), ghost = useRef<HTMLSpanElement>(null), [full, setFull] = useState(false);
  useLayoutEffect(() => {
    const el = box.current, whole = ghost.current;
    if (!el || !whole) return;
    let live = true;
    const measure = () => {
      if (!live) return;
      el.dataset.measure = "";
      const fits = whole.scrollWidth <= el.clientWidth + .5;
      delete el.dataset.measure;
      setFull(fits);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(document.documentElement);
    measure();
    void document.fonts?.ready.then(measure);
    return () => { live = false; observer.disconnect(); };
  }, [address]);
  return <span ref={box} className={clsx(styles.fit, className)} data-full={full || undefined}>
    <span ref={ghost} className={styles.ghost} aria-hidden="true">{address}</span>
    <span className={styles.text}>{full ? address : shortAddress(address)}</span>
  </span>;
}
