"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!password || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Something went wrong.");
        return;
      }
      router.push(searchParams.get("next") || "/");
      router.refresh();
    } catch {
      setError("Couldn't reach the server — try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="w-full max-w-sm p-6">
      <CardContent className="flex flex-col items-center gap-4 pt-2 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--series-1)_12%,transparent)] text-[var(--series-1)]">
          <Lock size={18} strokeWidth={2.25} />
        </div>
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Sign in</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">Password required to make changes.</p>
        </div>

        <div className="w-full">
          <input
            aria-label="Password"
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder="Password"
            className="h-11 w-full rounded-xl border border-[var(--border-hairline)] bg-white px-4 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--series-1)]"
          />
          {error && <p className="mt-2 text-left text-xs font-medium text-[var(--status-critical)]">{error}</p>}
        </div>

        <button
          onClick={submit}
          disabled={submitting || !password}
          className="h-11 w-full rounded-xl bg-[var(--series-1)] text-sm font-semibold text-white shadow-md transition-[background-color,box-shadow,filter,scale] hover:brightness-110 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Signing in…" : "Sign in"}
        </button>
      </CardContent>
    </Card>
  );
}
