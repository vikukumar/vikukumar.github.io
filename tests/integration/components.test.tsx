import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CompanyIcon } from "@/components/company-icon";
import { ExperienceTimeline } from "@/components/sections/experience-timeline";
import { ProjectsGrid } from "@/components/sections/projects-grid";
import { Scrollytelling } from "@/components/sections/scrollytelling";
import { SkillsGrid } from "@/components/sections/skills-grid";
import { Section } from "@/components/section";
import { SiteNav } from "@/components/site-nav";
import { ThemeProvider, useTheme } from "@/components/theme/theme-provider";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button-link";
import { RevealItem } from "@/components/reveal";
import { PROFILE } from "@/data/profile";

describe("CompanyIcon", () => {
  it("renders the four-colour Microsoft mark", () => {
    const { container } = render(<CompanyIcon company="Microsoft" />);
    const colours = [...container.querySelectorAll("span span span")].map((el) => (el as HTMLElement).style.backgroundColor);
    expect(colours).toEqual(["rgb(242, 80, 34)", "rgb(127, 186, 0)", "rgb(0, 164, 239)", "rgb(255, 185, 0)"]);
  });

  it("renders a blue SVG logo for Infosys", () => {
    const { container } = render(<CompanyIcon company="Infosys Limited" />);
    expect(container.querySelector("svg")).toBeInTheDocument();
    expect((container.firstChild as HTMLElement).style.color).toBe("rgb(0, 124, 195)");
  });

  it("renders an orange icon for NASSCOM", () => {
    const { container } = render(<CompanyIcon company="NASSCOM Foundation (Centum Learning)" />);
    expect(container.querySelector("svg")).toBeInTheDocument();
    expect((container.firstChild as HTMLElement).style.color).toBe("rgb(242, 101, 34)");
  });

  it("falls back to a themed building icon for unknown companies", () => {
    const { container } = render(<CompanyIcon company="Acme Corp" />);
    expect(container.querySelector("svg")).toBeInTheDocument();
    expect((container.firstChild as HTMLElement).style.color).toBe("rgb(var(--brand))");
  });

  it("is hidden from assistive technology", () => {
    const { container } = render(<CompanyIcon company="Microsoft" />);
    expect(container.firstChild).toHaveAttribute("aria-hidden", "true");
  });
});

describe("ExperienceTimeline", () => {
  it("renders every role with its company, period and highlights", () => {
    render(<ExperienceTimeline />);
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(PROFILE.experience.length);
    for (const role of PROFILE.experience) {
      expect(screen.getAllByText(role.role).length).toBeGreaterThan(0);
      expect(screen.getAllByText(role.period).length).toBeGreaterThan(0);
      for (const highlight of role.highlights) expect(screen.getByText(highlight)).toBeInTheDocument();
    }
  });

  it("lists the current Microsoft role first", () => {
    render(<ExperienceTimeline />);
    const [first] = screen.getAllByRole("heading", { level: 3 });
    expect(first).toHaveTextContent("Consultant");
  });
});

describe("Scrollytelling", () => {
  it("tells the story chronologically from the earliest role to the current one", () => {
    render(<Scrollytelling />);
    const roles = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(roles).toEqual([...PROFILE.experience].reverse().map((role) => role.role));
    expect(roles.at(-1)).toBe("Consultant");
  });

  it("shows each role's narrative and skill tags", () => {
    render(<Scrollytelling />);
    for (const role of PROFILE.experience) {
      expect(screen.getByText(role.story)).toBeInTheDocument();
      for (const skill of role.storySkills) expect(screen.getAllByText(skill).length).toBeGreaterThan(0);
    }
  });

  it("numbers the chapters sequentially", () => {
    render(<Scrollytelling />);
    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByText(String(PROFILE.experience.length).padStart(2, "0"))).toBeInTheDocument();
  });
});

describe("SkillsGrid", () => {
  it("renders every skill group and item including the AI skills", () => {
    render(<SkillsGrid />);
    for (const group of PROFILE.skills) {
      expect(screen.getByRole("heading", { name: group.title })).toBeInTheDocument();
      for (const item of group.items) expect(screen.getByText(item)).toBeInTheDocument();
    }
    expect(screen.getByText("Retrieval-Augmented Generation (RAG)")).toBeInTheDocument();
  });
});

