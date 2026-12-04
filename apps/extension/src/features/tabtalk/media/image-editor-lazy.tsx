'use client';
import { lazy, Suspense, type ComponentProps } from 'react';

const loadEditor = () => import('./image-editor');
const Editor = lazy(() => loadEditor().then(module => ({ default: module.ImageEditor })));

/** Starts loading the image viewer and editor ahead of the first image, so it opens without a wait. */
export function preloadImageEditor() { void loadEditor(); }

/** The image viewer and editor load when an image is first opened or edited, not with the side panel. */
export function ImageEditor(props: ComponentProps<typeof import('./image-editor').ImageEditor>) {
  return <Suspense fallback={null}><Editor {...props} /></Suspense>;
}
