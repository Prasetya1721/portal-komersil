import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PUBLIC = ["/login", "/invite", "/reset"];

const hasSupabase = !!(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export async function proxy(request: NextRequest) {
  const url = request.nextUrl;
  const isPublic = PUBLIC.some((p) => url.pathname.startsWith(p));
  if (!hasSupabase) return NextResponse.next(); // mode demo: tanpa Supabase
  const response = NextResponse.next();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );
  const { data } = await supabase.auth.getUser();
  if (!data.user && !isPublic) {
    const login = new URL("/login", url);
    login.searchParams.set("next", url.pathname);
    return NextResponse.redirect(login);
  }
  if (data.user && url.pathname === "/login") {
    return NextResponse.redirect(new URL("/dashboard", url));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next|favicon|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
