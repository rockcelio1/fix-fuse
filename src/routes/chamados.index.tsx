import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/chamados/")({
  beforeLoad: () => {
    throw redirect({ to: "/tickets", replace: true });
  },
});
