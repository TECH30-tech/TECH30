import Link from "next/link";
import { BRAND_DOMAIN } from "../lib/constants";
import { NAV_ITEMS } from "../lib/navItems";

export function ChannelsRail() {
  return (
    <aside className="t30-rail" aria-labelledby="t30-rail-head">
      <h2 id="t30-rail-head" className="t30-rail-head">CHANNELS</h2>
      <ul>
        {NAV_ITEMS.map(({ label, href }) => {
          const row = (
            <>
              <span className="t30-rail-name">
                <span className="t30-rail-square" aria-hidden="true" />
                {label}
              </span>
              <span className="t30-rail-state">{href ? "OPEN" : "LOCKED"}</span>
            </>
          );
          return (
            <li key={label}>
              {href ? (
                <Link href={href} className="t30-rail-row t30-rail-open">{row}</Link>
              ) : (
                <div className="t30-rail-row" aria-disabled="true">{row}</div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="t30-rail-domain">{BRAND_DOMAIN}</div>
    </aside>
  );
}
