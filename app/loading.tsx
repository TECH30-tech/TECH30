// Global ghost fallback: instant loading UI for every route without a nested
// loading.tsx (/v/[id] keeps its own). Pure decoration — no data or session access.
export default function Loading() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div aria-hidden="true">
        {/* ghost nav — mirrors .t30-nav dimensions */}
        <div
          className="flex items-center justify-between gap-7"
          style={{
            minHeight: 58,
            padding: "0 32px",
            borderBottom: "1px solid rgba(255,255,255,0.09)",
          }}
        >
          <div className="flex items-center gap-7">
            <span className="t30-skel" style={{ width: 110, height: 16 }} />
            {/* responsive hiding goes on plain wrappers: unlayered .t30-skel beats tailwind's layered .hidden */}
            <div className="hidden items-center gap-7 md:flex">
              <span className="t30-skel" style={{ width: 72, height: 12 }} />
              <span className="t30-skel" style={{ width: 88, height: 12 }} />
            </div>
            <div className="hidden lg:block">
              <span className="t30-skel" style={{ width: 64, height: 12 }} />
            </div>
          </div>
          <span className="t30-skel" style={{ width: 96, height: 36 }} />
        </div>

        <main className="mx-auto w-full" style={{ maxWidth: 960, padding: "120px 24px 80px" }}>
          <span className="t30-skel" style={{ width: 180, height: 12 }} />
          <div className="t30-skel mt-6" style={{ width: "min(420px, 80%)", height: 44 }} />
          <div className="mt-8 flex flex-col gap-3">
            <span className="t30-skel" style={{ width: "100%", height: 14 }} />
            <span className="t30-skel" style={{ width: "92%", height: 14 }} />
            <span className="t30-skel" style={{ width: "61%", height: 14 }} />
          </div>
          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                style={{
                  height: 168,
                  padding: 20,
                  border: "1px solid rgba(233,231,224,0.12)",
                  background: "rgba(10,10,15,0.6)",
                }}
              >
                <span className="t30-skel" style={{ width: 96, height: 12 }} />
                <div className="mt-4 flex flex-col gap-2">
                  <span className="t30-skel" style={{ width: "100%", height: 12 }} />
                  <span className="t30-skel" style={{ width: "70%", height: 12 }} />
                </div>
                <span className="t30-skel mt-6" style={{ width: 120, height: 28 }} />
              </div>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}