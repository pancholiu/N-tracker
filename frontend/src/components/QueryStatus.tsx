/** Shown in place of a query's data while there is none: still loading, or failed. */
export function QueryStatus({ error }: { error: Error | null }) {
  return error ? (
    <p role="alert" className="error">
      Couldn’t load the data: {error.message}
    </p>
  ) : (
    <p className="muted">Loading…</p>
  );
}
