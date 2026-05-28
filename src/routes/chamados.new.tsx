import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/chamados/new")({
  beforeLoad: () => {
    throw redirect({ to: "/tickets/new", replace: true });
  },
});
