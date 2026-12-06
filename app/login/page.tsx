import type { Metadata } from "next";
import { cookies } from "next/headers";
import { StageChrome } from "@/components/StageChrome";
import { EmailSignIn } from "@/components/EmailSignIn";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "sign in",
  robots: { index: false, follow: false },
  alternates: { canonical: "/login" },
};

function safeNext(raw: string | undefined): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/login") ? raw : "/";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const jar = await cookies();
  const session = verifySessionToken(jar.get(SESSION_COOKIE)?.value);
  return (
    <>
      <StageChrome />
      <main className="page-shell flex h-[100dvh] flex-col overflow-y-auto no-scrollbar">
        <div className="content-wide flex flex-1 items-start justify-center pb-16 pt-28">
          <EmailSignIn next={safeNext(sp.next)} signedInAs={session?.email ?? null} />
        </div>
      </main>
    </>
  );
}
