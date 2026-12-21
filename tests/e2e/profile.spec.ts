import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const SECTIONS = ["github", "skills", "story", "experience", "projects", "certifications", "education", "contact"];

test.describe("page load and structure", () => {
  test("loads with the right title, metadata and no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/Vikash Kumar/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Microsoft/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /og-image\.png/);
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", /vikukumar\.github\.io/);
    await page.waitForLoadState("networkidle");
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test("renders every section and a single h1", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toContainText("Vikash Kumar");
    for (const id of SECTIONS) await expect(page.locator(`section#${id}`)).toHaveCount(1);
  });

  test("has no failed network requests", async ({ page }) => {
    const failed: string[] = [];
    page.on("response", (r) => {
      if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
    });
    page.on("requestfailed", (r) => failed.push(`FAILED ${r.url()}`));
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    expect(failed.filter((f) => !f.includes("avatars.githubusercontent") && !f.includes("github.com/vikukumar.png"))).toEqual([]);
  });

  test("serves static assets and the 404 page", async ({ request }) => {
    for (const path of ["/resume.pdf", "/favicon.png", "/og-image.png", "/robots.txt", "/sitemap.xml", "/github-data.json"]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
    }
    const missing = await request.get("/does-not-exist/");
    expect(missing.status()).toBe(404);
  });
});

test.describe("company theming", () => {
  test("derives the theme from the current Present role", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-company-theme", "microsoft");
    await expect(page.getByText("Microsoft · Consultant").first()).toBeVisible();
    await expect(page.getByText("Consultant @ Microsoft").first()).toBeAttached();
  });

  test("resolves Tailwind brand colours to the Microsoft palette", async ({ page }) => {
    await page.goto("/");
    const colours = await page.evaluate(() => {
      const el = document.querySelector(".text-brand") as HTMLElement;
      return { brandVar: getComputedStyle(document.documentElement).getPropertyValue("--brand").trim(), text: getComputedStyle(el).color };
    });
    expect(colours.brandVar).toBe("80 160 255");
    expect(colours.text).toBe("rgb(80, 160, 255)");
  });

  test("switches the accent palette between dark and light mode", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Toggle theme" });
    await toggle.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await toggle.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const brand = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--brand").trim());
    expect(brand).toBe("0 103 184");
    await toggle.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme-pref", "system");
  });

  test("persists the chosen theme across reloads", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Toggle theme" });
    await toggle.click();
    await toggle.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("honours the system colour scheme", async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: "light" });
    const page = await ctx.newPage();
    await page.goto("http://localhost:4173/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await ctx.close();
  });
});

test.describe("company icons", () => {
  test("shows coloured logos for Microsoft, Infosys and NASSCOM in experience", async ({ page }) => {
    await page.goto("/");
    const icons = page.locator("#experience span[aria-hidden='true'][style*='border-color'], #experience span[aria-hidden='true'].rounded-2xl");
    await expect(icons).toHaveCount(5);
    const info = await icons.evaluateAll((els) =>
      els.map((el) => ({
        colour: getComputedStyle(el).color,
        hasSvg: !!el.querySelector("svg"),
        swatches: [...el.querySelectorAll(":scope > span > span")].map((s) => getComputedStyle(s).backgroundColor)
      }))
    );
    expect(info[0].swatches).toEqual(["rgb(242, 80, 34)", "rgb(127, 186, 0)", "rgb(0, 164, 239)", "rgb(255, 185, 0)"]);
    for (const i of [1, 2, 3]) {
      expect(info[i].hasSvg).toBe(true);
      expect(info[i].colour).toBe("rgb(0, 124, 195)");
    }
    expect(info[4].colour).toBe("rgb(242, 101, 34)");
  });

  test("icons are visibly rendered with non-zero size", async ({ page }) => {
    await page.goto("/");
    const box = await page.locator("#experience span[aria-hidden='true'].rounded-2xl").first().boundingBox();
    expect(box?.width).toBeGreaterThan(30);
    expect(box?.height).toBeGreaterThan(30);
  });

  test("story chapters carry the same company icons", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#story span[aria-hidden='true'].rounded-2xl")).toHaveCount(5);
  });
});

test.describe("story and content", () => {
  test("tells the career story chronologically ending at Consultant", async ({ page }) => {
    await page.goto("/");
    const roles = await page.locator("#story h3").allTextContents();
    expect(roles).toEqual(["Java Developer Trainee", "Systems Engineer", "Senior Systems Engineer", "Technology Analyst", "Consultant"]);
  });

  test("experience timeline lists the newest role first", async ({ page }) => {
    await page.goto("/");
    const roles = await page.locator("#experience h3").allTextContents();
    expect(roles[0]).toBe("Consultant");
    expect(roles).toHaveLength(5);
  });

  test("skills section includes the expanded AI skills", async ({ page }) => {
    await page.goto("/");
    const skills = page.locator("#skills");
    for (const skill of ["Retrieval-Augmented Generation (RAG)", "AI agents & cognitive workflows", "Responsible AI & governance"]) {
      await expect(skills.getByText(skill)).toBeAttached();
    }
  });

  test("renders GitHub statistics from the bundled data", async ({ page }) => {
    await page.goto("/");
    await page.locator("#github").scrollIntoViewIfNeeded();
    await expect(page.getByText("Language Usage")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Total Stars Earned")).toBeAttached();
    await expect(page.getByText("GitHub API Sync Limited")).toHaveCount(0);
  });

  test("renders the education graduation year", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#education")).toContainText("2021");
    const yearText = await page.locator("#education .text-6xl").first().textContent();
    expect(yearText?.trim()).toBe("2021");
  });

  test("activity chart toggles between yearly and monthly", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Monthly" }).scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Monthly" }).click();
    await expect(page.getByText("W1")).toBeVisible();
    await page.getByRole("button", { name: "Yearly" }).click();
    await expect(page.getByText("Jan", { exact: true })).toBeVisible();
  });
});

