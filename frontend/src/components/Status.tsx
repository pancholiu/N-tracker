import type { LotStatus } from "../api/queries";
import { signOf } from "../format/money";
import { formatSignedPercent } from "../format/percent";

const SIGN_CLASS = { [-1]: "loss", 0: "", 1: "gain" } as const;

/** Class that colors a gain green and a loss red; zero stays plain. */
export function gainClass(amount: string): string {
  return SIGN_CLASS[signOf(amount)];
}

/** A lot's % gain or loss, colored by the status the API computed. */
export function StatusPill({ status, pct }: { status: LotStatus; pct: string }) {
  return <span className={`pill ${status}`}>{formatSignedPercent(pct)}</span>;
}

/** What each color means. Shown below the pages that use them. */
export function StatusLegend() {
  return (
    <p className="legend muted">
      <span>
        <span className="pill green">green</span> gain ≥ margin
      </span>
      <span>
        <span className="pill amber">amber</span> gain &lt; margin
      </span>
      <span>
        <span className="pill red">red</span> loss
      </span>
    </p>
  );
}
