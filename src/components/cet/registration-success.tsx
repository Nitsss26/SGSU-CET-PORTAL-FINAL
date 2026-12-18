"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Home, LogIn } from "lucide-react";
import { buildTrackingPayload, markConversionOnce, trackEvent } from "@/lib/analytics";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/states";

interface RegSuccessData {
  applicationNumber: string;
  email: string;
  emailStatus: string;
  fullName?: string;
  phone?: string;
  fatherName?: string;
  motherName?: string;
  guardianMobile?: string;
  street?: string;
  city?: string;
  district?: string;
  region?: string;
  country?: string;
  postalCode?: string;
  course?: string;
  branch?: string;
  category?: string;
  qualification?: string;
  paymentStatus?: string;
}

const STORAGE_KEY = "sgsu_cet_reg_success";

export function CetRegistrationSuccess({ appParam }: { appParam?: string }) {
  const [data, setData] = useState<RegSuccessData | null>(null);

  useEffect(() => {
    let parsed: RegSuccessData | null = null;
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEY);
      if (raw) parsed = JSON.parse(raw) as RegSuccessData;
    } catch {
      parsed = null;
    }

    const appNo = parsed?.applicationNumber || appParam || "";
    const resolved: RegSuccessData | null = appNo
      ? {
          ...parsed,
          applicationNumber: appNo,
          email: parsed?.email || "your registered email",
          emailStatus: parsed?.emailStatus || "sent",
          paymentStatus: parsed?.paymentStatus || "pending",
        }
      : null;

    setData(resolved);

    if (resolved && markConversionOnce(`cet_reg_${resolved.applicationNumber}`)) {
      const tracking = buildTrackingPayload({
        applicationNumber: resolved.applicationNumber,
        paymentStatus: resolved.paymentStatus ?? "pending",
        registrationStatus: "completed",
        fullName: resolved.fullName,
        email: parsed?.email,
        phone: resolved.phone,
        fatherName: resolved.fatherName,
        motherName: resolved.motherName,
        guardianMobile: resolved.guardianMobile,
        street: resolved.street,
        city: resolved.city,
        district: resolved.district,
        region: resolved.region,
        country: resolved.country ?? "IN",
        postalCode: resolved.postalCode,
        course: resolved.course,
        branch: resolved.branch,
        category: resolved.category,
        qualification: resolved.qualification,
      });

      trackEvent("cet_registration_complete", tracking, {
        name: "CompleteRegistration",
        params: {
          content_name: resolved.course || "SGSU-CET",
          status: true,
          application_number: resolved.applicationNumber,
        },
      });
      trackEvent("generate_lead", tracking, {
        name: "Lead",
        params: {
          content_name: resolved.course || "SGSU-CET",
          application_number: resolved.applicationNumber,
        },
      });
    }
  }, [appParam]);

  return (
    <Card data-testid="registration-success" className="mx-auto max-w-2xl">
      <CardContent className="space-y-5 pt-6 text-center">
        <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">REGISTRATION SUCCESSFUL!</h1>
          <p className="mt-1 text-muted-foreground">Your SGSU CET registration has been completed successfully.</p>
        </div>
        <Alert
          variant={data?.emailStatus === "failed" ? "warning" : "success"}
          title={
            data?.emailStatus === "failed"
              ? "We could not send the email"
              : "Your Login Credentials Have Been Sent to Your Registered Email Address."
          }
        >
          {data?.emailStatus === "failed"
            ? "Your registration is saved. Contact the CET Entrance Cell to receive your login credentials."
            : "Please check your inbox (and Spam / Promotions) and log in to complete your examination booking."}
        </Alert>
        {data && (
          <dl className="mx-auto grid max-w-md gap-2 text-left text-sm">
            {[
              ["Application Number", data.applicationNumber],
              ["Registered Email", data.email],
              ["Registration Status", "Completed"],
              ["Payment Status", "Pending"],
              ["Examination Booking", "Pending"],
            ].map(([k, val]) => (
              <div key={k} className="flex justify-between gap-3 border-b py-1.5">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-semibold" data-testid={k === "Application Number" ? "application-number" : undefined}>
                  {val}
                </dd>
              </div>
            ))}
          </dl>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild size="lg">
            <Link href="/login">
              <LogIn /> Go to Login
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/">
              <Home /> Back to Home
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
