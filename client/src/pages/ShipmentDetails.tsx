/**
 * @file `/ops/shipments/:awb`: finds the latest conversation for a shipment and
 * opens it.
 *
 * Connected to: route in `App`; uses `api`.
 */
import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { api } from "../api";
import { Page } from "../components/ui";
import type { Summary } from "../types";

export default function ShipmentDetails() {
  const { awb = "" } = useParams();
  const [found, setFound] = useState<Summary | null>();

  useEffect(() => {
    api<{ data: Summary[] }>(`/conversations?search=${encodeURIComponent(awb)}`)
      .then(({ data }) => setFound(data.find((row) => row.awb === awb) ?? null))
      .catch(() => setFound(null));
  }, [awb]);

  if (found) return <Navigate to={`/ops/conversations/${found.id}`} replace />;
  return <Page title={awb}><p>{found === null ? "No conversation for this shipment yet." : "Loading…"}</p></Page>;
}
