import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Activity } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import AccountTypeForm from "./AccountTypeForm";

async function ProtectedAccountType() {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) redirect("/");

  return <AccountTypeForm />;
}

export default function AccountTypePage() {
  return (
    <main className="workspace account-type-page">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="NextLevel home">
          <span className="brand-mark" aria-hidden="true"><Activity size={20} strokeWidth={2.6} /></span>
          <span className="brand-name">Next<span>Level</span></span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="brand-tagline">PERFORMANCE STUDIO</span>
        </Link>
      </header>
      <Suspense fallback={<div className="auth-loading" role="status">Loading your account...</div>}>
        <ProtectedAccountType />
      </Suspense>
    </main>
  );
}
