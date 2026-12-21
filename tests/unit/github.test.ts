import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildDashboard,
  fetchGitHubEvents,
  fetchGitHubOrgs,
  fetchGitHubRepos,
  fetchGitHubUser,
  fetchRepoLanguages,
  type GitHubEvent,
  type GitHubExactStats,
  type GitHubRepo,
  type GitHubUser
} from "@/lib/github";

const NOW = new Date("2026-10-17T12:00:00");

const user: GitHubUser = {
  login: "vikukumar",
  name: "Vikash Kumar",
  avatar_url: "https://example.com/a.png",
  html_url: "https://github.com/vikukumar",
  bio: null,
  company: null,
  location: null,
  blog: null,
  public_repos: 10,
  public_gists: 0,
  followers: 7,
  following: 3,
  created_at: "2018-10-23T00:00:00Z",
  updated_at: "2026-10-01T00:00:00Z"
};

function repo(overrides: Partial<GitHubRepo> & { id: number; name: string }): GitHubRepo {
  return {
    full_name: `vikukumar/${overrides.name}`,
    html_url: `https://github.com/vikukumar/${overrides.name}`,
    description: null,
    fork: false,
    archived: false,
    stargazers_count: 0,
    watchers_count: 0,
    forks_count: 0,
    open_issues_count: 0,
    language: null,
    size: 1,
    pushed_at: "2026-09-01T00:00:00Z",
    updated_at: "2026-09-01T00:00:00Z",
    homepage: null,
    ...overrides
  };
}

function event(id: string, type: string, minutesAgo: number): GitHubEvent {
  return {
    id,
    type,
    created_at: new Date(NOW.getTime() - minutesAgo * 60000).toISOString(),
    repo: { name: "vikukumar/pushpaka", url: "" }
  };
}

