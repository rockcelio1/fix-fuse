import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/email")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/email-settings", replace: true });
  },
});
