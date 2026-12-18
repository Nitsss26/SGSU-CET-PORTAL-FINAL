"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, CheckCircle2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { api, ApiError } from "@/lib/client-api";
import { buildTrackingPayload, trackEvent } from "@/lib/analytics";
import { forgotPasswordSchema, loginSchema, resetPasswordSchema, safeNextPath, signupSchema, type LoginInput, type SignupInput, type SignupFormValues } from "@/lib/validation/auth";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Alert } from "@/components/ui/states";
import { cn } from "@/lib/utils";

/** Inputs on the auth pages are a little taller for comfortable typing and tapping. */
const AUTH_INPUT = "h-11 text-[15px]";

function PasswordInput({ className, ...props }: React.ComponentProps<typeof Input>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className={cn(AUTH_INPUT, "pr-11", className)} />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function withNext(path: string, next?: string) {
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

export function LoginForm({ next, expired }: { next?: string; expired?: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const loginPayload = buildTrackingPayload({
      email: values.email.includes("@") ? values.email : undefined,
      applicationNumber: !values.email.includes("@") ? values.email : undefined,
    });
    trackEvent("login_submit", loginPayload);
    try {
      const { user, mustChangePassword } = await api<{ user: { role: string }; mustChangePassword?: boolean }>("/api/auth/login", { method: "POST", json: values });
      trackEvent("login_success", { ...loginPayload, user_role: user.role });
      const fallback = user.role === "ADMIN" ? "/admin" : user.role === "CONTRIBUTOR" ? "/contributor" : "/student";
      const target = safeNextPath(next, fallback);
      // CET temporary passwords must be replaced at the first login.
      window.location.assign(mustChangePassword ? `/cet/set-password?next=${encodeURIComponent(target)}` : target);
    } catch (e) {
      const msg = (e as ApiError).message;
      trackEvent("login_error", { ...loginPayload, message: msg });
      setError(msg);
    }
  });

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight">Sign in</h1>
        <p className="text-[15px] text-muted-foreground">Welcome back. Use your email (or CET Login ID) and password.</p>
      </div>
      {expired && <Alert variant="warning">Your session has ended. Please sign in again to continue.</Alert>}
      {(next?.startsWith("/exam/") || next?.startsWith("/student/exams")) && <Alert variant="info">Sign in to continue to your examination. New here? Register for SGSU CET first — your Login ID and password are emailed after payment.</Alert>}
      {error && <Alert variant="danger">{error}</Alert>}
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Email or Login ID" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="text" autoComplete="username" autoFocus placeholder="you@example.com or SGSUCET2026…" className={AUTH_INPUT} aria-invalid={!!errors.email} {...form.register("email")} />
        </Field>
        {/* The reset link sits beside the label (not inside it) so the field's accessible name stays "Password". */}
        <div className="relative">
          <Field label="Password" htmlFor="password" error={errors.password?.message}>
            <PasswordInput id="password" autoComplete="current-password" aria-invalid={!!errors.password} {...form.register("password")} />
          </Field>
          <Link href="/forgot-password" className="absolute right-0 top-0 text-[13px] font-medium leading-none text-primary hover:underline dark:text-primary-soft-foreground">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
          Sign in
        </Button>
      </form>
      <p className="text-center text-[14.5px] text-muted-foreground">
        New to the portal?{" "}
        <Link href="/cet/register" className="font-medium text-primary hover:underline dark:text-primary-soft-foreground">
          Register for SGSU CET
        </Link>
      </p>
    </div>
  );
}

