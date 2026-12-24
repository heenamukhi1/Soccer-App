import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Dumbbell,
  Target,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import SignInButton from "../sign-in-button";
import GuestAnalysisTrial from "./GuestAnalysisTrial";

const sampleStrengths = [
  {
    title: "Scanning before receiving",
    detail: "You checked your shoulder early and found forward passing options.",
  },
  {
    title: "Composure in possession",
    detail: "You kept the ball moving under pressure and supported teammates.",
  },
];

const sampleFocus = [
  {
    title: "First touch under pressure",
    detail: "Open your body before the pass arrives to create more space for your next action.",
  },
  {
    title: "Using your weaker foot",
    detail: "Build confidence by taking your first touch and making short passes with both feet.",
  },
];

const sampleDrills = [
  {
    name: "Receive, turn & play",
    detail: "Practice checking your shoulder, receiving on the back foot, and turning into space.",
  },
  {
    name: "First touch through gates",
    detail: "Guide your first touch through a cone gate, alternating feet and approach angles.",
  },
  {
    name: "Two-touch passing",
    detail: "Build comfort on your weaker foot with controlled first touches and accurate passes.",
  },
];

export default function GuestPage() {
  const googleConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim());

  return (
    <main className="workspace guest-demo">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="NextLevel home">
          <span className="brand-mark" aria-hidden="true">
            <Activity size={20} strokeWidth={2.6} />
          </span>
          <span className="brand-name">Next<span>Level</span></span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="brand-tagline">PERFORMANCE STUDIO</span>
        </Link>
        <Link className="guest-back-link" href="/">
          <ArrowLeft size={14} aria-hidden="true" /> Back to home
        </Link>
      </header>

      <section className="guest-heading">
        <div>
          <span className="guest-kicker"><span /> GUEST PREVIEW · SAMPLE PLAYER PLAN</span>
          <h1>See how feedback becomes <span>your next step.</span></h1>
          <p>Explore an example plan for a central midfielder. This preview uses sample data only.</p>
        </div>
        <div className="guest-rating-card" aria-label="Example match rating 8.4 out of 10">
          <span>EXAMPLE MATCH RATING</span>
          <strong>8.4<small> / 10</small></strong>
          <span className="guest-rating-note"><TrendingUp size={13} /> A strong foundation</span>
        </div>
      </section>

      <p className="guest-notice" role="note">
        This sample shows the format. Try a real analysis with your own coach feedback below—no account is needed.
      </p>

      <GuestAnalysisTrial />

      <section className="guest-demo-grid" aria-label="Sample player development plan">
        <article className="guest-card guest-feedback">
          <div className="guest-card-heading">
            <span className="guest-card-icon"><Activity size={16} /></span>
            <div><span>EXAMPLE MATCH REVIEW</span><h2>Coach&apos;s feedback</h2></div>
          </div>
          <blockquote>
            “Good awareness before receiving and you kept possession well. Work on opening up
            your first touch when pressed, and look to use your left foot to play forward sooner.”
          </blockquote>
          <div className="guest-player-tag"><span>PLAYER</span> Central midfielder · U16</div>
        </article>

        <article className="guest-card">
          <div className="guest-card-heading">
            <span className="guest-card-icon guest-positive"><Check size={16} /></span>
            <div><span>BUILD ON THESE</span><h2>What went well</h2></div>
          </div>
          <ul className="guest-insight-list">
            {sampleStrengths.map((item) => (
              <li key={item.title}>
                <strong>{item.title}</strong>
                <p>{item.detail}</p>
              </li>
            ))}
          </ul>
        </article>

        <article className="guest-card">
          <div className="guest-card-heading">
            <span className="guest-card-icon guest-focus"><Target size={16} /></span>
            <div><span>FOCUS YOUR TRAINING</span><h2>Next areas to develop</h2></div>
          </div>
          <ul className="guest-insight-list">
            {sampleFocus.map((item) => (
              <li key={item.title}>
                <strong>{item.title}</strong>
                <p>{item.detail}</p>
              </li>
            ))}
          </ul>
        </article>

        <article className="guest-card guest-drill-card">
          <div className="guest-card-heading">
            <span className="guest-card-icon guest-drill-icon"><Dumbbell size={16} /></span>
            <div><span>PUT IT INTO PRACTICE</span><h2>Recommended drills</h2></div>
          </div>
          <div className="guest-drill-list">
            {sampleDrills.map((drill, index) => (
              <details className="guest-drill" key={drill.name}>
                <summary>
                  <span className="guest-drill-number">0{index + 1}</span>
                  <strong>{drill.name}</strong>
                  <ArrowRight size={15} aria-hidden="true" />
                </summary>
                <p>{drill.detail}</p>
              </details>
            ))}
          </div>
          <div className="guest-schedule-note">
            <CalendarDays size={16} aria-hidden="true" />
            <span>A personalized weekly schedule can be built around your availability.</span>
          </div>
        </article>
      </section>

      <section className="guest-sign-up">
        <div>
          <span>READY TO MAKE IT YOURS?</span>
          <h2>Want a plan built around your game?</h2>
          <p>Try up to four real analyses free, then create an account to save your progress.</p>
        </div>
        <SignInButton configured={googleConfigured} />
      </section>
      <footer className="page-footer">
        <span>NextLevel <span>PERFORMANCE STUDIO</span></span>
        <span>GUEST PREVIEW · SAMPLE DATA</span>
      </footer>
    </main>
  );
}
