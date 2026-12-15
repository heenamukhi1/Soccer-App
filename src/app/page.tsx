import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ClipboardList,
  Dumbbell,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import SignInButton from "./sign-in-button";
import FeedbackButton from "./feedback-button";

const benefits = [
  {
    icon: Target,
    title: "Understand your performance",
    detail: "See your strengths and areas to improve, explained through the feedback you received.",
  },
  {
    icon: TrendingUp,
    title: "Focus on the right details",
    detail: "Get practical drills chosen to build the skills your coach wants you to develop.",
  },
  {
    icon: CalendarDays,
    title: "Make progress week by week",
    detail: "Turn your free time into a training schedule you can follow and track.",
  },
];

const steps = [
  {
    icon: ClipboardList,
    title: "Add your match feedback",
    detail: "Type in your coach's notes or upload a report or screenshot.",
  },
  {
    icon: Sparkles,
    title: "Get your player analysis",
    detail: "Review your strengths, development areas, and recommended drills.",
  },
  {
    icon: Dumbbell,
    title: "Put it into practice",
    detail: "Build a weekly plan around your availability and the equipment you have.",
  },
];

function LandingPage() {
  const googleConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim());

  return (
    <main className="workspace landing">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="NextLevel home">
          <span className="brand-mark" aria-hidden="true">
            <Activity size={20} strokeWidth={2.6} />
          </span>
          <span className="brand-name">Next<span>Level</span></span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="brand-tagline">PERFORMANCE STUDIO</span>
        </a>
        <nav className="landing-nav" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#your-plan">Your plan</a>
          <span className="landing-top-note">PLAYER DEVELOPMENT</span>
        </nav>
      </header>

      <section className="landing-hero" id="home">
        <div className="landing-copy">
          <div className="eyebrow"><span className="live-dot" /> BUILT AROUND YOUR GAME</div>
          <h1>Turn feedback into your <span>next edge.</span></h1>
          <p className="landing-lede">
            Know what you do well, what to work on, and how to train next. NextLevel turns your
            coach&apos;s match notes into a clear, personal development plan.
          </p>
          <div className="landing-actions">
            <SignInButton configured={googleConfigured} />
            <Link className="guest-preview-button" href="/guest">
              Try as a guest <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          {googleConfigured ? (
            <p className="landing-sign-in-note"><ShieldCheck size={14} /> Secure sign-in with Google <span>·</span> Your plan stays yours</p>
          ) : (
            <p className="landing-sign-in-setup" role="status">
              Supabase sign-in is not configured. Add NEXT_PUBLIC_SUPABASE_URL and
              NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local, enable Google in Supabase Auth,
              and add the local callback URL. Then restart the app.
            </p>
          )}
          <a className="landing-how-link" href="#how-it-works">
            See how your plan comes together <ArrowRight size={14} aria-hidden="true" />
          </a>
        </div>

        <aside className="landing-preview" id="your-plan" aria-label="Illustrative example player development plan">
          <div className="preview-orbit preview-orbit-one" />
          <div className="preview-orbit preview-orbit-two" />
          <div className="preview-topline">
            <span className="preview-icon"><Activity size={16} /></span>
            <span>PLAYER DEVELOPMENT PLAN</span>
            <span className="preview-live"><i /> SAMPLE</span>
          </div>
          <div className="preview-context">
            <span className="preview-context-label">MATCH REVIEW</span>
            <span>Example analysis · Central midfielder</span>
          </div>
          <div className="preview-summary">
            <div className="preview-rating">
              <div className="preview-score">8.4<span>/10</span></div>
              <div><strong>A strong foundation</strong><small>Example overall rating</small></div>
            </div>
            <div className="preview-rating-meter" aria-hidden="true"><span /></div>
          </div>
          <div className="preview-insight-grid">
            <div className="preview-insight preview-insight-positive">
              <span><Check size={13} aria-hidden="true" /> STRENGTH</span>
              <strong>Scanning before receiving</strong>
              <small>Recognize space and make quicker decisions.</small>
            </div>
            <div className="preview-insight preview-insight-focus">
              <span><Target size={13} aria-hidden="true" /> DEVELOPMENT FOCUS</span>
              <strong>First touch under pressure</strong>
              <small>Build control when space is limited.</small>
            </div>
          </div>
          <div className="preview-drills">
            <div className="preview-drills-heading">
              <span><Dumbbell size={14} aria-hidden="true" /> RECOMMENDED DRILLS</span>
              <span>02</span>
            </div>
            <div className="preview-drill-row"><span>01</span><strong>Receive, turn &amp; play</strong><ArrowUpRight size={14} aria-hidden="true" /></div>
            <div className="preview-drill-row"><span>02</span><strong>First touch through gates</strong><ArrowUpRight size={14} aria-hidden="true" /></div>
          </div>
          <div className="preview-schedule">
            <span className="preview-schedule-icon"><CalendarDays size={15} aria-hidden="true" /></span>
            <div><strong>Ready for your week</strong><small>Plan sessions around your time and equipment</small></div>
            <span className="preview-schedule-status">PERSONALIZED</span>
          </div>
          <p className="preview-disclaimer">Illustrative example — your results reflect your own feedback.</p>
        </aside>
      </section>

      <section className="landing-proof-strip" aria-label="What your plan includes">
        <span className="proof-strip-label">A PLAN THAT CONNECTS THE DOTS</span>
        <span><Check size={14} aria-hidden="true" /> Match-specific insights</span>
        <span><Check size={14} aria-hidden="true" /> Focused drills</span>
        <span><Check size={14} aria-hidden="true" /> A schedule that fits your week</span>
      </section>

      <section className="landing-steps" id="how-it-works" aria-labelledby="steps-title">
        <div className="landing-section-heading">
          <span className="section-kicker">FROM REVIEW TO ROUTINE</span>
          <h2 id="steps-title">A clearer next step, in three moves.</h2>
          <p>Turn feedback you already have into training you can actually use.</p>
        </div>
        <div className="landing-step-grid">
          {steps.map(({ icon: Icon, title, detail }, index) => (
            <article className="landing-step-card" key={title}>
              <div className="landing-step-topline">
                <span className="landing-step-icon"><Icon size={18} aria-hidden="true" /></span>
                <span>STEP 0{index + 1}</span>
              </div>
              <h3>{title}</h3>
              <p>{detail}</p>
              {index < steps.length - 1 && <ArrowRight className="landing-step-arrow" size={16} aria-hidden="true" />}
            </article>
          ))}
        </div>
      </section>

      <section className="landing-benefits" aria-labelledby="benefits-title">
        <div className="landing-section-heading">
          <span className="section-kicker">MADE FOR YOUR DEVELOPMENT</span>
          <h2 id="benefits-title">Less guessing. More purposeful training.</h2>
          <p>Keep your feedback, training priorities, and progress moving in the same direction.</p>
        </div>
        <div className="benefit-grid">
          {benefits.map(({ icon: Icon, title, detail }, index) => (
            <article className="benefit-card" key={title}>
              <span className="benefit-number">0{index + 1}</span>
              <span className="benefit-icon"><Icon size={18} /></span>
              <h3>{title}</h3>
              <p>{detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-bottom">
        <div>
          <span className="section-kicker">HELP US KEEP IMPROVING</span>
          <h2>Have an idea for NextLevel?</h2>
          <p>Your feedback helps us make the app more useful for players.</p>
        </div>
        <div className="landing-bottom-actions">
          <FeedbackButton />
        </div>
      </section>

      <footer className="page-footer">
        <span>NextLevel <span>PERFORMANCE STUDIO</span></span>
        <span>BETTER SESSIONS. BETTER PLAYERS.</span>
      </footer>
    </main>
  );
}

export default function Home() {
  return <LandingPage />;
}