test.describe("navigation and links", () => {
  test("nav anchors scroll to their section", async ({ page }) => {
    await page.goto("/");
    const narrow = (page.viewportSize()?.width ?? 0) < 768;
    if (narrow) await page.getByRole("button", { name: "Open menu" }).click();
    const nav = narrow ? page.locator("nav").last() : page.locator("nav").first();
    await nav.getByRole("link", { name: "Skills" }).click();
    await expect(page).toHaveURL(/#skills$/);
    await expect(page.locator("#skills")).toBeInViewport();
  });

  test("external links are safe", async ({ page }) => {
    await page.goto("/");
    const links = await page.locator("a[target=_blank]").evaluateAll((els) => els.map((a) => ({ rel: a.getAttribute("rel") ?? "", href: (a as HTMLAnchorElement).href })));
    expect(links.length).toBeGreaterThan(5);
    for (const l of links) expect(l.rel, l.href).toMatch(/noreferrer|noopener/);
  });

  test("contact links point to the right targets", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("a[href^='mailto:vikashkumar0037@gmail.com']").first()).toBeAttached();
    await expect(page.locator("a[href='https://github.com/vikukumar']").first()).toBeAttached();
    await expect(page.locator("a[href='/resume.pdf']").first()).toBeAttached();
  });
});

test.describe("responsive layout", () => {
  test("has no horizontal overflow", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("shows the hamburger only on small screens", async ({ page }) => {
    await page.goto("/");
    const burger = page.getByRole("button", { name: "Open menu" });
    if ((page.viewportSize()?.width ?? 0) < 768) await expect(burger).toBeVisible();
    else await expect(burger).toBeHidden();
  });

  test("hero heading and CTA stay visible above the fold", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toBeInViewport();
    await expect(page.getByRole("link", { name: "Download Resume" })).toBeAttached();
  });
});

test.describe("motion and 3D", () => {
  test("applies the 3D transform styles to story cards", async ({ page }) => {
    await page.goto("/");
    await page.locator("#story").scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    const style = await page.locator("#story [style*='perspective']").first().evaluate((el) => getComputedStyle(el).perspective);
    expect(style).toBe("1400px");
  });

  test("cards tilt in 3D on hover", async ({ page, isMobile }) => {
    test.skip(isMobile, "hover is desktop-only");
    await page.goto("/");
    const card = page.locator("#skills .portfolio-card-3d").first();
    await card.scrollIntoViewIfNeeded();
    await card.hover();
    await page.waitForTimeout(700);
    expect(await card.evaluate((el) => getComputedStyle(el).transform)).not.toBe("none");
  });

  test("disables 3D motion for users who prefer reduced motion", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await page.goto("http://localhost:4173/");
    await page.locator("#story").scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    const transform = await page.locator("#story h3").first().evaluate((el) => {
      let node: HTMLElement | null = el as HTMLElement;
      while (node && node.id !== "story") {
        const t = getComputedStyle(node).transform;
        if (t !== "none" && !/^matrix\(1, 0, 0, 1, 0, 0\)$/.test(t)) return t;
        node = node.parentElement;
      }
      return "none";
    });
    expect(transform).toBe("none");
    await ctx.close();
  });
});

test.describe("accessibility", () => {
  test("has no critical or serious axe violations other than tracked contrast issues", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    mkdirSync("test-results", { recursive: true });
    writeFileSync(
      `test-results/axe-${testInfo.project.name}.json`,
      JSON.stringify(results.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, sample: v.nodes[0]?.target })), null, 2)
    );
    const blocking = results.violations.filter((v) => ["critical", "serious"].includes(v.impact ?? "") && v.id !== "color-contrast");
    expect(blocking.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test("interactive controls have accessible names", async ({ page }) => {
    await page.goto("/");
    const unnamed = await page.evaluate(() =>
      [...document.querySelectorAll("a, button")].filter((el) => !(el.textContent?.trim() || el.getAttribute("aria-label") || el.querySelector("img[alt]"))).map((el) => el.outerHTML.slice(0, 120))
    );
    expect(unnamed).toEqual([]);
  });

  test("images have alt text", async ({ page }) => {
    await page.goto("/");
    const missing = await page.locator("img:not([alt])").count();
    expect(missing).toBe(0);
  });

  test("supports keyboard navigation to the theme toggle", async ({ page, isMobile }) => {
    test.skip(isMobile, "keyboard flow is desktop-only");
    await page.goto("/");
    await page.getByRole("button", { name: "Toggle theme" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });
});

test.describe("performance", () => {
  test("meets basic web-vitals budgets on a static build", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const m = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
      const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
      return { ttfb: nav.responseStart, domContentLoaded: nav.domContentLoadedEventEnd, load: nav.loadEventEnd, fcp, transferKb: Math.round(performance.getEntriesByType("resource").reduce((s, r) => s + ((r as PerformanceResourceTiming).transferSize || 0), 0) / 1024) };
    });
    writeFileSync(`test-results/perf-${testInfo.project.name}.json`, JSON.stringify(m, null, 2));
    expect(m.ttfb).toBeLessThan(800);
    expect(m.fcp).toBeLessThan(3000);
    expect(m.load).toBeLessThan(6000);
  });
});
