import { Activity, ArrowLeftRight, MessageSquareText } from "lucide-react";
import Link from "next/link";
import PlayerToolsNav from "@/components/PlayerToolsNav";
import type { FeedbackMessage } from "@/components/FeedbackTimeline";
import FeedbackTimeline from "@/components/FeedbackTimeline";
import SignOutButton from "@/app/sign-out-button";

export default function PlayerFeedback({
  messages,
  canSwitchToCoach,
}: {
  messages: FeedbackMessage[];
  canSwitchToCoach: boolean;
}) {
  return (
    <main className="workspace profile-page">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="NextLevel home">
          <span className="brand-mark" aria-hidden="true"><Activity size={20} strokeWidth={2.6} /></span>
          <span className="brand-name">Next<span>Level</span></span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="brand-tagline">PLAYER STUDIO</span>
        </Link>
        <div className="topbar-right">
          {canSwitchToCoach && <Link className="coach-switch-button" href="/coach"><ArrowLeftRight size={15} /> Coach view</Link>}
          <SignOutButton />
        </div>
      </header>
      <PlayerToolsNav activeTool="feedback" />
      <section className="player-calendar-heading">
        <div className="eyebrow"><span className="live-dot" /> COACH CONVERSATIONS</div>
        <h1>Your <span>feedback.</span></h1>
        <p>Notes and voice messages your coaches have shared with you.</p>
      </section>
      <section className="player-feedback-panel">
        <div className="player-feedback-panel-heading">
          <div>
            <span className="section-kicker">YOUR DEVELOPMENT</span>
            <h2><MessageSquareText size={18} /> Recent feedback</h2>
          </div>
          <span className="feedback-count">{messages.length} {messages.length === 1 ? "message" : "messages"}</span>
        </div>
        <FeedbackTimeline messages={messages} emptyMessage="Feedback from your teams will appear here." />
      </section>
    </main>
  );
}
