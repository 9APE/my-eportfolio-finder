import type { ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  Expand,
  Mail,
  MapPin,
  Phone,
  Linkedin,
} from "lucide-react";
import { projects, type Project } from "@/data/projects";
import { Lightbox } from "@/components/Lightbox";
import { TiltWrapper } from "@/components/TiltWrapper";
import { Reveal } from "@/components/Reveal";
import { ScrollPill } from "@/components/ScrollPill";
import { RichText, stripMarks } from "@/components/RichText";
import { useLanguage, useT, localizeProjects } from "@/i18n/context";
import profilePhoto from "@/assets/aurelien-profile.jpg";
import { SkillFilterBar } from "@/components/SkillFilterBar";
import { SiteFooter } from "@/components/SiteFooter";
import { CvSection } from "@/components/CvSection";
import { SiteHeader } from "@/components/SiteHeader";
import type { SkillCategoryId } from "@/data/skillCategories";
import { boldKeywords } from "@/lib/bold-keywords";
import {
  activeKeywords,
  buildIntro,
  heroPool,
  parseSkills,
  serializeSkills,
  excerptAround,
  sortByRelevance,
  selectSkill,
} from "@/lib/skill-filter";

import { prefersReducedMotion, useInView } from "@/hooks/use-in-view";

/** Social share preview (1200 by 627), served from public/. */
const OG_IMAGE = "https://eportfolioaurelien.today/og-image.jpg";

export const Route = createFileRoute("/")({
  // ?skills=fea,vehicle-integration — selection lives in the URL so a filtered view is
  // shareable and survives a refresh.
  validateSearch: (search: Record<string, unknown>): { skills?: string | undefined } => {
    const raw = search["skills"];
    return typeof raw === "string" && raw ? { skills: raw } : {};
  },
  head: () => ({
    meta: [
      { title: "Aurélien Pons | Mechanical Engineering Portfolio" },
      {
        name: "description",
        content:
          "Mechanical engineering portfolio of Aurélien Pons: carbon-fibre monocoque design in Siemens NX, FEA in HyperMesh, composite manufacturing and a mecanum-drive Warman Challenge robot.",
      },
      { property: "og:title", content: "Aurélien Pons | Mechanical Engineering Portfolio" },
      {
        property: "og:description",
        content:
          "Formula Student monocoque design and validation, composite manufacturing DFM, and a mecanum-drive Warman Challenge robot.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://eportfolioaurelien.today/" },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "627" },
      {
        property: "og:image:alt",
        content:
          "Aurélien Pons, Mechanical Engineering Portfolio, with a structural simulation of a rear wing",
      },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: OG_IMAGE },
    ],
  }),
  component: Index,
});

function Index() {
  const [lightbox, setLightbox] = useState<{ images: string[]; index: number } | null>(null);
  const { selected, select, clear } = useSkillSelection();
  const [activeProject, setActiveProject] = useState(0);

  /*
   * Doubles as the remount key for the showcase and the index. The entrance animations
   * (Reveal, the card accent sweep, the stat count-ups) are one-shot observers that
   * disconnect once they have fired, so replaying them means mounting them again - the
   * honest way to get a fresh-load feel without a reload or a route change. The filter bar
   * sits outside this subtree, so the chip you just clicked keeps focus.
   */
  const selectionKey = selected.join(",") || "all";

  // The filter now lives inside the remounting subtree, so hand focus back to the chip that
  // was just used (or the first chip after "clear") once the new subtree is in place.
  const lastUsed = useRef<string | null>(null);
  const pick = (id: SkillCategoryId) => {
    lastUsed.current = id;
    select(id);
  };
  const reset = () => {
    lastUsed.current = null;
    clear();
  };
  useEffect(() => {
    if (!lastUsed.current) return;
    document.querySelector<HTMLElement>(`[data-skill-id="${lastUsed.current}"]`)?.focus();
  }, [selectionKey]);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader activeProject={activeProject} total={projects.length} />
      {/* The header is fixed, so this keeps the page clear of it */}
      <div aria-hidden="true" className="h-16" />

      <div key={selectionKey} className="page-enter">
        <Hero selected={selected} />
        <ProjectIndex
          selected={selected}
          onActiveProject={setActiveProject}
          filters={<SkillFilterBar inline selected={selected} onSelect={pick} onClear={reset} />}
          onExpand={(images, index) => setLightbox({ images, index })}
        />
      </div>

      <CvSection />

      <div className="dark bg-background text-foreground">
        <SiteFooter />
      </div>
      <ScrollPill />
      {lightbox && (
        <Lightbox
          images={lightbox.images}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onIndexChange={(i) => setLightbox({ ...lightbox, index: i })}
        />
      )}
    </main>
  );
}

