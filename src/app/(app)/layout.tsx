import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { CandidateProfile } from "@/models/CandidateProfile";
import { AppShell } from "@/components/layout/AppShell";
import { Skeleton } from "@/components/ui/skeleton";

function ShellFallback() {
  return (
    <div className="flex min-h-screen w-full bg-white">
      <div className="hidden w-60 shrink-0 border-r border-neutral-200 bg-[#faf9f6] p-4 lg:block">
        <Skeleton className="mb-6 h-8 w-32" />
        <div className="space-y-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      </div>
      <div className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 xl:px-12">
        <Skeleton className="mb-4 h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    </div>
  );
}

async function AuthenticatedAppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSessionUser();
  if (!session) {
    redirect("/login");
  }

  let profileCompletion = 0;
  let displayName = session.name;

  try {
    await connectDB();
    const profile = await CandidateProfile.findOne({ userId: session.userId })
      .select("fullName profileCompletion")
      .lean();
    if (profile) {
      profileCompletion = profile.profileCompletion ?? 0;
      displayName = profile.fullName || session.name;
    }
  } catch {
    // Allow shell to render cleanly if DB read temporarily fails; pages handle error state
  }

  return (
    <AppShell
      user={{
        name: displayName,
        email: session.email,
        profileCompletion,
      }}
    >
      {children}
    </AppShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <AuthenticatedAppLayout>{children}</AuthenticatedAppLayout>
    </Suspense>
  );
}

