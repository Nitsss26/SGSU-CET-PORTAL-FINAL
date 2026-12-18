"use client";

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    fbq?: (...args: unknown[]) => void;
  }
}

export interface MetaEventOptions {
  name: string;
  params?: Record<string, unknown>;
  custom?: boolean;
}

export interface TrackingUserInput {
  applicationNumber?: string | null;
  paymentStatus?: string | null;
  registrationStatus?: string | null;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  fatherName?: string | null;
  motherName?: string | null;
  guardianMobile?: string | null;
  street?: string | null;
  city?: string | null;
  district?: string | null;
  region?: string | null;
  country?: string | null;
  postalCode?: string | null;
  course?: string | null;
  branch?: string | null;
  category?: string | null;
  qualification?: string | null;
}

function clean(v?: string | null): string | undefined {
  const s = v?.trim();
  return s ? s : undefined;
}

export function splitFullName(fullName?: string | null): { firstName?: string; lastName?: string } {
  const s = clean(fullName);
  if (!s) return {};
  const parts = s.split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0] };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

export function normalizePhone(phone?: string | null): string | undefined {
  const raw = clean(phone);
  if (!raw) return undefined;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (raw.startsWith("+")) return `+${digits}`;
  return digits || raw;
}

/**
 * Builds both flat GTM dataLayer keys and Google Ads Enhanced Conversions `user_data`
 * (Email, Phone, First Name, Last Name, Street, City, Region, Country, Postal Code)
 * plus SGSU CET application/parent/course fields for retargeting and conversion matching.
 */
export function buildTrackingPayload(input: TrackingUserInput): Record<string, unknown> {
  const split = splitFullName(input.fullName);
  const firstName = clean(input.firstName) ?? split.firstName;
  const lastName = clean(input.lastName) ?? split.lastName;
  const fullName = clean(input.fullName) ?? ([firstName, lastName].filter(Boolean).join(" ") || undefined);
  const email = clean(input.email)?.toLowerCase();
  const phone = normalizePhone(input.phone);
  const guardianMobile = normalizePhone(input.guardianMobile);
  const street = clean(input.street);
  const city = clean(input.city);
  const district = clean(input.district);
  const region = clean(input.region);
  const country = clean(input.country) ?? "IN";
  const postalCode = clean(input.postalCode);

  const address: Record<string, string> = { country };
  if (firstName) address.first_name = firstName;
  if (lastName) address.last_name = lastName;
  if (street) address.street = street;
  if (city) address.city = city;
  if (region) address.region = region;
  if (postalCode) address.postal_code = postalCode;

  const userData: Record<string, unknown> = { address };
  if (email) userData.email = email;
  if (phone) userData.phone_number = phone;

  const payload: Record<string, unknown> = {
    country,
    user_data: userData,
  };

  const fields: Record<string, string | undefined> = {
    application_number: clean(input.applicationNumber),
    payment_status: clean(input.paymentStatus),
    registration_status: clean(input.registrationStatus),
    email,
    phone,
    first_name: firstName,
    last_name: lastName,
    full_name: fullName,
    father_name: clean(input.fatherName),
    mother_name: clean(input.motherName),
    guardian_mobile: guardianMobile,
    street,
    city,
    district,
    region,
    postal_code: postalCode,
    course: clean(input.course),
    branch: clean(input.branch),
    category: clean(input.category),
    qualification: clean(input.qualification),
  };

  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) payload[k] = v;
  }

  return payload;
}

/**
 * Push a virtual page view to GTM dataLayer and Meta Pixel (if loaded).
 */
export function trackPageView(url: string, title: string) {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: "page_view",
    page_path: url,
    page_location: window.location.href,
    page_title: title,
  });
  if (typeof window.fbq === "function") {
    window.fbq("track", "PageView");
  }
}

/**
 * Push a custom event to GTM dataLayer and optionally fire a Meta Pixel standard/custom event.
 */
export function trackEvent(
  event: string,
  params?: Record<string, unknown>,
  metaEvent?: MetaEventOptions,
) {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event,
    page_path: window.location.pathname + window.location.search,
    page_title: document.title,
    ...params,
  });
  if (metaEvent && typeof window.fbq === "function") {
    window.fbq(metaEvent.custom ? "trackCustom" : "track", metaEvent.name, metaEvent.params ?? {});
  }
}

/**
 * Returns true the first time a given conversion key is seen in this browser session,
 * preventing duplicate conversion events if the user refreshes a /success page.
 */
export function markConversionOnce(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const storageKey = `sgsu_conv_${key}`;
    if (window.sessionStorage.getItem(storageKey)) return false;
    window.sessionStorage.setItem(storageKey, "1");
    return true;
  } catch {
    return true;
  }
}
