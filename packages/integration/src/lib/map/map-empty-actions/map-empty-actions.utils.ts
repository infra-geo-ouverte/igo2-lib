import { DestroyRef, Signal, inject, signal } from '@angular/core';

export function createMapEmptyStateDelay(delayMs: number): Signal<boolean> {
  const visible = signal(false);

  if (delayMs <= 0) {
    visible.set(true);
    return visible.asReadonly();
  }

  const timer = setTimeout(() => visible.set(true), delayMs);
  inject(DestroyRef).onDestroy(() => clearTimeout(timer));

  return visible.asReadonly();
}
