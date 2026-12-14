"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, type ApiError } from "@/lib/client-api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/states";

/** First login with a CET temporary password: the student must choose a new password. */
export function SetPasswordForm({ next }: { next: string }) {
  const router = useRouter();
  const [v, setV] = useState({ currentPassword: "", password: "", confirmPassword: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await api("/api/auth/change-password", { method: "POST", json: v });
      router.replace(next);
      router.refresh();
    } catch (x) {
      setErr((x as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>Set your new password</CardTitle>
        <CardDescription>Choose a new password for your account. Use at least 8 characters with a letter and a number.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4" data-testid="set-password-form">
          {err && <Alert variant="danger">{err}</Alert>}
          <Field label="Current password" htmlFor="cur"><PasswordInput id="cur" autoComplete="current-password" value={v.currentPassword} onChange={(e) => setV({ ...v, currentPassword: e.target.value })} /></Field>
          <Field label="New password" htmlFor="np"><PasswordInput id="np" autoComplete="new-password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} /></Field>
          <Field label="Confirm new password" htmlFor="cp"><PasswordInput id="cp" autoComplete="new-password" value={v.confirmPassword} onChange={(e) => setV({ ...v, confirmPassword: e.target.value })} /></Field>
          <Button type="submit" className="w-full" loading={busy}>Save password &amp; continue</Button>
        </form>
      </CardContent>
    </Card>
  );
}
