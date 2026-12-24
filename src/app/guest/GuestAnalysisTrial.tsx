"use client";

import { ArrowRight, Check, LoaderCircle, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type AnalysisResult = {
  rating: number;
  strengths: { name: string; detail: string }[];
  weaknesses: { name: string; detail: string }[];
  drills: string[];
  videoNotesUsed?: number;
};

type Quota = { used: number; remaining: number; limit: number };

function isAnalysisResult(value: unknown): value is AnalysisResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  return typeof result.rating === "number"
    && Array.isArray(result.strengths)
    && Array.isArray(result.weaknesses)
    && Array.isArray(result.drills)
    && result.strengths.length === 3
    && result.weaknesses.length === 3
    && result.drills.length === 3;
}

export default function GuestAnalysisTrial() {
  const [quota, setQuota] = useState<Quota>({ used: 0, remaining: 4, limit: 4 });
  const [loadingQuota, setLoadingQuota] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [feedback, setFeedback] = useState("");
  const [assessment, setAssessment] = useState("");
  const [age, setAge] = useState("");
  const [position, setPosition] = useState("");
  const [preferredFoot, setPreferredFoot] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/analyze?guestQuota=1")
      .then(async (response) => {
        const data: unknown = await response.json();
        if (!response.ok) {
          if (response.status === 429 && typeof data === "object" && data !== null && "guestTrial" in data) {
            const latestQuota = data.guestTrial;
            if (typeof latestQuota === "object" && latestQuota !== null
              && "used" in latestQuota && typeof latestQuota.used === "number"
              && "remaining" in latestQuota && typeof latestQuota.remaining === "number"
              && "limit" in latestQuota && typeof latestQuota.limit === "number") {
              setQuota(latestQuota as Quota);
            }
          }
          const message = typeof data === "object" && data !== null && "error" in data
            ? String(data.error)
            : "Could not check your free analyses.";
          throw new Error(message);
        }
        if (active && typeof data === "object" && data !== null && "remaining" in data) {
          setQuota(data as Quota);
        }
      })
      .catch((quotaError: unknown) => {
        if (active) setError(quotaError instanceof Error ? quotaError.message : "Could not check your free analyses.");
      })
      .finally(() => {
        if (active) setLoadingQuota(false);
      });
    return () => { active = false; };
  }, []);

  async function analyze(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAnalyzing(true);
    setError("");
    setResult(null);
    try {
      const playerProfile = [
        age ? `Age: ${age}` : null,
        position ? `Positions: ${position}` : null,
        preferredFoot ? `Preferred foot: ${preferredFoot}` : null,
      ].filter(Boolean).join("\n") || "Player profile not provided";
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestTrial: true,
          playerProfile,
          matchNotes: feedback,
          playerAssessment: assessment,
          trainingAvailability: [],
          trainingEquipment: [],
        }),
      });
      const data: unknown = await response.json();
      if (!response.ok) {
        const message = typeof data === "object" && data !== null && "error" in data
          ? String(data.error)
          : "Analysis failed. Please try again.";
        throw new Error(message);
      }
      if (!isAnalysisResult(data)) throw new Error("The analysis could not be displayed. Please try again.");
      setResult(data);
      if ("guestTrial" in data && typeof data.guestTrial === "object" && data.guestTrial !== null) {
        setQuota(data.guestTrial as Quota);
      } else {
        setQuota((current) => ({ ...current, used: current.used + 1, remaining: Math.max(0, current.remaining - 1) }));
      }
    } catch (analysisError) {
      setError(analysisError instanceof Error ? analysisError.message : "Analysis failed. Please try again.");
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <section className="guest-trial" id="try-analysis" aria-labelledby="guest-trial-title">
      <div className="guest-trial-heading">
        <div>
          <span className="section-kicker">TRY IT WITH YOUR OWN FEEDBACK</span>
          <h2 id="guest-trial-title">See what your next plan could look like.</h2>
          <p>Try a real analysis with your coach&apos;s notes. No account needed.</p>
        </div>
        <span className="guest-trial-quota" role="status">
          {loadingQuota ? "Checking free analyses…" : `${quota.remaining} of ${quota.limit} free analyses left`}
        </span>
      </div>

      {quota.remaining > 0 ? (
        <form className="guest-trial-form" onSubmit={analyze}>
          <div className="guest-trial-profile">
            <label>Age (optional)<input type="number" min="5" max="100" value={age} onChange={(event) => setAge(event.target.value)} /></label>
            <label>Position (optional)<input value={position} onChange={(event) => setPosition(event.target.value)} placeholder="e.g. midfielder" /></label>
            <label>Preferred foot (optional)
              <select value={preferredFoot} onChange={(event) => setPreferredFoot(event.target.value)}>
                <option value="">Not specified</option><option>Right</option><option>Left</option><option>Both</option>
              </select>
            </label>
          </div>
          <label className="guest-trial-field">
            <span>Coach&apos;s match feedback</span>
            <textarea value={feedback} onChange={(event) => setFeedback(event.target.value)} maxLength={10_000} required
              placeholder="Paste or type feedback from your coach. For example: Strong movement off the ball; work on receiving under pressure and playing forward with your weaker foot." />
          </label>
          <label className="guest-trial-field">
            <span>Your perspective <small>(optional)</small></span>
            <textarea value={assessment} onChange={(event) => setAssessment(event.target.value)} maxLength={10_000}
              placeholder="What felt easy or challenging in the game?" />
          </label>
          <div className="guest-trial-submit-row">
            <p><Check size={14} /> Your notes are sent to Gemini for this analysis and aren&apos;t saved to an account.</p>
            <button className="analyze-button guest-trial-submit" type="submit" disabled={analyzing || loadingQuota || !feedback.trim()}>
              {analyzing ? <LoaderCircle className="event-feedback-spinner" size={16} /> : <Sparkles size={16} />}
              <span>{analyzing ? "Preparing your plan…" : "Analyze my feedback"}</span>
              {!analyzing && <ArrowRight size={16} />}
            </button>
          </div>
          {error && <p className="analysis-error" role="alert">{error}</p>}
        </form>
      ) : (
        <div className="guest-trial-limit">
          <p>You&apos;ve used all four free analyses on this browser. Sign in to save your plan and keep building on your progress.</p>
          <Link className="library-return-button" href="/"><span>Create an account</span><ArrowRight size={15} /></Link>
        </div>
      )}

      {result && (
        <div className="guest-trial-result" aria-live="polite">
          <div className="guest-trial-result-heading">
            <div><span className="section-kicker">YOUR LIVE ANALYSIS</span><h3>Your next steps</h3></div>
            <strong>{result.rating.toFixed(1)}<small> / 10</small></strong>
          </div>
          <div className="guest-trial-result-grid">
            <article><h4><Check size={14} /> Strengths</h4><ul>{result.strengths.map((item, index) => <li key={`${item.name}-${index}`}><strong>{item.name}</strong><p>{item.detail}</p></li>)}</ul></article>
            <article><h4>Development focus</h4><ul>{result.weaknesses.map((item, index) => <li key={`${item.name}-${index}`}><strong>{item.name}</strong><p>{item.detail}</p></li>)}</ul></article>
            <article><h4>Try these drills</h4><ul>{result.drills.map((drill, index) => <li key={`${drill}-${index}`}><strong>{drill}</strong></li>)}</ul></article>
          </div>
          <p className="guest-trial-result-disclaimer">AI-generated coaching ideas are a starting point. Review them with your coach and adapt them to your needs.</p>
        </div>
      )}
    </section>
  );
}
