import { useParams } from "react-router";

export function StockDetailPage() {
  const { stockId } = useParams();
  return <h1>Stock {stockId}</h1>;
}
