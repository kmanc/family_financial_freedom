import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { me } from "@/lib/auth.functions";

export const Route = createFileRoute("/")({
  component: Index,
  ssr: false,
});

function Index() {
  const navigate = useNavigate();
  const fetchMe = useServerFn(me);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    fetchMe().then((user) => {
      if (user) navigate({ to: "/overview", replace: true });
      else navigate({ to: "/auth", replace: true });
      setChecked(true);
    });
  }, [navigate, fetchMe]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
      {checked ? null : "Loading…"}
    </div>
  );
}
