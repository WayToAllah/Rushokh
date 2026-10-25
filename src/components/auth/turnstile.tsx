"use client";
import Script from "next/script";

/** Cloudflare Turnstile: a quiet check against automated signups (usually needs no clicks). Appears only if configured */
export function Turnstile({ siteKey, action }: { siteKey?: string; action: string }) {
  if (!siteKey) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?hl=ar" async defer />
      <div className="cf-turnstile min-h-[65px]" data-sitekey={siteKey} data-action={action} data-language="ar" data-theme="light" />
    </>
  );
}
