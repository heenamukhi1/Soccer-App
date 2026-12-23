import { CalendarDays, MessageSquareText, UserRound } from "lucide-react";
import Link from "next/link";

export default function ProfileSectionTabs({ active }: { active: "profile" | "calendar" | "feedback" }) {
  return (
    <nav className="profile-section-tabs" aria-label="Player profile sections">
      <Link className={active === "profile" ? "active" : ""} href="/profile" aria-current={active === "profile" ? "page" : undefined}>
        <UserRound size={15} /> Profile
      </Link>
      <Link className={active === "calendar" ? "active" : ""} href="/profile/calendar" aria-current={active === "calendar" ? "page" : undefined}>
        <CalendarDays size={15} /> Calendar
      </Link>
      <Link className={active === "feedback" ? "active" : ""} href="/profile/feedback" aria-current={active === "feedback" ? "page" : undefined}>
        <MessageSquareText size={15} /> Feedback
      </Link>
    </nav>
  );
}
