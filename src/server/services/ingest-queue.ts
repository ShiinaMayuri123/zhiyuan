const pending = new Set<Promise<void>>();

export function trackIngest(job: Promise<void>): void {
  pending.add(job);
  void job.finally(() => {
    pending.delete(job);
  });
}

export async function flushIngests(): Promise<void> {
  while (pending.size > 0) {
    await Promise.all([...pending]);
  }
}
