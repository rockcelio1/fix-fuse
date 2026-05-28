import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/chamados/$ticketId")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/tickets/$ticketId", params: { ticketId: params.ticketId }, replace: true });
  },
});