export function SignupForm({ next }: { next?: string }) {
  const [error, setError] = useState<string | null>(null);
  const form = useForm<SignupFormValues, unknown, SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: { fullName: "", email: "", mobile: "", enrollmentNumber: "", password: "", confirmPassword: "", institutionName: "", academicCategory: undefined as unknown as SignupInput["academicCategory"], passingYear12: "", branchId: "", academicYear: "", admissionYear: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const [branches, setBranches] = useState<{ id: string; name: string; code: string; durationYears: number; semestersPerYear: number }[]>([]);
  useEffect(() => {
    fetch("/api/public/branches")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setBranches(d.items ?? []))
      .catch(() => setBranches([]));
  }, []);
  const category = useWatch({ control: form.control, name: "academicCategory" });
  const branchId = useWatch({ control: form.control, name: "branchId" });
  const branch = branches.find((b) => b.id === branchId);
  const years = Array.from({ length: Math.min(4, branch?.durationYears ?? 4) }, (_, i) => i + 1);
  const thisYear = new Date().getFullYear();

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const signupPayload = buildTrackingPayload({
      fullName: values.fullName,
      email: values.email,
      phone: values.mobile,
      qualification: values.academicCategory,
      country: "IN",
    });
    trackEvent("signup_submit", { ...signupPayload, academic_category: values.academicCategory });
    try {
      await api("/api/auth/signup", { method: "POST", json: values });
      trackEvent(
        "signup_success",
        { ...signupPayload, academic_category: values.academicCategory },
        { name: "CompleteRegistration", params: { content_name: "Student Account", status: true } },
      );
      toast.success("Your account has been created.");
      window.location.assign(safeNextPath(next, "/student"));
    } catch (e) {
      const err = e as ApiError;
      trackEvent("signup_error", { ...signupPayload, message: err.message });
      if (err.code === "CONFLICT") form.setError(/enrollment/i.test(err.message) ? "enrollmentNumber" : "email", { message: err.message });
      else setError(err.message);
    }
  });

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-[26px] font-semibold tracking-tight">Create your student account</h1>
        <p className="text-[15px] text-muted-foreground">Register once and use the same account for every SGSU assessment.</p>
      </div>
      {error && <Alert variant="danger">{error}</Alert>}
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Academic Category" htmlFor="academicCategory" error={errors.academicCategory?.message} required hint="This decides which examinations you can see.">
          <Select id="academicCategory" defaultValue="" className={AUTH_INPUT} aria-invalid={!!errors.academicCategory} {...form.register("academicCategory")}>
            <option value="" disabled>Select your category</option>
            <option value="12th_passed">12th Passed</option>
            <option value="college">College Student (1st–4th Year)</option>
          </Select>
        </Field>
        <Field label="Full name" htmlFor="fullName" error={errors.fullName?.message} required>
          <Input id="fullName" autoComplete="name" placeholder="As on your school or college records" className={AUTH_INPUT} aria-invalid={!!errors.fullName} {...form.register("fullName")} />
        </Field>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field label="Email" htmlFor="email" error={errors.email?.message} required>
            <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" className={AUTH_INPUT} aria-invalid={!!errors.email} {...form.register("email")} />
          </Field>
          <Field label="Mobile number" htmlFor="mobile" error={errors.mobile?.message} required>
            <Input id="mobile" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" className={AUTH_INPUT} aria-invalid={!!errors.mobile} {...form.register("mobile")} />
          </Field>
        </div>
        {category === "12th_passed" && (
          <div className="grid items-start gap-4 sm:grid-cols-2" data-testid="signup-12th">
            <Field label="12th passing year" htmlFor="passingYear12" error={errors.passingYear12?.message} required>
              <Select id="passingYear12" className={AUTH_INPUT} aria-invalid={!!errors.passingYear12} {...form.register("passingYear12")}>
                <option value="">Select year</option>
                {Array.from({ length: 12 }, (_, i) => thisYear + 1 - i).map((y) => <option key={y} value={y}>{y}</option>)}
              </Select>
            </Field>
            <Field label="School name" htmlFor="institutionName" error={errors.institutionName?.message} hint="Optional">
              <Input id="institutionName" autoComplete="organization" className={AUTH_INPUT} {...form.register("institutionName")} />
            </Field>
            <Field label="Enrollment / Roll number" htmlFor="enrollmentNumber" error={errors.enrollmentNumber?.message} hint="If you have one" className="sm:col-span-2">
              <Input id="enrollmentNumber" autoComplete="off" className={cn(AUTH_INPUT, "uppercase")} {...form.register("enrollmentNumber")} />
            </Field>
          </div>
        )}
        {category === "college" && (
          <div className="space-y-4" data-testid="signup-college">
            <Field label="Enrollment / Roll number" htmlFor="enrollmentNumber" error={errors.enrollmentNumber?.message} hint="As given by your college. It appears on your examination screen." required>
              <Input id="enrollmentNumber" autoComplete="off" placeholder="e.g. SGSU2026CSE0125" className={cn(AUTH_INPUT, "uppercase")} aria-invalid={!!errors.enrollmentNumber} {...form.register("enrollmentNumber")} />
            </Field>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <Field label="Branch" htmlFor="branchId" error={errors.branchId?.message} required>
                <Select id="branchId" className={AUTH_INPUT} aria-invalid={!!errors.branchId} {...form.register("branchId")}>
                  <option value="">Select branch</option>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
                </Select>
              </Field>
              <Field label="Current Year" htmlFor="academicYear" error={errors.academicYear?.message} required>
                <Select id="academicYear" className={AUTH_INPUT} aria-invalid={!!errors.academicYear} {...form.register("academicYear")}>
                  <option value="">Select year</option>
                  {years.map((y) => <option key={y} value={y}>{["1st", "2nd", "3rd", "4th"][y - 1]} Year</option>)}
                </Select>
              </Field>
              <Field label="College name" htmlFor="institutionName" hint="Optional">
                <Input id="institutionName" autoComplete="organization" className={AUTH_INPUT} {...form.register("institutionName")} />
              </Field>
              <Field label="Admission year" htmlFor="admissionYear" hint="Optional">
                <Select id="admissionYear" className={AUTH_INPUT} {...form.register("admissionYear")}>
                  <option value="">Select year</option>
                  {Array.from({ length: 8 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y}</option>)}
                </Select>
              </Field>
            </div>
          </div>
        )}
        <div className="space-y-1.5">
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field label="Password" htmlFor="password" error={errors.password?.message} required>
              <PasswordInput id="password" autoComplete="new-password" aria-describedby="password-rule" aria-invalid={!!errors.password} {...form.register("password")} />
            </Field>
            <Field label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message} required>
              <PasswordInput id="confirmPassword" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} {...form.register("confirmPassword")} />
            </Field>
          </div>
          <p id="password-rule" className="text-xs text-muted-foreground">Use at least 8 characters, including a letter and a number.</p>
        </div>
        <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
          Create account
        </Button>
      </form>
      <p className="text-center text-[14.5px] text-muted-foreground">
        Already registered?{" "}
        <Link href={withNext("/login", next)} className="font-medium text-primary hover:underline dark:text-primary-soft-foreground">
          Sign in
        </Link>
      </p>
    </div>
  );
}

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const form = useForm<z.infer<typeof forgotPasswordSchema>>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: "" } });
  const [error, setError] = useState<string | null>(null);
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    trackEvent("forgot_password_submit");
    try {
      await api("/api/auth/forgot-password", { method: "POST", json: values });
      setSent(true);
    } catch (e) {
      setError((e as ApiError).message);
    }
  });
  if (sent)
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-success-soft text-success">
          <MailCheck className="size-6" />
        </div>
        <h1 className="text-xl font-semibold">Check your email</h1>
        <p className="text-sm text-muted-foreground">If an account exists for that address, we have sent a link to reset your password. The link expires in 60 minutes.</p>
        <p className="text-[14.5px] text-muted-foreground">Didn&apos;t receive it? Contact the SGSU CET Entrance Cell — they can issue a reset link for you.</p>
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-[24px] font-semibold tracking-tight">Reset your password</h1>
        <p className="text-sm text-muted-foreground">Enter your registered email and we&apos;ll send you a reset link.</p>
      </div>
      <Alert variant="info" title="CET students">Student passwords are sent in the registration email and cannot be reset here. Contact the SGSU CET Entrance Cell to resend your credentials.</Alert>
      {error && <Alert variant="danger">{error}</Alert>}
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" autoFocus {...form.register("email")} />
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={form.formState.isSubmitting}>
          Send reset link
        </Button>
      </form>
      <p className="text-center text-[14.5px]">
        <Link href="/login" className="font-medium text-primary hover:underline dark:text-primary-soft-foreground">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof resetPasswordSchema>>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { token, password: "", confirmPassword: "" } });
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      await api("/api/auth/reset-password", { method: "POST", json: values });
      setDone(true);
    } catch (e) {
      setError((e as ApiError).message);
    }
  });
  if (!token) return <Alert variant="danger" title="Invalid reset link">Open the link from your email again, or request a new one.</Alert>;
  if (done)
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-success-soft text-success">
          <CheckCircle2 className="size-6" />
        </div>
        <h1 className="text-xl font-semibold">Password updated</h1>
        <p className="text-sm text-muted-foreground">You have been signed out of all devices. Sign in with your new password.</p>
        <Button asChild className="w-full">
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    );
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-[24px] font-semibold tracking-tight">Choose a new password</h1>
        <p className="text-sm text-muted-foreground">Use at least 8 characters with a letter and a number.</p>
      </div>
      {error && <Alert variant="danger">{error}</Alert>}
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="New password" htmlFor="password" error={form.formState.errors.password?.message}>
          <PasswordInput id="password" autoComplete="new-password" {...form.register("password")} />
        </Field>
        <Field label="Confirm new password" htmlFor="confirmPassword" error={form.formState.errors.confirmPassword?.message}>
          <PasswordInput id="confirmPassword" autoComplete="new-password" {...form.register("confirmPassword")} />
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={form.formState.isSubmitting}>
          Update password
        </Button>
      </form>
    </div>
  );
}
