import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMPANY_THEME, CURRENT_EXPERIENCE, PROFILE } from "@/data/profile";
import { SITE } from "@/data/site";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parsePeriod(period: string) {
  const [start, end] = period.split(/\s[–-]\s/);
  const toIndex = (value: string) => {
    const [month, year] = value.trim().split(" ");
    return Number(year) * 12 + MONTHS.indexOf(month);
  };
  return { start: toIndex(start), end: /present/i.test(end) ? Infinity : toIndex(end) };
}

describe("profile data integrity", () => {
  it("has the core identity fields", () => {
    expect(PROFILE.name).toBe("Vikash Kumar");
    expect(PROFILE.email).toMatch(/^[^@\s]+@[^@\s]+\.[^@\s]+$/);
    expect(PROFILE.githubUsername).toBe("vikukumar");
  });

  it("uses absolute https links for social profiles", () => {
    for (const url of [PROFILE.links.github, PROFILE.links.linkedin, PROFILE.links.portfolio]) {
      expect(() => new URL(url)).not.toThrow();
      expect(new URL(url).protocol).toBe("https:");
    }
  });

  it("keeps every skill group non-empty without duplicates", () => {
    expect(PROFILE.skills.length).toBeGreaterThan(0);
    for (const group of PROFILE.skills) {
      expect(group.items.length).toBeGreaterThan(0);
      expect(new Set(group.items).size).toBe(group.items.length);
    }
  });

  it("lists the AI skills the profile claims", () => {
    const ai = PROFILE.skills.find((group) => group.title.includes("GenAI"))?.items.join(" | ") ?? "";
    for (const skill of ["RAG", "fine-tuning", "agents", "Responsible AI", "prompt"]) {
      expect(ai.toLowerCase()).toContain(skill.toLowerCase());
    }
  });

  it("gives every project a title, tags and http(s) links", () => {
    for (const project of [...PROFILE.projects.pinned, ...PROFILE.projects.selected]) {
      expect(project.title.length).toBeGreaterThan(0);
      expect(project.tags.length).toBeGreaterThan(0);
      for (const link of Object.values(project.links)) {
        if (link) expect(link).toMatch(/^https?:\/\//);
      }
    }
  });

  it("has unique certifications and awards", () => {
    expect(new Set(PROFILE.certifications).size).toBe(PROFILE.certifications.length);
    expect(new Set(PROFILE.awards).size).toBe(PROFILE.awards.length);
  });
});

describe("experience data", () => {
  it("provides highlights, a story and story skills for every role", () => {
    for (const role of PROFILE.experience) {
      expect(role.highlights.length).toBeGreaterThan(0);
      expect(role.story.length).toBeGreaterThan(40);
      expect(role.storySkills.length).toBeGreaterThan(0);
    }
  });

  it("is ordered newest first with no overlapping periods", () => {
    const periods = PROFILE.experience.map((role) => parsePeriod(role.period));
    for (let i = 0; i < periods.length - 1; i++) {
      expect(periods[i].start).toBeGreaterThanOrEqual(periods[i + 1].start);
      expect(periods[i + 1].end).toBeLessThanOrEqual(periods[i].start);
    }
  });

  it("has exactly one current (Present) role", () => {
    expect(PROFILE.experience.filter((role) => /present/i.test(role.period))).toHaveLength(1);
  });

  it("has no duplicate role entries", () => {
    const keys = PROFILE.experience.map((role) => `${role.company}|${role.role}|${role.period}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("current company derivation", () => {
  it("derives the current role from the Present entry", () => {
    expect(CURRENT_EXPERIENCE.company).toBe("Microsoft");
    expect(CURRENT_EXPERIENCE.role).toBe("Consultant");
  });

  it("derives a lowercase kebab-case theme key", () => {
    expect(COMPANY_THEME).toBe("microsoft");
    expect(COMPANY_THEME).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe("cross-file consistency", () => {
  it("mentions the current company in the headline, summary and SEO description", () => {
    expect(PROFILE.headline).toContain(CURRENT_EXPERIENCE.company);
    expect(PROFILE.summary).toContain(CURRENT_EXPERIENCE.company);
    expect(SITE.description).toContain(CURRENT_EXPERIENCE.company);
  });

  it("does not claim a stale current employer in the README", () => {
    const readme = readFileSync("README.md", "utf8");
    expect(readme).not.toMatch(/currently working at \*\*\[Infosys\]/i);
    expect(readme).toContain("Microsoft");
  });

  it("defines a theme palette for every company in the experience list", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const known = ["microsoft", "infosys-limited", "nasscom-foundation-centum-learning"];
    for (const key of known) expect(css).toContain(`data-company-theme="${key}"`);
    const companies = [...new Set(PROFILE.experience.map((role) => role.company))];
    const keys = companies.map((c) => c.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
    for (const key of keys) expect(css).toContain(`data-company-theme="${key}"`);
  });
});
