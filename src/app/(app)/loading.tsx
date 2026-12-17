export default function AppLoadingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse motion-reduce:animate-none">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-7 w-44 rounded-lg bg-[var(--surface-subtle)]" />
          <div className="h-4 w-56 rounded-md bg-[var(--surface-subtle)]" />
        </div>
        <div className="hidden h-10 w-36 rounded-xl bg-[var(--surface-subtle)] sm:block" />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="h-48 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6">
          <div className="h-4 w-28 rounded bg-[var(--surface-subtle)]" />
          <div className="mt-4 h-9 w-52 rounded-lg bg-[var(--surface-subtle)]" />
          <div className="mt-6 grid grid-cols-2 gap-4">
            <div className="h-12 rounded-lg bg-[var(--surface-subtle)]" />
            <div className="h-12 rounded-lg bg-[var(--surface-subtle)]" />
          </div>
        </div>
        <div className="h-48 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6">
          <div className="h-4 w-36 rounded bg-[var(--surface-subtle)]" />
          <div className="mt-4 h-5 w-48 rounded bg-[var(--surface-subtle)]" />
          <div className="mt-8 h-3 w-full rounded-full bg-[var(--surface-subtle)]" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-4"
          >
            <div className="h-3 w-20 rounded bg-[var(--surface-subtle)]" />
            <div className="mt-3 h-5 w-32 rounded bg-[var(--surface-subtle)]" />
          </div>
        ))}
      </div>
    </div>
  );
}
