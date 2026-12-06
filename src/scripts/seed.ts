import mongoose from "mongoose";
import { INDIAN_STARTUPS_SEED } from "../data/indian-startups";
import { Startup } from "../models/Startup";
import { Founder } from "../models/Founder";

export interface SeedResult {
  startupsUpserted: number;
  foundersUpserted: number;
}

/**
 * Idempotently seeds all curated Indian startups and their founders.
 * Safe to invoke from CLI (`npm run seed`) or integration tests.
 */
export async function seedStartupsAndFounders(): Promise<SeedResult> {
  const activeSlugs = INDIAN_STARTUPS_SEED.map((s) => s.slug);
  const staleStartups = await Startup.find({ slug: { $nin: activeSlugs } })
    .select("_id")
    .lean();
  if (staleStartups.length > 0) {
    const staleIds = staleStartups.map((s) => s._id);
    await Founder.deleteMany({ startupId: { $in: staleIds } });
    await Startup.deleteMany({ _id: { $in: staleIds } });
  }

  let startupsUpserted = 0;
  let foundersUpserted = 0;

  for (const item of INDIAN_STARTUPS_SEED) {
    const startupDoc = await Startup.findOneAndUpdate(
      { slug: item.slug },
      {
        $set: {
          name: item.name,
          slug: item.slug,
          description: item.description,
          industry: item.industry,
          website: item.website,
          location: item.location,
          fundingStage: item.fundingStage,
          foundedYear: item.foundedYear,
          technologies: item.technologies,
          targetRoles: item.targetRoles,
          companySize: item.companySize,
          logoUrl: item.logoUrl,
          verifiedFacts: item.verifiedFacts,
          sourceUrls: item.sourceUrls,
          lastResearchedAt: new Date(item.lastResearchedAt),
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
    startupsUpserted += 1;

    const activeFounderNames = item.founders.map((f) => f.fullName);
    await Founder.deleteMany({
      startupId: startupDoc._id,
      fullName: { $nin: activeFounderNames },
    });

    for (const founder of item.founders) {
      const normalizedEmails = Array.from(
        new Set(
          (founder.emails ?? [])
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean)
        )
      );
      await Founder.findOneAndUpdate(
        { startupId: startupDoc._id, fullName: founder.fullName },
        {
          $set: {
            startupId: startupDoc._id,
            fullName: founder.fullName,
            designation: founder.designation,
            professionalSummary: founder.professionalSummary,
            education: founder.education,
            linkedinUrl: founder.linkedinUrl,
            emails: normalizedEmails,
            publicEmail: normalizedEmails[0] ?? null,
            emailStatus: founder.emailStatus,
            emailVerificationLevel: founder.emailVerificationLevel,
            emailSourceNote: founder.emailSourceNote,
            sourceUrls: founder.sourceUrls,
          },
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
      );
      foundersUpserted += 1;
    }
  }

  return { startupsUpserted, foundersUpserted };
}

async function runCli() {
  // Load .env.local or .env if present when invoked via tsx CLI
  try {
    const fs = await import("node:fs");
    const path = await import("node:path");
    for (const envFile of [".env.local", ".env"]) {
      const fullPath = path.resolve(process.cwd(), envFile);
      if (fs.existsSync(fullPath)) {
        const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith("#")) continue;
          const idx = trimmed.indexOf("=");
          if (idx === -1) continue;
          const key = trimmed.slice(0, idx).trim();
          let val = trimmed.slice(idx + 1).trim();
          if (
            (val.startsWith('"') && val.endsWith('"')) ||
            (val.startsWith("'") && val.endsWith("'"))
          ) {
            val = val.slice(1, -1);
          }
          if (!(key in process.env)) {
            process.env[key] = val;
          }
        }
      }
    }
  } catch {
    // Ignore env file loading issues
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("Error: MONGODB_URI environment variable is required to seed MongoDB.");
    process.exit(1);
  }

  await mongoose.connect(uri);
  const result = await seedStartupsAndFounders();
  console.log(
    `Seeded ${result.startupsUpserted} startups and ${result.foundersUpserted} founders successfully.`
  );
  await mongoose.disconnect();
}

const isDirectExecution =
  typeof process !== "undefined" &&
  process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("src/scripts/seed.ts");

if (isDirectExecution) {
  runCli().catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
}

