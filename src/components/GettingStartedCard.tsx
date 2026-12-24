"use client";

import { ArrowRight, Check, Circle } from "lucide-react";
import Link from "next/link";
import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import type { SetupStep } from "@/lib/getting-started.mjs";

const PREFERENCE_CHANGE_EVENT = "nextlevel-preference-change";
const sessionDismissedPreferences = new Set<string>();

function subscribeToPreference(storageKey: string, onChange: () => void) {
  const onStorageChange = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorageChange);
  window.addEventListener(PREFERENCE_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorageChange);
    window.removeEventListener(PREFERENCE_CHANGE_EVENT, onChange);
  };
}

function getPreferenceSnapshot(storageKey: string) {
  if (sessionDismissedPreferences.has(storageKey)) return true;
  try {
    return window.localStorage.getItem(storageKey) === "dismissed";
  } catch (error) {
    console.error("[getting-started] Could not read preference", error);
    return false;
  }
}

function getServerPreferenceSnapshot() {
  return false;
}

function useDismissedPreference(storageKey: string) {
  const subscribe = useCallback(
    (onChange: () => void) => subscribeToPreference(storageKey, onChange),
    [storageKey],
  );
  const getSnapshot = useCallback(() => getPreferenceSnapshot(storageKey), [storageKey]);
  return useSyncExternalStore(subscribe, getSnapshot, getServerPreferenceSnapshot);
}

function saveDismissedPreference(storageKey: string) {
  sessionDismissedPreferences.add(storageKey);
  try {
    window.localStorage.setItem(storageKey, "dismissed");
  } catch (error) {
    console.error("[getting-started] Could not save preference", error);
  }
  window.dispatchEvent(new Event(PREFERENCE_CHANGE_EVENT));
}

export function GettingStartedCard({
  title,
  description,
  steps,
  storageKey,
}: {
  title: string;
  description: string;
  steps: SetupStep[];
  storageKey: string;
}) {
  const dismissed = useDismissedPreference(storageKey);

  if (dismissed || !steps.some((step) => step.status !== "complete")) return null;

  return (
    <section className="getting-started" aria-labelledby={`${storageKey}-title`}>
      <div className="getting-started-heading">
        <div>
          <span className="section-kicker">A FEW SIMPLE STEPS</span>
          <h2 id={`${storageKey}-title`}>{title}</h2>
          <p>{description}</p>
        </div>
        <button className="getting-started-dismiss" type="button" onClick={() => saveDismissedPreference(storageKey)}>
          Dismiss
        </button>
      </div>
      <ol className="getting-started-steps">
        {steps.map((step) => (
          <li className={`getting-started-step ${step.status}`} key={step.id}>
            <span className="getting-started-status" aria-hidden="true">
              {step.status === "complete" ? <Check size={14} /> : <Circle size={13} />}
            </span>
            <div className="getting-started-copy">
              <div className="getting-started-title-row">
                <strong>{step.title}</strong>
                <span>{step.status === "complete" ? "Done" : step.status === "optional" ? "Optional" : "Next"}</span>
              </div>
              <p>{step.description}</p>
            </div>
            {step.href && step.status !== "complete" && (
              <Link className="getting-started-action" href={step.href}>
                {step.actionLabel} <ArrowRight size={14} />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function DismissibleHint({
  storageKey,
  children,
}: {
  storageKey: string;
  children: ReactNode;
}) {
  const dismissed = useDismissedPreference(storageKey);

  if (dismissed) return null;

  return (
    <aside className="feature-hint" role="note">
      <p>{children}</p>
      <button type="button" onClick={() => saveDismissedPreference(storageKey)} aria-label="Dismiss this tip">×</button>
    </aside>
  );
}