const label = "font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground";

/** Selected skill lenses, read from and written to the URL. */
function useSkillSelection() {
  const { skills } = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const selected = parseSkills(skills);

  const apply = (next: SkillCategoryId[]) => {
    const value = serializeSkills(next);
    navigate({
      search: value ? { skills: value } : {},
      replace: true,
      resetScroll: false,
    });
  };

  return {
    selected,
    select: (id: SkillCategoryId) => apply(selectSkill(selected, id)),
    clear: () => apply([]),
  };
}

function Hero({ selected }: { selected: SkillCategoryId[] }) {
  // The slide that is showing, the one just leaving, and which way the show is moving, so the
  // transition can travel in the direction the visitor chose (or forward, when it auto-plays).
  const [slide, setSlide] = useState<{ active: number; prev: number | null; dir: 1 | -1 }>({
    active: 0,
    prev: null,
    dir: 1,
  });
  const active = slide.active;
  // Hovering the showcase reveals each project's second image and holds the autoplay, so the
  // slide never changes under the cursor. `cycle` restarts the timeline when it resumes.
  const [hover, setHover] = useState(false);
  const [cycle, setCycle] = useState(0);
  const navigate = useNavigate();
  const { lang, t } = useLanguage();

  // Filtering never removes a project. It re-ranks the list, and the showcase then rotates
  // through the top-scoring projects for the lenses that are active.
  const ordered = sortByRelevance(localizeProjects(projects, lang), selected);
  const pool = heroPool(ordered, selected);
  const index = Math.min(active, pool.length - 1);
  const project = pool[index]!;
  const canCycle = pool.length > 1;

  const go = (to: number) =>
    setSlide((s) => {
      const n = pool.length;
      if (to === s.active) return s;
      const forward = (to - s.active + n) % n;
      return { active: to, prev: s.active, dir: forward <= n / 2 ? 1 : -1 };
    });

  // One lens, one paragraph. With nothing selected this is the default bio, unchanged.
  const lensIntro = buildIntro(selected, lang, t.introLens);

  // Auto-cycle every 4s; any slide change (manual or auto) restarts the timer.
  useEffect(() => {
    if (!canCycle || prefersReducedMotion() || hover) return;
    const timer = setTimeout(() => go((active + 1) % pool.length), 4000);
    return () => clearTimeout(timer);
  }, [active, canCycle, pool.length, hover, cycle]);

  const goPrev = (e: MouseEvent) => {
    e.stopPropagation();
    go((index - 1 + pool.length) % pool.length);
  };
  const goNext = (e: MouseEvent) => {
    e.stopPropagation();
    go((index + 1) % pool.length);
  };
  const openProject = () => {
    navigate({ to: "/projects/$slug", params: { slug: project.slug } });
  };

  return (
    <section className="relative">
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[1fr_0.95fr]">
        <div className="flex flex-col items-center justify-center px-6 py-10 sm:px-10 lg:py-[clamp(1rem,3.5vh,4rem)]">
          <div className="w-full max-w-[44rem]">
            <div className="flex items-center gap-4 sm:gap-5">
              <a
                href="https://linkedin.com/in/aurelienpons2004"
                target="_blank"
                rel="noreferrer"
                aria-label={t.linkedinAria}
                title={t.linkedinAria}
                className="group/photo shrink-0 rounded-full ring-1 ring-foreground/20 transition-transform duration-300 hover:scale-105 hover:ring-chart-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-chart-3"
              >
                <img
                  src={profilePhoto}
                  alt="Aurélien Pons"
                  width={400}
                  height={400}
                  className="h-24 w-24 rounded-full object-cover sm:h-28 sm:w-28 lg:h-[clamp(5rem,12vh,7rem)] lg:w-[clamp(5rem,12vh,7rem)]"
                />
              </a>
              <h1
                id="hero-title"
                className="text-gradient min-w-0 text-5xl font-bold tracking-tight sm:text-7xl lg:text-[clamp(2.25rem,min(7.6vh,5vw),4.5rem)]"
              >
                {t.heroTitle}
              </h1>
            </div>
            <p
              aria-live="polite"
              className="lens-intro mt-6 max-w-[38rem] leading-relaxed text-muted-foreground lg:mt-[clamp(0.625rem,2vh,1.5rem)] lg:text-[clamp(0.8125rem,1.8vh,1rem)]"
            >
              {lensIntro ?? <RichText text={t.heroIntro} />}
            </p>

            <div className="glass-panel mt-8 grid max-w-3xl grid-cols-2 overflow-hidden rounded-2xl sm:grid-cols-4 lg:mt-[clamp(0.75rem,3vh,2.5rem)]">
              {[
                { value: 13, prefix: "", suffix: "+", t: t.statProjects },
                {
                  value: 75,
                  prefix: "",
                  suffix: "%",
                  t: t.statStiffness,
                  slug: "chassis-torsional-stiffness",
                },
                {
                  value: 11,
                  prefix: "",
                  suffix: "%",
                  t: t.statWing,
                  slug: "aero-devices-fea",
                },
              ].map((s) => (
                <StatCell key={s.t} {...s} />
              ))}
              <SoftSkillsCell title={t.statSoftSkills} skills={t.softSkills} />
            </div>

            <div className="mt-8 grid max-w-2xl grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:mt-[clamp(0.625rem,2.8vh,2.5rem)] lg:gap-y-[clamp(0.25rem,1.2vh,1rem)]">
              <a
                href="mailto:ariimoanapons@gmail.com"
                className="flex items-start gap-3 text-foreground hover:underline"
              >
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-chart-3" />
                ariimoanapons@gmail.com
              </a>
              <a
                href="tel:+4915233570697"
                className="flex items-start gap-3 text-foreground hover:underline"
              >
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-chart-3" />
                +49 152 33570697
              </a>
              <span className="flex items-start gap-3 text-foreground">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-chart-3" />
                {t.location}
              </span>
              <a
                href="https://linkedin.com/in/aurelienpons2004"
                target="_blank"
                rel="noreferrer"
                className="flex items-start gap-3 text-foreground hover:underline"
              >
                <Linkedin className="mt-0.5 h-4 w-4 shrink-0 text-chart-3" />
                linkedin.com/in/aurelienpons2004
              </a>
            </div>
          </div>
        </div>

        {/* Project showcase: click the image to open that project; arrows browse without navigating */}
        <div
          role="button"
          tabIndex={0}
          onClick={openProject}
          onKeyDown={(e) => {
            if (e.key === "Enter") openProject();
          }}
          aria-label={t.viewProject(project.title)}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => {
            setHover(false);
            setCycle((c) => c + 1);
          }}
          className="hero-stage group relative flex min-h-[420px] cursor-pointer items-center justify-center overflow-hidden p-8 text-left lg:min-h-full"
        >
          {/* The line between the introduction and the image, fading like the project index rule */}
          <span aria-hidden="true" className="hero-divider" />
          <TiltWrapper
            className="relative z-[1] flex h-full w-full items-center justify-center py-6 [container-type:size]"
            maxTilt={4}
          >
            {pool.map((p, i) => {
              const second = secondImage(p);
              return (
                <div
                  key={p.slug}
                  aria-hidden={i !== index}
                  style={{ "--dir": slide.dir } as React.CSSProperties}
                  className={`hero-slide group/slide absolute overflow-hidden rounded-xl bg-background ring-1 ring-foreground/[0.06] ${
                    i === index ? "is-active" : i === slide.prev ? "is-leaving" : ""
                  }`}
                >
                  <img
                    src={p.image}
                    alt={p.title}
                    width={1408}
                    height={1104}
                    loading={i === 0 ? "eager" : "lazy"}
                    className={`block max-h-[74cqh] max-w-[90cqw] object-contain transition-opacity duration-500 ${
                      second ? "group-hover/slide:opacity-0" : ""
                    }`}
                  />
                  {second && (
                    <>
                      <img
                        src={second}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        className="absolute inset-0 h-full w-full bg-background object-contain opacity-0 transition-opacity duration-500 group-hover/slide:opacity-100"
                      />
                      {/* Two dots: which of the project's images you are looking at */}
                      <span
                        aria-hidden="true"
                        className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-background/75 px-2 py-1 shadow-sm backdrop-blur"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-foreground transition-colors duration-500 group-hover/slide:bg-foreground/25" />
                        <span className="h-1.5 w-1.5 rounded-full bg-foreground/25 transition-colors duration-500 group-hover/slide:bg-foreground" />
                      </span>
                    </>
                  )}
                </div>
              );
            })}
          </TiltWrapper>

          {canCycle && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label={t.previousProject}
                className="absolute left-4 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border/70 bg-background/80 text-foreground/70 opacity-100 shadow-sm backdrop-blur transition-all hover:scale-105 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label={t.nextProject}
                className="absolute right-4 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border/70 bg-background/80 text-foreground/70 opacity-100 shadow-sm backdrop-blur transition-all hover:scale-105 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          {/* Which project is showing (top) and how long until the next (bottom), both kept
              clear of the centred scroll pill */}
          <div key={project.slug} className="hero-caption absolute inset-x-6 top-6 z-10 min-w-0">
            <span className={`${label} tabular-nums`}>
              {t.showcaseCounter(index + 1, pool.length)}
            </span>
            <div className="mt-1 line-clamp-2 text-xl font-semibold tracking-tight sm:text-2xl lg:text-[clamp(1.25rem,3.4vh,2.25rem)] lg:leading-[1.1]">
              {project.title}
            </div>
          </div>
          <div className="absolute bottom-14 right-6 z-10 flex gap-1.5">
            {pool.map((p, i) => (
              <button
                key={p.slug}
                type="button"
                aria-label={p.title}
                aria-current={i === index}
                onClick={(e) => {
                  e.stopPropagation();
                  go(i);
                }}
                className="group/seg relative h-4 w-7 sm:w-9"
              >
                <span className="absolute inset-x-0 top-1/2 h-[4px] -translate-y-1/2 overflow-hidden rounded-full bg-foreground/20 transition-colors group-hover/seg:bg-foreground/30">
                  {i === index && (
                    <span
                      key={`${index}-${cycle}`}
                      className="absolute inset-0 origin-left rounded-full bg-foreground motion-reduce:scale-x-100"
                      style={
                        canCycle
                          ? {
                              animation: "hero-progress 4s linear forwards",
                              animationPlayState: hover ? "paused" : "running",
                            }
                          : undefined
                      }
                    />
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The image shown on hover: the project's dedicated hover image, else its next gallery photo. */
const secondImage = (p: Project) => p.hoverImage ?? p.gallery.find((g) => g !== p.image);

function ProjectIndex({
  selected,
  filters,
  onActiveProject,
  onExpand,
}: {
  selected: SkillCategoryId[];
  filters?: ReactNode;
  onActiveProject?: (index: number) => void;
  onExpand: (images: string[], index: number) => void;
}) {
  const { lang, t } = useLanguage();
  const localized = sortByRelevance(localizeProjects(projects, lang), selected);
  const keywords = activeKeywords(selected, lang);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Track which project is level with the middle of the viewport; the header shows it.
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = cardRefs.current.indexOf(e.target as HTMLDivElement);
          if (i >= 0) onActiveProject?.(i);
        }
      },
      { rootMargin: "-45% 0px -45% 0px", threshold: 0 },
    );
    cardRefs.current.forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, [onActiveProject]);

  return (
    <div className="dark bg-background text-foreground">
      <section id="projects" className="relative mx-auto max-w-[1400px] px-6 py-16 sm:px-10">
        <div className="section-rule flex items-end justify-between pb-4">
          <h2 className="flex items-center gap-3 text-3xl font-bold tracking-tight">
            <ChevronDown
              className="h-5 w-5 shrink-0 animate-bounce text-chart-3"
              aria-hidden="true"
            />
            {t.engineeringProjects}
          </h2>
          <span className={label}>{t.entries(localized.length)}</span>
        </div>

        {filters ? <div className="mt-6">{filters}</div> : null}

        <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-12 md:grid-cols-3">
          {localized.map((p, i) => (
            <div
              key={p.slug}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              className="h-full"
            >
              <Reveal className="h-full" delay={(i % 3) * 100}>
                <ProjectCard p={p} index={i} onExpand={onExpand} keywords={keywords} />
              </Reveal>
            </div>
          ))}
        </div>

        {/* End-of-index marker */}
        <div
          id="end-of-index"
          className="section-rule-top mt-14 flex flex-col items-center gap-3 pt-6 sm:flex-row sm:justify-between"
        >
          <span className={label}>{t.endOfIndex(localized.length)}</span>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className={`${label} glass-panel inline-flex items-center gap-2 rounded-full px-4 py-2 transition-colors hover:border-chart-3 hover:text-foreground`}
          >
            {t.backToTop} <ArrowUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
}

/** The last box of the stat strip: a short list of soft skills instead of a number. */
function SoftSkillsCell({ title, skills }: { title: string; skills: readonly string[] }) {
  return (
    <div className="border-r border-border last:border-r-0">
      <div className="h-full p-4 lg:p-[clamp(0.625rem,1.9vh,1.25rem)]">
        <div className={`${label} leading-snug`}>{title}</div>
        <ul className="mt-2 space-y-1 text-sm font-semibold leading-snug">
          {skills.map((skill) => (
            <li key={skill} className="flex gap-2">
              <span aria-hidden="true" className="mt-[0.6em] h-px w-2.5 shrink-0 bg-chart-3" />
              <span>{skill}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function StatCell({
  value,
  prefix,
  suffix,
  denominator,
  t,
  slug,
}: {
  value: number;
  prefix: string;
  suffix: string;
  denominator?: string;
  t: string;
  slug?: string;
}) {
  const { ref, inView } = useInView<HTMLDivElement>(0.4);
  const [display, setDisplay] = useState(0);
  const copy = useT();

  useEffect(() => {
    if (!inView) return;
    if (prefersReducedMotion()) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    const duration = 1200;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(eased * value));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value]);

  const content = (
    <>
      <div className="text-2xl font-bold tabular-nums">
        {prefix}
        {display}
        {suffix}
        {denominator && (
          <span className="ml-0.5 inline-block align-baseline text-xs font-medium text-muted-foreground">
            {denominator}
          </span>
        )}
      </div>
      <div className={`${label} mt-2 leading-snug`}>{t}</div>
    </>
  );

  return (
    <div ref={ref} className="border-r border-border last:border-r-0">
      {slug ? (
        <Link
          to="/projects/$slug"
          params={{ slug }}
          title={copy.statLinkTitle}
          className="group relative block h-full p-4 transition-colors lg:p-[clamp(0.625rem,1.9vh,1.25rem)] hover:bg-muted/60 focus-visible:bg-muted/60"
        >
          <ArrowUpRight
            aria-hidden="true"
            className="absolute right-3 top-3 h-4 w-4 text-muted-foreground transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-chart-3"
          />
          {content}
        </Link>
      ) : (
        <div className="p-4 lg:p-[clamp(0.625rem,1.9vh,1.25rem)]">{content}</div>
      )}
    </div>
  );
}

const HOVER_AUTO_OPEN_MS = 5000;

function ProjectCard({
  p,
  index,
  onExpand,
  keywords,
}: {
  p: Project;
  index: number;
  onExpand: (images: string[], index: number) => void;
  keywords: string[];
}) {
  const navigate = useNavigate();
  const t = useT();
  const { ref: cardRef, inView } = useInView<HTMLElement>(0.25);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hovering, setHovering] = useState(false);
  // Whole-card hover drives the second image and the thumbnail strip; `active` is the previewed thumbnail.
  const [cardHover, setCardHover] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const images = [p.image, ...p.gallery.filter((g) => g !== p.image)];
  const overlaySrc = active !== null ? images[active] : secondImage(p);

  const openProject = () => navigate({ to: "/projects/$slug", params: { slug: p.slug } });

  const startAutoOpen = () => {
    setHovering(true);
    hoverTimer.current = setTimeout(openProject, HOVER_AUTO_OPEN_MS);
  };
  const cancelAutoOpen = () => {
    setHovering(false);
    if (hoverTimer.current) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  };

  useEffect(() => cancelAutoOpen, []);

  return (
    <article
      ref={cardRef}
      className="glass-card light relative flex h-full flex-col overflow-hidden rounded-2xl text-foreground"
      onMouseEnter={() => setCardHover(true)}
      onMouseLeave={() => {
        setCardHover(false);
        setActive(null);
      }}
    >
      {/* Accent line draws across the top as the card enters view */}
      <span
        aria-hidden="true"
        className="accent-draw absolute inset-x-0 -top-px z-20 h-[2px] origin-left bg-chart-3"
        style={{
          transform: inView ? undefined : "scaleX(0)",
          animation: inView ? "accent-draw 700ms ease-out forwards" : "none",
        }}
      />
      <div
        className="img-stage group relative aspect-[4/3] overflow-hidden"
        onMouseEnter={startAutoOpen}
        onMouseLeave={cancelAutoOpen}
      >
        {/* Hover-to-open progress bar — mirrors the hero slideshow timer */}
        {hovering && (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 z-30 h-[3px] origin-left bg-chart-3 motion-reduce:hidden"
            style={{ animation: `hero-progress ${HOVER_AUTO_OPEN_MS}ms linear forwards` }}
          />
        )}
        <span
          className={`${label} absolute left-3 top-3 z-10 rounded-full border border-border/70 bg-background/80 px-2.5 py-1 tabular-nums backdrop-blur`}
        >
          {pad(index + 1)} / {pad(projects.length)}
        </span>

        <button
          type="button"
          aria-label={t.expandImageFor(p.title)}
          onClick={() => onExpand([p.image, ...p.gallery], 0)}
          className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-border/70 bg-background/80 text-foreground/70 backdrop-blur transition-colors hover:text-foreground"
        >
          <Expand className="h-4 w-4" />
        </button>

        <Link
          to="/projects/$slug"
          params={{ slug: p.slug }}
          aria-label={t.viewDetailsFor(p.title)}
          className="absolute inset-0 z-0"
        >
          <TiltWrapper className="h-full w-full" maxTilt={6}>
            <span className="relative block h-full w-full">
              <img
                src={p.image}
                alt={p.title}
                width={1408}
                height={1104}
                loading="lazy"
                className={`h-full w-full object-contain p-6 transition-all duration-500 group-hover:scale-[1.03] ${
                  cardHover && overlaySrc ? "opacity-0" : ""
                }`}
              />
              {overlaySrc && (
                <img
                  src={overlaySrc}
                  alt=""
                  width={1408}
                  height={1104}
                  loading="lazy"
                  aria-hidden="true"
                  className={`absolute inset-0 h-full w-full object-contain p-6 transition-all duration-500 motion-reduce:transition-none ${
                    cardHover ? "scale-[1.03] opacity-100" : "opacity-0"
                  }`}
                />
              )}
            </span>
          </TiltWrapper>
        </Link>

        {/* Thumbnail strip: overlays the bottom of the image (above the "More details" bar), so no space is reserved. */}
        <div
          className={`absolute inset-x-0 bottom-[2.75rem] z-20 flex items-center gap-2 overflow-x-auto bg-gradient-to-t from-background/80 to-transparent px-3 pb-2 pt-6 transition-opacity duration-200 motion-reduce:transition-none pointer-coarse:pointer-events-auto pointer-coarse:opacity-100 ${
            cardHover ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
          onMouseEnter={cancelAutoOpen}
          onMouseLeave={startAutoOpen}
        >
          {images.map((img, i) => (
            <button
              key={img}
              type="button"
              onMouseEnter={() => setActive(i)}
              onFocus={() => {
                setCardHover(true);
                setActive(i);
              }}
              onClick={() => onExpand(images, i)}
              aria-label={t.previewImage(i + 1)}
              className={`img-stage relative aspect-[4/3] h-11 shrink-0 overflow-hidden rounded-lg border bg-background transition-all ${
                active === i
                  ? "border-chart-3 shadow-[0_6px_16px_-8px_var(--chart-3)]"
                  : "border-border/70 hover:border-chart-3/60"
              }`}
            >
              <img
                src={img}
                alt=""
                width={160}
                height={120}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-between bg-foreground/70 px-4 py-2.5 text-background opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100">
          <span className="font-mono text-xs uppercase tracking-[0.15em]">{t.moreDetails}</span>
          <ArrowRight className="h-4 w-4" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-y border-border/60 px-5 py-3">
        <span className={label}>{p.category}</span>
        <span className="flex flex-wrap justify-end gap-2">
          {p.tags.map((t) => (
            <span
              key={t}
              className="rounded-full border border-chart-3/30 bg-chart-3/5 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-chart-3"
            >
              {t}
            </span>
          ))}
        </span>
      </div>

      <div className="flex flex-1 flex-col px-5 pb-5">
        <h3 className="mt-5">
          <Link
            to="/projects/$slug"
            params={{ slug: p.slug }}
            className="text-xl font-bold tracking-tight underline-offset-4 hover:underline"
          >
            {p.title}
          </Link>
        </h3>
        <span className={`${label} mt-1`}>{p.team}</span>

        <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">
          {boldKeywords(excerptAround(stripMarks(p.what), keywords, 100), keywords)}
        </p>

        <Link
          to="/projects/$slug"
          params={{ slug: p.slug }}
          className={`${label} mt-4 inline-flex items-center gap-2 text-chart-3 transition-colors hover:text-foreground`}
        >
          {t.moreDetails} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        {p.link && (
          <a
            href={p.link.url}
            target="_blank"
            rel="noreferrer"
            className={`${label} mt-2 inline-flex items-center gap-2 transition-colors hover:text-foreground`}
          >
            {t.openLiveSite} <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </article>
  );
}
