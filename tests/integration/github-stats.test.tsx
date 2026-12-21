import { readFileSync } from "node:fs";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GitHubStats } from "@/components/sections/github-stats";

const realData = JSON.parse(readFileSync("public/github-data.json", "utf8"));

function stubFetch(handler: (url: string) => Promise<Partial<Response>>) {
  const fn = vi.fn((input: RequestInfo | URL) => handler(String(input)));
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GitHubStats with the bundled github-data.json", () => {
  it("shows a loading skeleton and then the dashboard", async () => {
    stubFetch(async () => ({ ok: true, json: async () => realData }));
    const { container } = render(<GitHubStats />);
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(await screen.findByText("Language Usage")).toBeInTheDocument();
  });

  it("renders the headline stat cards and sections", async () => {
    stubFetch(async () => ({ ok: true, json: async () => realData }));
    render(<GitHubStats />);
    await screen.findByText("Language Usage");
    for (const label of ["Total Stars Earned", "Total PRs", "Total Issues", "Followers", "Snapshots", "Total Contributions", "Current Streak", "Longest Streak", "Recent Repository Activity"]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it("surfaces real numbers from the data file", async () => {
    stubFetch(async () => ({ ok: true, json: async () => realData }));
    render(<GitHubStats />);
    await screen.findByText("Language Usage");
    const total = realData.exactStats?.totalContributionsAllTime;
    if (typeof total === "number") expect(screen.getByText(total.toLocaleString())).toBeInTheDocument();
  });

  it("switches the activity chart between yearly and monthly", async () => {
    const user = userEvent.setup();
    stubFetch(async () => ({ ok: true, json: async () => realData }));
    render(<GitHubStats />);
    await screen.findByText("Language Usage");
    expect(screen.getByText("Jan")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Monthly" }));
    expect(screen.getByText("W1")).toBeInTheDocument();
    expect(screen.queryByText("Jan")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Yearly" }));
    expect(screen.getByText("Jan")).toBeInTheDocument();
  });

  it("requests the local data file first", async () => {
    const fn = stubFetch(async () => ({ ok: true, json: async () => realData }));
    render(<GitHubStats />);
    await screen.findByText("Language Usage");
    expect(fn.mock.calls[0][0]).toBe("/github-data.json");
  });
});

describe("GitHubStats failure handling", () => {
  it("falls back to the live GitHub API when the local file is missing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fn = stubFetch(async (url) => {
      if (url === "/github-data.json") return { ok: false, status: 404 };
      if (url.includes("/events")) return { ok: true, json: async () => [] };
      if (url.includes("/repos")) return { ok: true, json: async () => [] };
      return { ok: true, json: async () => realData.user };
    });
    render(<GitHubStats />);
    expect(await screen.findByText("Language Usage")).toBeInTheDocument();
    expect(fn.mock.calls.some(([url]) => String(url).startsWith("https://api.github.com"))).toBe(true);
  });

  it("shows the sync-limited message when both sources fail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubFetch(async () => ({ ok: false, status: 403 }));
    render(<GitHubStats />);
    await waitFor(() => expect(screen.getByText("GitHub API Sync Limited")).toBeInTheDocument());
    expect(screen.getByText(/NEXT_PUBLIC_GITHUB_TOKEN/)).toBeInTheDocument();
  });

  it("recovers from malformed JSON by using the live fallback", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubFetch(async (url) => {
      if (url === "/github-data.json") return { ok: true, json: async () => { throw new SyntaxError("bad json"); } };
      return { ok: false, status: 500 };
    });
    render(<GitHubStats />);
    await waitFor(() => expect(screen.getByText("GitHub API Sync Limited")).toBeInTheDocument());
  });
});
