import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return response;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { data: { user } } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const protectedRoutes = [
    "/account-type",
    "/coach",
    "/session-builder",
    "/training-schedule",
    "/progress",
    "/profile",
    "/welcome-back",
    "/analysis",
  ];

  if (!user && protectedRoutes.some((route) => pathname.startsWith(route))) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (!user) return response;

  const playerRoutes = [
    "/session-builder",
    "/training-schedule",
    "/progress",
    "/profile",
    "/welcome-back",
    "/analysis",
  ];
  const needsRole =
    pathname === "/" ||
    pathname.startsWith("/account-type") ||
    pathname.startsWith("/coach") ||
    playerRoutes.some((route) => pathname.startsWith(route));

  if (!needsRole) return response;

  const { data: account, error: roleError } = await supabase
    .from("user_roles")
    .select("role, coach_enabled")
    .eq("user_id", user.id)
    .maybeSingle();

  if (roleError) {
    console.error("[proxy] Could not load account role", roleError);
    return NextResponse.json({ error: "Could not load your account role." }, { status: 500 });
  }

  const role = account?.role;
  const canCoach = role === "coach" || account?.coach_enabled === true;
  if (role !== "coach" && role !== "player") {
    if (pathname === "/account-type") return response;
    return NextResponse.redirect(new URL("/account-type", request.url));
  }

  if (pathname === "/account-type") {
    return NextResponse.redirect(new URL(role === "coach" ? "/coach" : "/session-builder", request.url));
  }

  if (role === "coach" && playerRoutes.some((route) => pathname.startsWith(route))) {
    return NextResponse.redirect(new URL("/coach", request.url));
  }

  if (pathname.startsWith("/coach") && !canCoach) {
    return NextResponse.redirect(new URL("/session-builder", request.url));
  }

  if (role === "coach" && pathname === "/") {
    return NextResponse.redirect(new URL("/coach", request.url));
  }

  if (role === "player" && pathname === "/") {
    const { data: profile, error: profileError } = await supabase
      .from("player_profiles")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (profileError) {
      console.error("[proxy] Could not load player profile", profileError);
      return NextResponse.json({ error: "Could not load your player profile." }, { status: 500 });
    }

    return NextResponse.redirect(
      new URL(profile ? "/welcome-back" : "/profile", request.url),
    );
  }

  return response;
}

export const config = {
  matcher: ["/", "/account-type/:path*", "/coach/:path*", "/session-builder/:path*", "/training-schedule/:path*", "/progress/:path*", "/profile/:path*", "/welcome-back/:path*", "/analysis/:path*", "/api/analyze"],
};
