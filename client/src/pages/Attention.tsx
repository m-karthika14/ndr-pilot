/**
 * @file The desk's work queue: conversations handed to a human, and those an
 * operator currently holds.
 *
 * Connected to: route `/ops/attention` in `App`; uses `ConversationTable`.
 */
import { api } from "../api";
import ConversationTable from "../components/ConversationTable";
import { Page } from "../components/ui";
import { useLive } from "../hooks";
import type { Summary } from "../types";

export default function Attention() {
  const { data, error } = useLive(
    () => Promise.all([
      api<{ data: Summary[] }>("/conversations?status=handoff"),
      api<{ data: Summary[] }>("/conversations?takeover=true"),
    ]),
    "attention",
  );
  const [handoff, taken] = data ?? [];

  return (
    <Page title="Needs attention" subtitle="Conversations waiting for your team" error={error}>
      <h2 className="mb-2 text-sm font-semibold">Handed to the team</h2>
      <ConversationTable rows={handoff?.data} empty="Nothing is waiting." />
      <h2 className="mb-2 mt-6 text-sm font-semibold">Taken over by an operator</h2>
      <ConversationTable rows={taken?.data} empty="No conversation is held by an operator." />
    </Page>
  );
}