describe("ProjectsGrid", () => {
  it("renders pinned and selected projects with safe external links", () => {
    render(<ProjectsGrid />);
    for (const project of [...PROFILE.projects.pinned, ...PROFILE.projects.selected]) {
      expect(screen.getByRole("heading", { name: project.title })).toBeInTheDocument();
    }
    const external = screen.getAllByRole("link");
    expect(external.length).toBeGreaterThan(0);
    for (const link of external) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link.getAttribute("rel")).toContain("noreferrer");
    }
  });
});

describe("Section", () => {
  it("renders title, subtitle and children under the given anchor id", () => {
    const { container } = render(
      <Section id="demo" title="Demo title" subtitle="Demo subtitle">
        <p>child</p>
      </Section>
    );
    expect(container.querySelector("section#demo")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Demo title" })).toBeInTheDocument();
    expect(screen.getByText("Demo subtitle")).toBeInTheDocument();
    expect(screen.getByText("child")).toBeInTheDocument();
  });
});

describe("UI primitives", () => {
  it("opens external links in a new tab with rel=noreferrer", () => {
    render(<ButtonLink href="https://example.com">Go</ButtonLink>);
    const link = screen.getByRole("link", { name: "Go" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noreferrer");
  });

  it("keeps internal and mailto links in the same tab", () => {
    render(
      <>
        <ButtonLink href="/resume.pdf">Resume</ButtonLink>
        <ButtonLink href="mailto:a@b.co">Mail</ButtonLink>
      </>
    );
    expect(screen.getByRole("link", { name: "Resume" })).not.toHaveAttribute("target");
    expect(screen.getByRole("link", { name: "Mail" })).not.toHaveAttribute("rel");
  });

  it("applies badge variants", () => {
    render(<Badge variant="outline">x</Badge>);
    expect(screen.getByText("x").className).toContain("border-brand/50");
  });

  it("exposes an accessible name on icon-only links", () => {
    render(<ButtonLink href="https://github.com/x" aria-label="GitHub profile"><svg /></ButtonLink>);
    expect(screen.getByRole("link", { name: "GitHub profile" })).toBeInTheDocument();
  });

  it("renders list-item reveals as real <li> elements inside a list", () => {
    render(
      <ul>
        <RevealItem as="li">one</RevealItem>
        <RevealItem as="li">two</RevealItem>
      </ul>
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});

describe("SiteNav", () => {
  function renderNav() {
    return render(
      <ThemeProvider>
        <SiteNav />
      </ThemeProvider>
    );
  }

  it("links to every page section", () => {
    renderNav();
    for (const label of ["GitHub", "Skills", "Story", "Experience", "Projects", "Certifications", "Contact"]) {
      const links = screen.getAllByRole("link", { name: label });
      expect(links[0]).toHaveAttribute("href", `#${label.toLowerCase()}`);
    }
  });

  it("toggles the mobile menu and closes it after choosing a link", async () => {
    const user = userEvent.setup();
    renderNav();
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    expect(screen.getByRole("button", { name: "Close menu" })).toBeInTheDocument();
    const mobileLink = screen.getAllByRole("link", { name: "Skills" }).at(-1)!;
    await user.click(mobileLink);
    expect(screen.getByRole("button", { name: "Open menu" })).toBeInTheDocument();
  });
});

describe("Theme switching", () => {
  function Probe() {
    const { preference, resolved } = useTheme();
    return <output data-testid="theme">{`${preference}/${resolved}`}</output>;
  }

  it("cycles system -> dark -> light -> system and syncs the document", async () => {
    const user = userEvent.setup();
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.themePref;
    render(
      <ThemeProvider>
        <ThemeToggle />
        <Probe />
      </ThemeProvider>
    );
    const toggle = screen.getByRole("button", { name: /toggle theme/i });
    expect(screen.getByTestId("theme")).toHaveTextContent("system/dark");

    await user.click(toggle);
    expect(screen.getByTestId("theme")).toHaveTextContent("dark/dark");
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.click(toggle);
    expect(screen.getByTestId("theme")).toHaveTextContent("light/light");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("theme")).toBe("light");

    await user.click(toggle);
    expect(screen.getByTestId("theme")).toHaveTextContent("system/dark");
  });

  it("throws when useTheme is used outside the provider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow("useTheme must be used within ThemeProvider");
    spy.mockRestore();
  });
});
