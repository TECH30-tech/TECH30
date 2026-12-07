import { Navbar } from "./Navbar";

// Route loading state: the nav and page title show at once, rows shimmer
// until the server data arrives. Static under prefers-reduced-motion.
export function PageSkeleton({ title, rows = 5 }: { title: string; rows?: number }) {
  return (
    <>
      <Navbar />
      <main className="t30-page-skel" aria-busy="true">
        <p className="sr-only" role="status">Loading {title}</p>
        <div className="t30-page-skel-title" aria-hidden="true">{title}</div>
        <span className="t30-skel t30-page-skel-sub" aria-hidden="true" />
        {Array.from({ length: rows }, (_, i) => (
          <span key={i} className="t30-skel t30-page-skel-row" aria-hidden="true" />
        ))}
      </main>
    </>
  );
}
