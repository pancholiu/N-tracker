import { useSales } from "../api/queries";
import { QueryStatus } from "../components/QueryStatus";
import { SalesTable } from "../components/SalesTable";

/** Every sale of every stock. */
export function SalesPage() {
  const sales = useSales();
  return (
    <>
      <h1>Sales</h1>
      {sales.data ? (
        <SalesTable sales={sales.data} showStock />
      ) : (
        <QueryStatus error={sales.error} />
      )}
    </>
  );
}
