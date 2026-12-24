'use client';
import { useEffect, useRef } from 'react';
import { mercury, type MercuryHandle, type MercuryOptions } from './mercury.js';
import './mercury.css';

/** Call once, high in the app. It watches the page, so any element with data-mercury works from then on. */
export function useMercury(options?: MercuryOptions) {
  const handle = useRef<MercuryHandle | null>(null), first = useRef(options);
  useEffect(() => { const h = (handle.current = mercury(document, first.current)); return () => { h.destroy(); handle.current = null; }; }, []);
  return handle;
}
