import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/conhecimento/")({
  beforeLoad: () => {
    throw redirect({ to: "/knowledge", replace: true });
  },
});
