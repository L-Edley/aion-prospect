const slots = new Map<string, number>();

export function rateLimiter(label: string, minGapMs: number) {
  const last = slots.get(label) ?? 0;
  const now = Date.now();
  const wait = Math.max(0, last + minGapMs - now);
  slots.set(label, now + wait + minGapMs);
  return wait;
}

export async function waitForSlot(label: string, minGapMs: number): Promise<void> {
  const wait = rateLimiter(label, minGapMs);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
}
