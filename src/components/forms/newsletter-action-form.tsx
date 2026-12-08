"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { HttpError, newsletterService, useLocaleConfig } from "@/lib/http";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function subscribeToHashChange(listener: () => void): () => void {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

function readToken(): string | null {
  return window.location.hash ? window.location.hash.slice(1) : null;
}

interface NewsletterActionFormProps {
  action: "confirm" | "unsubscribe";
}

export function NewsletterActionForm({ action }: NewsletterActionFormProps) {
  const t = useTranslations("newsletterPreferences");
  const localeConfig = useLocaleConfig();
  const token = useSyncExternalStore(
    subscribeToHashChange,
    readToken,
    () => null,
  );
  const [status, setStatus] = useState<
    "ready" | "submitting" | "success" | "invalid" | "error"
  >("ready");
  const submitting = useRef(false);
  const hasValidToken = token !== null && TOKEN_PATTERN.test(token);

  useEffect(() => {
    const tracker = document.querySelector(
      'script[src*="googletagmanager"], script[src*="facebook"], script[src*="chatwoot"], script[src*="helpdesk"]',
    );
    if (tracker) {
      // A client-side arrival can inherit a tracker-bearing document. Reload
      // once into the action-only document instead of trying to unload vendors.
      window.location.replace(window.location.href);
      return;
    }

    const navigation = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    if (navigation?.type === "back_forward") {
      // Returning to an abandoned action must not reuse its old credential.
      // Direct email links and explicit reloads keep their current token.
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
    }

    const isolateNavigation = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;
      const destination = new URL(anchor.href, window.location.href);
      event.preventDefault();
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
      // A full navigation also tears down every tracker and its listeners.
      window.location.assign(destination.href);
    };
    document.addEventListener("click", isolateNavigation, true);
    return () => document.removeEventListener("click", isolateNavigation, true);
  }, []);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (!hasValidToken || submitting.current) return;
    submitting.current = true;
    setStatus("submitting");
    try {
      await newsletterService[action](token, localeConfig);
      setStatus("success");
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
    } catch (error) {
      setStatus(
        error instanceof HttpError && error.statusCode === 410
          ? "invalid"
          : "error",
      );
    } finally {
      submitting.current = false;
    }
  }

  if (status === "success")
    return <p role="status">{t(`${action}.success`)}</p>;
  if (status === "invalid" || (token !== null && !hasValidToken)) {
    return <p role="alert">{t("invalid")}</p>;
  }
  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <p>{t(`${action}.description`)}</p>
      <Button
        type="submit"
        disabled={!hasValidToken || status === "submitting"}
      >
        {t(status === "submitting" ? "submitting" : `${action}.action`)}
      </Button>
      {status === "error" && (
        <p role="alert" className="text-destructive">
          {t("error")}
        </p>
      )}
    </form>
  );
}
