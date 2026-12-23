import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const { data: { user } } = await supabase.auth.getUser();

      if (user) {
        const { data: account, error: roleError } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id)
          .maybeSingle();

        if (roleError) {
          console.error("[auth/callback] Could not load account role", roleError);
          return NextResponse.redirect(`${origin}/?error=auth`);
        }

        if (!account) {
          return NextResponse.redirect(`${origin}/account-type`);
        }

        if (account.role === "coach") {
          return NextResponse.redirect(`${origin}/coach`);
        }

        const { data: profile, error: profileError } = await supabase
          .from("player_profiles")
          .select("user_id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (profileError) {
          console.error("[auth/callback] Could not load player profile", profileError);
          return NextResponse.redirect(`${origin}/?error=auth`);
        }

        return NextResponse.redirect(`${origin}${profile ? "/welcome-back" : "/profile"}`);
      }
    }
  }

  return NextResponse.redirect(`${origin}/?error=auth`);
}
