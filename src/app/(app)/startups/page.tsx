"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StartupRow, type StartupRowData } from "@/components/startups/StartupRow";

interface StartupsApiResponse {
  items: StartupRowData[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  facets: {
    industries: string[];
    locations: string[];
    stages: string[];
    sizes: string[];
  };
  profileCompletion: number;
}

function StartupsDiscoveryInner() {
  const searchParams = useSearchParams();
  const initialSaved = searchParams.get("saved") === "true";

  const [query, setQuery] = useState("");
  const [industry, setIndustry] = useState("all");
  const [location, setLocation] = useState("all");
  const [stage, setStage] = useState("all");
  const [size, setSize] = useState("all");
  const [role, setRole] = useState("");
  const [minMatch, setMinMatch] = useState("0");
  const [sort, setSort] = useState("match");
  const [savedOnly, setSavedOnly] = useState(initialSaved);
  const [page, setPage] = useState(1);

  const [data, setData] = useState<StartupsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [togglingSlug, setTogglingSlug] = useState<string | null>(null);

  const fetchStartups = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (industry !== "all") params.set("industry", industry);
      if (location !== "all") params.set("location", location);
      if (stage !== "all") params.set("stage", stage);
      if (size !== "all") params.set("size", size);
      if (role.trim()) params.set("role", role.trim());
      if (Number(minMatch) > 0) params.set("minMatch", minMatch);
      if (savedOnly) params.set("saved", "true");
      params.set("sort", sort);
      params.set("page", String(page));
      params.set("pageSize", "10");

      const res = await fetch(`/api/startups?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch startups");
      const json = (await res.json()) as StartupsApiResponse;
      setData(json);
    } catch {
      toast.error("Unable to load startups.");
    } finally {
      setLoading(false);
    }
  }, [query, industry, location, stage, size, role, minMatch, savedOnly, sort, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchStartups();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchStartups]);

  async function toggleSave(startup: StartupRowData) {
    setTogglingSlug(startup.slug);
    try {
      const method = startup.isSaved ? "DELETE" : "POST";
      const res = await fetch(`/api/startups/${startup.slug}/save`, { method });
      if (!res.ok) throw new Error("Failed to toggle save");
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((item) =>
            item.slug === startup.slug ? { ...item, isSaved: !startup.isSaved } : item
          ),
        };
      });
      toast.success(startup.isSaved ? `Removed ${startup.name} from saved` : `Saved ${startup.name}`);
    } catch {
      toast.error("Could not update bookmark.");
    } finally {
      setTogglingSlug(null);
    }
  }

  function resetFilters() {
    setQuery("");
    setIndustry("all");
    setLocation("all");
    setStage("all");
    setSize("all");
    setRole("");
    setMinMatch("0");
    setSort("match");
    setSavedOnly(false);
    setPage(1);
  }

  const hasActiveFilters =
    Boolean(query.trim()) ||
    industry !== "all" ||
    location !== "all" ||
    stage !== "all" ||
    size !== "all" ||
    Boolean(role.trim()) ||
    minMatch !== "0" ||
    savedOnly;

  return (
    <div className="motion-enter space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-neutral-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-normal tracking-tight text-neutral-950">
            Discover Startups
          </h1>
          <p className="mt-1 text-sm text-neutral-500">
            Curated Indian technology companies ranked deterministically against your skills, roles, and background.
          </p>
        </div>
        {data && data.profileCompletion < 45 && (
          <Button variant="outline" size="sm" asChild className="shrink-0">
            <Link href="/profile">Complete profile ({data.profileCompletion}%)</Link>
          </Button>
        )}
      </div>

      {/* Compact Filters Strip */}
      <div className="space-y-2.5 border border-neutral-200 bg-[#faf9f6] p-3.5 sm:p-4">
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="relative min-w-0 md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search companies, founders, or stack..."
              className="h-9 pl-9"
            />
          </div>

          <div className="min-w-0 md:col-span-4">
            <Input
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by role (e.g. Backend, AI)"
              className="h-9"
            />
          </div>

          <div className="min-w-0 md:col-span-3">
            <Select
              value={sort}
              onValueChange={(val) => {
                setSort(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="match">Sort: Highest match</SelectItem>
                <SelectItem value="alpha">Sort: Alphabetical</SelectItem>
                <SelectItem value="recent">Sort: Recently founded</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-[repeat(5,minmax(0,1fr))_auto]">
          <div className="min-w-0">
            <Select
              value={industry}
              onValueChange={(v) => {
                setIndustry(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Industry" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All industries</SelectItem>
                {(data?.facets.industries ?? []).map((ind) => (
                  <SelectItem key={ind} value={ind}>
                    {ind}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0">
            <Select
              value={location}
              onValueChange={(v) => {
                setLocation(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Location" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All cities</SelectItem>
                {(data?.facets.locations ?? []).map((loc) => (
                  <SelectItem key={loc} value={loc}>
                    {loc}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0">
            <Select
              value={stage}
              onValueChange={(v) => {
                setStage(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Stage" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All stages</SelectItem>
                {(data?.facets.stages ?? []).map((st) => (
                  <SelectItem key={st} value={st}>
                    {st}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0">
            <Select
              value={size}
              onValueChange={(v) => {
                setSize(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Team size" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All sizes</SelectItem>
                {(data?.facets.sizes ?? []).map((sz) => (
                  <SelectItem key={sz} value={sz}>
                    {sz} employees
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0">
            <Select
              value={minMatch}
              onValueChange={(v) => {
                setMinMatch(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Min match" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Any score</SelectItem>
                <SelectItem value="25">25%+ match</SelectItem>
                <SelectItem value="50">50%+ match</SelectItem>
                <SelectItem value="70">70%+ match</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex min-w-0 items-center gap-1.5">
            <Button
              type="button"
              variant={savedOnly ? "default" : "outline"}
              size="sm"
              className="h-9 flex-1 xl:flex-none"
              onClick={() => {
                setSavedOnly(!savedOnly);
                setPage(1);
              }}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Saved
            </Button>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 shrink-0 px-2.5"
                onClick={resetFilters}
              >
                Reset
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Results List */}
      {loading ? (
        <div className="divide-y divide-neutral-200 border border-neutral-200 bg-white">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="space-y-2 p-5">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-full max-w-2xl" />
              <Skeleton className="h-3 w-72" />
            </div>
          ))}
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="flex flex-col items-center justify-center border border-neutral-200 bg-white px-6 py-14 text-center">
          <SlidersHorizontal className="h-5 w-5 text-neutral-400" />
          <h2 className="mt-3 text-sm font-semibold text-neutral-950">No matching startups found</h2>
          <p className="mt-1 max-w-md text-xs text-neutral-500">
            Adjust your industry, location, stage, or role filters to view more companies.
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={resetFilters}>
            Reset filters
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-neutral-500">
            <span>
              {data.pagination.total} {data.pagination.total === 1 ? "company" : "companies"} matched
            </span>
            <span>
              Page {data.pagination.page} of {data.pagination.totalPages}
            </span>
          </div>

          <div className="motion-fade divide-y divide-neutral-200 border border-neutral-200 bg-white">
            {data.items.map((startup) => (
              <StartupRow
                key={startup._id}
                startup={startup}
                onToggleSave={toggleSave}
                togglingSave={togglingSlug === startup.slug}
              />
            ))}
          </div>

          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-neutral-200 pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <span className="text-xs text-neutral-500">
                Page {data.pagination.page} / {data.pagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function StartupsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <StartupsDiscoveryInner />
    </Suspense>
  );
}