const exactStats: GitHubExactStats = {
  totalStars: 99,
  totalCommitsLastYear: 1200,
  totalPRs: 40,
  totalIssues: 12,
  contributedToLastYear: 9,
  totalContributionsAllTime: 5000,
  currentStreak: 14,
  longestStreak: 60,
  followers: 21,
  createdAt: "2018-10-23T00:00:00Z",
  contributionDays: [
    { date: "2026-10-02", contributionCount: 4 },
    { date: "2026-10-09", contributionCount: 6 },
    { date: "2026-03-15", contributionCount: 10 },
    { date: "2025-10-02", contributionCount: 100 },
    { date: "not-a-date", contributionCount: 50 }
  ]
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("buildDashboard: repository totals", () => {
  const repos = [
    repo({ id: 1, name: "alpha", stargazers_count: 10, forks_count: 2, watchers_count: 4, language: "Go" }),
    repo({ id: 2, name: "beta", stargazers_count: 30, forks_count: 1, watchers_count: 1, language: "TypeScript" }),
    repo({ id: 3, name: "forked", fork: true, stargazers_count: 500 }),
    repo({ id: 4, name: "old", archived: true, stargazers_count: 400 })
  ];

  it("ignores forks and archived repos in totals", () => {
    const dash = buildDashboard(user, repos, []);
    expect(dash.totals).toMatchObject({ stars: 40, forks: 3, watchers: 5, reposScanned: 2 });
  });

  it("prefers exact stats for stars and followers when available", () => {
    const dash = buildDashboard(user, repos, [], [], exactStats);
    expect(dash.totals.stars).toBe(99);
    expect(dash.totals.totalFollowers).toBe(21);
  });

  it("falls back to the user's follower count without exact stats", () => {
    expect(buildDashboard(user, repos, []).totals.totalFollowers).toBe(7);
  });

  it("sorts top repos by stars then forks and caps the list at six", () => {
    const many = Array.from({ length: 9 }, (_, i) => repo({ id: i + 10, name: `r${i}`, stargazers_count: i }));
    const dash = buildDashboard(user, many, []);
    expect(dash.topRepos).toHaveLength(6);
    expect(dash.topRepos.map((r) => r.stars)).toEqual([8, 7, 6, 5, 4, 3]);
  });

  it("reports the most starred and most recently pushed repo", () => {
    const dash = buildDashboard(user, [
      repo({ id: 1, name: "popular", stargazers_count: 50, pushed_at: "2025-01-01T00:00:00Z" }),
      repo({ id: 2, name: "fresh", stargazers_count: 1, pushed_at: "2026-10-10T00:00:00Z" })
    ], []);
    expect(dash.highlights.mostStarred?.name).toBe("popular");
    expect(dash.highlights.recentlyUpdated?.name).toBe("fresh");
  });

  it("handles an empty repo list without throwing", () => {
    const dash = buildDashboard(user, [], []);
    expect(dash.topRepos).toEqual([]);
    expect(dash.languages).toEqual([]);
    expect(dash.highlights.mostStarred).toBeUndefined();
    expect(dash.highlights.recentlyUpdated).toBeUndefined();
  });

  it("normalises invalid pushed_at values to null", () => {
    const dash = buildDashboard(user, [repo({ id: 1, name: "bad", pushed_at: "garbage" })], []);
    expect(dash.topRepos[0].pushedAt).toBeNull();
  });
});

describe("buildDashboard: languages", () => {
  it("derives percentages from repo counts when no precalculated data exists", () => {
    const dash = buildDashboard(user, [
      repo({ id: 1, name: "a", language: "Go" }),
      repo({ id: 2, name: "b", language: "Go" }),
      repo({ id: 3, name: "c", language: "Python" }),
      repo({ id: 4, name: "d", language: null })
    ], []);
    const go = dash.languages.find((l) => l.name === "Go");
    expect(go).toMatchObject({ count: 2, percentage: 50, color: "#00ADD8" });
    expect(dash.languages[0].name).toBe("Go");
  });

  it("uses the default accent colour for unknown languages", () => {
    const dash = buildDashboard(user, [repo({ id: 1, name: "a", language: "Zig" })], []);
    expect(dash.languages[0].color).toBe("#60a5fa");
  });

  it("recomputes percentages from byte sizes for precalculated languages", () => {
    const dash = buildDashboard(user, [], [], [], undefined, [
      { name: "Go", percentage: 0, color: "#00ADD8", count: 3, size: 750 },
      { name: "Rust", percentage: 0, color: "", count: 1, size: 250 }
    ]);
    expect(dash.languages.map((l) => l.percentage)).toEqual([75, 25]);
    expect(dash.languages[1].color).toBe("#dea584");
    expect(dash.languages.reduce((sum, l) => sum + l.percentage, 0)).toBeCloseTo(100);
  });

  it("returns 0% rather than NaN when every precalculated size is zero", () => {
    const dash = buildDashboard(user, [], [], [], undefined, [
      { name: "Go", percentage: 0, color: "#00ADD8", count: 1, size: 0 }
    ]);
    expect(dash.languages[0].percentage).toBe(0);
  });

  it("caps the language list at 30 entries", () => {
    const langs = Array.from({ length: 40 }, (_, i) => ({ name: `L${i}`, percentage: 0, color: "#fff", count: 1, size: 10 }));
    expect(buildDashboard(user, [], [], [], undefined, langs).languages).toHaveLength(30);
  });
});

describe("buildDashboard: events", () => {
  it("maps known event types to labels and drops unknown ones", () => {
    const dash = buildDashboard(user, [], [
      event("1", "PushEvent", 5),
      event("2", "PullRequestEvent", 10),
      event("3", "SomethingElseEvent", 10)
    ]);
    expect(dash.events.map((e) => e.label)).toEqual(["Pushed commits", "Pull request activity"]);
  });

  it("drops events with invalid timestamps", () => {
    const bad = { ...event("1", "PushEvent", 5), created_at: "nope" };
    expect(buildDashboard(user, [], [bad]).events).toEqual([]);
  });

  it("limits the feed to eight events", () => {
    const events = Array.from({ length: 12 }, (_, i) => event(String(i), "PushEvent", i + 1));
    expect(buildDashboard(user, [], events).events).toHaveLength(8);
  });

  it.each([
    [5, "5m ago"],
    [180, "3h ago"],
    [60 * 24 * 3, "3d ago"]
  ])("formats an event %i minutes old as %s", (minutes, expected) => {
    expect(buildDashboard(user, [], [event("1", "PushEvent", minutes)]).events[0].when).toBe(expected);
  });

  it("links each event to its repository", () => {
    expect(buildDashboard(user, [], [event("1", "PushEvent", 5)]).events[0].url).toBe("https://github.com/vikukumar/pushpaka");
  });
});

describe("buildDashboard: streaks and charts", () => {
  it("maps exact stats onto the streak block", () => {
    const { streak } = buildDashboard(user, [], [], [], exactStats);
    expect(streak).toMatchObject({ total: 5000, current: 14, longest: 60 });
    expect(streak.range.end).toBe("Present");
  });

  it("aggregates only current-year contributions into the yearly chart", () => {
    const { activityChart } = buildDashboard(user, [], [], [], exactStats);
    expect(activityChart).toHaveLength(12);
    expect(activityChart[9]).toEqual({ label: "Oct", value: 10 });
    expect(activityChart[2]).toEqual({ label: "Mar", value: 10 });
    expect(activityChart.reduce((sum, m) => sum + m.value, 0)).toBe(20);
  });

  it("buckets current-month contributions by week", () => {
    const { monthlyActivityChart } = buildDashboard(user, [], [], [], exactStats);
    expect(monthlyActivityChart.map((w) => w.label)).toEqual(["W1", "W2", "W3", "W4", "W5"]);
    expect(monthlyActivityChart[0].value).toBe(4);
    expect(monthlyActivityChart[1].value).toBe(6);
  });

  it("falls back to placeholder charts when contribution data is missing", () => {
    const dash = buildDashboard(user, [], []);
    expect(dash.activityChart).toHaveLength(12);
    expect(dash.monthlyActivityChart).toHaveLength(4);
  });

  it("falls back to an estimated streak capped at 30 without exact stats", () => {
    const events = Array.from({ length: 50 }, (_, i) => event(String(i), "PushEvent", i + 1));
    expect(buildDashboard(user, [], events).streak.current).toBe(30);
    expect(buildDashboard(user, [], []).streak.current).toBe(0);
  });
});

function mockFetch(response: { ok: boolean; status?: number; body?: unknown }) {
  const fn = vi.fn().mockResolvedValue({
    ok: response.ok,
    status: response.status ?? (response.ok ? 200 : 500),
    json: async () => response.body
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("GitHub fetch helpers", () => {
  it("fetches the user without an auth header when no token is set", async () => {
    const fetchMock = mockFetch({ ok: true, body: user });
    await expect(fetchGitHubUser("vikukumar")).resolves.toEqual(user);
    expect(fetchMock).toHaveBeenCalledWith("https://api.github.com/users/vikukumar", expect.anything());
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it("sends a Bearer token when one is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_GITHUB_TOKEN", "secret-token");
    const fetchMock = mockFetch({ ok: true, body: user });
    await fetchGitHubUser("vikukumar");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer secret-token");
  });

  it.each(["undefined", "null", ""])("ignores the placeholder token value %j", async (value) => {
    vi.stubEnv("NEXT_PUBLIC_GITHUB_TOKEN", value);
    const fetchMock = mockFetch({ ok: true, body: user });
    await fetchGitHubUser("vikukumar");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it("throws a descriptive error when the user request fails", async () => {
    mockFetch({ ok: false, status: 403 });
    await expect(fetchGitHubUser("vikukumar")).rejects.toThrow("GitHub user fetch failed: 403");
  });

  it("uses the public repo endpoint without a token and /user/repos with one", async () => {
    let fetchMock = mockFetch({ ok: true, body: [] });
    await fetchGitHubRepos("vikukumar");
    expect(fetchMock.mock.calls[0][0]).toContain("/users/vikukumar/repos");

    vi.stubEnv("NEXT_PUBLIC_GITHUB_TOKEN", "t");
    fetchMock = mockFetch({ ok: true, body: [] });
    await fetchGitHubRepos("vikukumar");
    expect(fetchMock.mock.calls[0][0]).toContain("/user/repos");
  });

  it("throws when the repo or events request fails", async () => {
    mockFetch({ ok: false, status: 429 });
    await expect(fetchGitHubRepos("x")).rejects.toThrow("429");
    await expect(fetchGitHubEvents("x")).rejects.toThrow("429");
  });

  it("degrades gracefully for orgs and repo languages", async () => {
    mockFetch({ ok: false, status: 500 });
    await expect(fetchGitHubOrgs("x")).resolves.toEqual([]);
    await expect(fetchRepoLanguages("x/y")).resolves.toEqual({});
  });

  it("returns language bytes on success", async () => {
    mockFetch({ ok: true, body: { Go: 1200 } });
    await expect(fetchRepoLanguages("x/y")).resolves.toEqual({ Go: 1200 });
  });
});
