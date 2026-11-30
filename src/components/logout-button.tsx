"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => {
        setPending(true);
        void fetch("/api/auth/logout", { method: "POST" })
          .then(() => {
            router.push("/");
            router.refresh();
          })
          .finally(() => setPending(false));
      }}
    >
      退出
    </Button>
  );
}
