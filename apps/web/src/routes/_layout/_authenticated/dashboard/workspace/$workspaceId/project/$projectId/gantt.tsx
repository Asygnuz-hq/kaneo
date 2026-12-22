import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { addDays, format, isSameMonth, isToday, isWeekend } from "date-fns";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import ProjectLayout from "@/components/common/project-layout";
import {
  type DependencyLine,
  GanttDependencyOverlay,
} from "@/components/gantt/gantt-dependency-overlay";
import { GanttTaskBar } from "@/components/gantt/gantt-task-bar";
import {
  buildGanttTimeline,
  GANTT_WINDOW_DAYS,
  parseTaskDate,
} from "@/components/gantt/timeline";
import PageTitle from "@/components/page-title";
import { DisplaySection } from "@/components/project/display/display-section";
import { WeekStartControl } from "@/components/project/display/week-start-control";
import { ActiveFiltersBar } from "@/components/project/task-filters/active-filters-bar";
import { ProjectToolbar } from "@/components/project/toolbar/project-toolbar";
import { TaskCount } from "@/components/project/toolbar/task-count";
import { useProjectTaskView } from "@/components/project/toolbar/use-project-task-view";
import { LayoutSwitch } from "@/components/project/views/layout-switch";
import TaskDetailsSheet from "@/components/task/task-details-sheet";
import { Button } from "@/components/ui/button";
import { useGetTasks } from "@/hooks/queries/task/use-get-tasks";
import useGetProjectTaskRelations from "@/hooks/queries/task-relation/use-get-project-task-relations";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/cn";
import { computeCriticalPath } from "@/lib/gantt/critical-path";
import { getStatusLabel } from "@/lib/i18n/domain";
import { getIssueTypeIcon } from "@/lib/task-type";
import { useUserPreferencesStore } from "@/store/user-preferences";

type GanttSearchParams = {
  taskId?: string;
};

type GanttZoomLevel = "day" | "week" | "month" | "quarter";

const GANTT_ZOOM_LEVELS: GanttZoomLevel[] = ["day", "week", "month", "quarter"];

// ASYGNUZ: rem por dia en cada nivel de zoom. El piso de 0.5rem en
// mes/trimestre evita barras de 0px en la vista de panorama.
const ZOOM_DAY_WIDTH_REM_DESKTOP: Record<GanttZoomLevel, number> = {
  day: 2.75,
  week: 1.1,
  month: 0.6,
  quarter: 0.5,
};
const ZOOM_DAY_WIDTH_REM_MOBILE: Record<GanttZoomLevel, number> = {
  day: 3.125,
  week: 1.4,
  month: 0.75,
  quarter: 0.5,
};

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/workspace/$workspaceId/project/$projectId/gantt",
)({
  component: RouteComponent,
  validateSearch: (search: Record<string, unknown>): GanttSearchParams => ({
    taskId: typeof search.taskId === "string" ? search.taskId : undefined,
  }),
});

function RouteComponent() {
  const { t } = useTranslation();
  const { projectId, workspaceId } = Route.useParams();
  const { taskId } = Route.useSearch();
  const navigate = useNavigate();
  const { data: project } = useGetTasks(projectId);
  const weekStartsOn = useUserPreferencesStore((state) => state.weekStartsOn);
  const view = useProjectTaskView({
    project,
    projectId,
    workspaceId,
    scope: "schedule",
  });
  const filteredProject = view.filters.filteredProject;
  const [windowStart, setWindowStart] = useState<{
    projectId: string;
    date: Date;
  } | null>(null);
  const requestedStart =
    windowStart && windowStart.projectId === projectId
      ? windowStart.date
      : null;
  const showDate = (date: Date) => setWindowStart({ projectId, date });
  const isMobile = useIsMobile();
  const [isTaskRailOpen, setIsTaskRailOpen] = useState(false);

  // ASYGNUZ: jerarquia (relaciones "subtask") y dependencias ("blocks") salen
  // de la misma consulta de relaciones del proyecto que usa la vista de lista.
  const { data: relations } = useGetProjectTaskRelations(projectId);
  const subtaskRelations = useMemo(
    () => (relations ?? []).filter((rel) => rel.relationType === "subtask"),
    [relations],
  );
  const blockingRelations = useMemo(
    () => (relations ?? []).filter((rel) => rel.relationType === "blocks"),
    [relations],
  );
  const childrenOf = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const rel of subtaskRelations) {
      const kids = map.get(rel.sourceTaskId) ?? [];
      kids.push(rel.targetTaskId);
      map.set(rel.sourceTaskId, kids);
    }
    return map;
  }, [subtaskRelations]);
  const [collapsedTaskIds, setCollapsedTaskIds] = useState<Set<string>>(
    new Set(),
  );
  const toggleCollapsed = (id: string) => {
    setCollapsedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // ASYGNUZ: zoom -- el timeline sigue siendo un grid de dias; solo cambia el
  // ancho de cada columna y el detalle del encabezado.
  const [zoomLevel, setZoomLevel] = useState<GanttZoomLevel>("day");
  const dayColumnWidthRem = isMobile
    ? ZOOM_DAY_WIDTH_REM_MOBILE[zoomLevel]
    : ZOOM_DAY_WIDTH_REM_DESKTOP[zoomLevel];
  const isCompactZoom = zoomLevel === "month" || zoomLevel === "quarter";
  const taskColumnWidthRem = isMobile ? 12 : 14;
  const showTaskRail = !isMobile || isTaskRailOpen;
  const timelineTrackRef = useRef<HTMLDivElement>(null);
  const [pixelsPerDay, setPixelsPerDay] = useState(44);
  // ASYGNUZ: contenedor del cuerpo y un ref por barra, para medir las flechas
  // de dependencia contra la barra real en pantalla.
  const timelineBodyRef = useRef<HTMLDivElement>(null);
  const barRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const setBarRef = (id: string) => (el: HTMLDivElement | null) => {
    if (el) barRefs.current.set(id, el);
    else barRefs.current.delete(id);
  };
  const [dependencyLines, setDependencyLines] = useState<DependencyLine[]>([]);
  const [overlaySize, setOverlaySize] = useState({ width: 0, height: 0 });
  const todayCellRef = useRef<HTMLDivElement>(null);
  // Only auto-scroll once per visit to the view: re-running on every timeline
  // recalculation (e.g. a browser resize crossing the mobile breakpoint) would
  // yank the grid back to today out from under someone who deliberately
  // scrolled elsewhere.
  const hasCenteredOnTodayRef = useRef(false);
  // The Gantt project selector can swap `projectId` without unmounting this
  // route, so the one-time guard above has to be re-armed for the newly
  // selected project. Resetting it here (during render, comparing against the
  // previous projectId) rather than in an effect means it's already cleared
  // by the time the auto-center layout effect below runs for this project,
  // instead of one render later.
  const previousProjectIdRef = useRef(projectId);
  if (previousProjectIdRef.current !== projectId) {
    previousProjectIdRef.current = projectId;
    hasCenteredOnTodayRef.current = false;
  }

  useEffect(() => {
    if (!isMobile) {
      setIsTaskRailOpen(true);
      return;
    }

    setIsTaskRailOpen(false);
  }, [isMobile]);

  const allTasks = useMemo(
    () => [
      ...(project?.columns.flatMap((column) => column.tasks) ?? []),
      ...(project?.plannedTasks ?? []),
    ],
    [project],
  );

  // ASYGNUZ: % de avance derivado de la posicion de la columna (no hay campo
  // de progreso); isFinal = 100, el resto nunca pasa de 95.
  const taskProgress = useMemo(() => {
    const columns = project?.columns ?? [];
    const map = new Map<string, number>();
    columns.forEach((column, index) => {
      const pct = column.isFinal
        ? 100
        : Math.min(
            columns.length > 1
              ? Math.round((index / (columns.length - 1)) * 100)
              : 0,
            95,
          );
      for (const columnTask of column.tasks) map.set(columnTask.id, pct);
    });
    return map;
  }, [project?.columns]);

  const parsedTasks = useMemo(() => {
    return allTasks
      .map((task) => {
        const parsedStart =
          parseTaskDate(task.startDate) ?? parseTaskDate(task.dueDate);
        const parsedEnd =
          parseTaskDate(task.dueDate) ?? parseTaskDate(task.startDate);

        if (!parsedStart || !parsedEnd) return null;

        const start = parsedStart <= parsedEnd ? parsedStart : parsedEnd;
        const end = parsedEnd >= parsedStart ? parsedEnd : parsedStart;

        return {
          ...task,
          scheduleStart: start,
          scheduleEnd: end,
        };
      })
      .filter((task): task is NonNullable<typeof task> => task !== null)
      .sort(
        (left, right) =>
          left.scheduleStart.getTime() - right.scheduleStart.getTime(),
      );
  }, [allTasks]);

  const visibleTasks = useMemo(() => {
    const visibleIds = new Set(
      [
        ...(filteredProject?.columns.flatMap((column) => column.tasks) ?? []),
        ...(filteredProject?.plannedTasks ?? []),
      ].map((task) => task.id),
    );
    return parsedTasks.filter((task) => visibleIds.has(task.id));
  }, [parsedTasks, filteredProject]);

  // ASYGNUZ: aplana el arbol padre -> hijos con indentacion. Solo se anida
  // entre tareas visibles con fecha; un hijo sin fecha no tiene barra, asi
  // que se cuenta para avisarlo en la fila del padre. Con filtros activos un
  // hijo cuyo padre no pasa el filtro sale como raiz.
  const scheduledTasks = useMemo(() => {
    type Row = (typeof visibleTasks)[number] & {
      level: number;
      childCount: number;
      undatedChildCount: number;
    };
    const byId = new Map(visibleTasks.map((task) => [task.id, task]));
    const datedIds = new Set(parsedTasks.map((task) => task.id));
    const childIds = new Set<string>();
    for (const [parentId, kidIds] of childrenOf) {
      if (!byId.has(parentId)) continue;
      for (const kidId of kidIds) if (byId.has(kidId)) childIds.add(kidId);
    }
    const result: Row[] = [];
    const seen = new Set<string>();
    const visit = (task: (typeof visibleTasks)[number], level: number) => {
      if (seen.has(task.id)) return;
      seen.add(task.id);
      const allKidIds = childrenOf.get(task.id) ?? [];
      const kids = allKidIds
        .map((id) => byId.get(id))
        .filter((kid): kid is (typeof visibleTasks)[number] => Boolean(kid))
        .sort((a, b) => a.scheduleStart.getTime() - b.scheduleStart.getTime());
      result.push({
        ...task,
        level,
        childCount: kids.length,
        undatedChildCount: allKidIds.filter((id) => !datedIds.has(id)).length,
      });
      if (collapsedTaskIds.has(task.id)) return;
      for (const kid of kids) visit(kid, level + 1);
    };
    for (const task of visibleTasks) {
      if (!childIds.has(task.id)) visit(task, 0);
    }
    // Ciclos en las relaciones: lo que no se alcanzo desde una raiz sale plano.
    for (const task of visibleTasks) {
      if (!seen.has(task.id) && !collapsedTaskIds.size) visit(task, 0);
    }
    return result;
  }, [visibleTasks, parsedTasks, childrenOf, collapsedTaskIds]);

  // ASYGNUZ: la ruta critica se calcula sobre todo el proyecto, no solo lo
  // visible, para que filtrar o colapsar no cambie cuales tareas son criticas.
  const criticalPath = useMemo(
    () => computeCriticalPath(parsedTasks, blockingRelations),
    [parsedTasks, blockingRelations],
  );

  const timeline = useMemo(
    () =>
      buildGanttTimeline(
        parsedTasks,
        weekStartsOn,
        dayColumnWidthRem,
        requestedStart,
      ),
    [parsedTasks, weekStartsOn, dayColumnWidthRem, requestedStart],
  );

  // Whether "today" actually falls inside the computed date range. A project
  // made up entirely of past or far-future tasks has no "today" column to
  // jump to, so the button below is disabled in that case instead of doing
  // nothing silently.
  const todayInRange = useMemo(
    () => timeline?.days.some((day) => isToday(day)) ?? false,
    [timeline],
  );

  // The task rail is `position: sticky; left: 0`, so it stays pinned over the
  // left edge of the scroll container's viewport rather than scrolling away
  // with the timeline underneath it. `scrollIntoView({ inline: "center" })`
  // has no way to know that, and centers the target against the *whole*
  // viewport width, landing today roughly half the rail's width left of
  // where it visually reads as centered. `scroll-padding-left` tells the
  // browser's own scroll-alignment math to treat the rail's width as inset
  // from the viewport, so "center" (and any future "start"/"end" alignment)
  // resolves against the space actually visible next to it.
  const scrollPaddingLeftRem = showTaskRail
    ? isMobile
      ? taskColumnWidthRem
      : 20
    : 0;

  const scrollToToday = useCallback((behavior: ScrollBehavior = "smooth") => {
    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    todayCellRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : behavior,
      inline: "center",
      block: "nearest",
    });
  }, []);

  useLayoutEffect(() => {
    const element = timelineTrackRef.current;
    if (!element || !timeline) return;

    const update = () => {
      const count = timeline.days.length;
      if (count <= 0) return;
      setPixelsPerDay(element.clientWidth / count);
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [timeline]);

  // ASYGNUZ: recalcula las flechas desde las posiciones reales de las barras.
  useLayoutEffect(() => {
    const body = timelineBodyRef.current;
    if (!body || blockingRelations.length === 0) {
      setDependencyLines((prev) => (prev.length ? [] : prev));
      setOverlaySize((prev) =>
        prev.width || prev.height ? { width: 0, height: 0 } : prev,
      );
      return;
    }
    const visibleIds = new Set(scheduledTasks.map((task) => task.id));
    const measure = () => {
      const bodyRect = body.getBoundingClientRect();
      setOverlaySize((prev) =>
        prev.width === body.scrollWidth && prev.height === body.scrollHeight
          ? prev
          : { width: body.scrollWidth, height: body.scrollHeight },
      );
      const lines: DependencyLine[] = [];
      for (const rel of blockingRelations) {
        if (
          !visibleIds.has(rel.sourceTaskId) ||
          !visibleIds.has(rel.targetTaskId)
        )
          continue;
        const sourceEl = barRefs.current.get(rel.sourceTaskId);
        const targetEl = barRefs.current.get(rel.targetTaskId);
        if (!sourceEl || !targetEl) continue;
        const s = sourceEl.getBoundingClientRect();
        const t = targetEl.getBoundingClientRect();
        // Barras fuera de la ventana visible miden 0x0: sin flecha a la nada.
        if (!s.width || !s.height || !t.width || !t.height) continue;
        lines.push({
          id: rel.id,
          x1: s.right - bodyRect.left,
          y1: s.top + s.height / 2 - bodyRect.top,
          x2: t.left - bodyRect.left,
          y2: t.top + t.height / 2 - bodyRect.top,
          isCritical: criticalPath.criticalEdgeIds.has(rel.id),
        });
      }
      setDependencyLines(lines);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    return () => observer.disconnect();
  }, [scheduledTasks, blockingRelations, criticalPath, pixelsPerDay]);

  // Center the view on today the first time it becomes available, so opening
  // the Gantt chart on a long-running project doesn't drop you at the start
  // of the timeline with today scrolled off-screen. `projectId` is listed as
  // a dependency (even though the effect body doesn't use it directly)
  // because switching projects can leave `todayInRange` unchanged (true on
  // both the old and new project) while still resetting the one-time guard
  // above during render — without `projectId` here, React would bail out of
  // re-running this effect since neither `todayInRange` nor `scrollToToday`
  // actually changed value, and the newly selected project would never get
  // its auto-center.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- projectId is intentionally listed to force a re-run on project switch; see comment above.
  useLayoutEffect(() => {
    if (
      hasCenteredOnTodayRef.current ||
      !todayInRange ||
      scheduledTasks.length === 0 ||
      !todayCellRef.current
    )
      return;
    hasCenteredOnTodayRef.current = true;
    scrollToToday("auto");
  }, [todayInRange, scrollToToday, projectId, scheduledTasks.length]);

  return (
    <ProjectLayout
      projectId={projectId}
      workspaceId={workspaceId}
      activeView="gantt"
      toolbar={
        <ProjectToolbar
          view={view}
          display={
            <>
              <DisplaySection>
                <LayoutSwitch
                  workspaceId={workspaceId}
                  projectId={projectId}
                  currentRoute="gantt"
                  currentView="gantt"
                />
              </DisplaySection>
              <DisplaySection>
                <WeekStartControl />
              </DisplaySection>
            </>
          }
        />
      }
      summary={
        <TaskCount shown={scheduledTasks.length} total={parsedTasks.length} />
      }
      filterBar={
        <ActiveFiltersBar
          subjects={view.subjects}
          onClear={view.filters.clearFilters}
          customFieldValues={view.filters.customFieldValues}
        />
      }
    >
      <PageTitle
        title={
          project
            ? t("tasks:gantt.pageTitle", { name: project.name })
            : undefined
        }
      />
      <div className="flex h-full min-h-0 flex-col bg-background">
        <div className="border-b border-border/80 px-3 py-2 sm:px-4">
          <h1 className="sr-only">{t("tasks:gantt.title")}</h1>
          <div className="flex flex-wrap items-center gap-2">
            {timeline && (
              <>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={t("tasks:gantt.previousPeriod")}
                  disabled={!timeline.hasPrevious}
                  onClick={() =>
                    showDate(addDays(timeline.rangeStart, -GANTT_WINDOW_DAYS))
                  }
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <input
                  type="date"
                  aria-label={t("tasks:gantt.periodStart")}
                  className="h-9 min-w-0 rounded-md border border-border bg-background px-2 text-base sm:h-8 sm:text-sm"
                  min={format(timeline.minimumStart, "yyyy-MM-dd")}
                  max={format(timeline.maximumStart, "yyyy-MM-dd")}
                  value={format(timeline.rangeStart, "yyyy-MM-dd")}
                  onChange={(event) => {
                    const date = parseTaskDate(event.target.value);
                    if (date) showDate(date);
                  }}
                />
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  – {format(timeline.rangeEnd, "MMM d, yyyy")}
                </span>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={t("tasks:gantt.nextPeriod")}
                  disabled={!timeline.hasNext}
                  onClick={() =>
                    showDate(addDays(timeline.rangeStart, GANTT_WINDOW_DAYS))
                  }
                >
                  <ChevronRight className="size-4" />
                </Button>
              </>
            )}

            <div className="flex shrink-0 items-center gap-0.5 rounded-md border border-border bg-muted/40 p-0.5">
              {GANTT_ZOOM_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={zoomLevel === level}
                  onClick={() => setZoomLevel(level)}
                  className={cn(
                    "min-h-9 touch-manipulation rounded px-2 text-xs font-medium transition-colors sm:min-h-0 sm:py-1",
                    zoomLevel === level
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t(`tasks:gantt.zoom.${level}`)}
                </button>
              ))}
            </div>

            {criticalPath.criticalTaskIds.size > 0 ? (
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 rounded-sm border-2 border-destructive"
                />
                {t("tasks:gantt.criticalPathLegend")}
              </div>
            ) : null}

            <Button
              variant="outline"
              size="xs"
              className="h-9 touch-manipulation sm:h-auto"
              aria-label={t("tasks:gantt.jumpToToday")}
              onClick={() => scrollToToday()}
              disabled={!todayInRange || scheduledTasks.length === 0}
            >
              <Calendar className="size-3.5" />
              <span className="hidden sm:inline">
                {t("tasks:gantt.jumpToToday")}
              </span>
            </Button>

            <Button
              variant="outline"
              size="xs"
              className="h-9 touch-manipulation sm:hidden"
              aria-pressed={showTaskRail}
              onClick={() => setIsTaskRailOpen((current) => !current)}
            >
              {showTaskRail ? (
                <ChevronLeft className="size-3.5" />
              ) : (
                <ChevronRight className="size-3.5" />
              )}
              {showTaskRail
                ? t("tasks:gantt.hideTasks")
                : t("tasks:gantt.showTasks")}
            </Button>
          </div>
        </div>

        {!timeline || parsedTasks.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6">
            <div className="max-w-sm text-center">
              <h2 className="text-sm font-semibold text-foreground">
                {t("tasks:gantt.noTasks")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("tasks:gantt.noTasksSubtitle")}
              </p>
            </div>
          </div>
        ) : scheduledTasks.length === 0 ? (
          <div className="flex flex-1 items-center justify-center px-6">
            <div className="max-w-sm text-center">
              <h2 className="text-sm font-semibold text-foreground">
                {t("tasks:gantt.noTasksFound")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("tasks:filterBar.noMatches")}
              </p>
            </div>
          </div>
        ) : (
          <div
            data-testid="gantt-scroll-container"
            className="min-h-0 flex-1 overflow-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]"
            style={{ scrollPaddingLeft: `${scrollPaddingLeftRem}rem` }}
          >
            <div className="relative min-w-max touch-pan-x touch-pan-y">
              <div className="sticky top-0 z-20 flex border-b border-border bg-background/95 backdrop-blur">
                {showTaskRail ? (
                  <div
                    className="sticky left-0 z-30 shrink-0 border-r border-border bg-background px-2 py-2.5 sm:w-80 sm:px-4 sm:py-3"
                    style={{
                      width: isMobile ? `${taskColumnWidthRem}rem` : undefined,
                    }}
                  >
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      {t("tasks:gantt.taskHeader")}
                    </p>
                  </div>
                ) : null}
                <div
                  className="grid shrink-0"
                  style={{
                    gridTemplateColumns: timeline.gridTemplateColumns,
                    minWidth: `${timeline.timelineMinWidthRem}rem`,
                  }}
                >
                  {timeline.days.map((day, index) => {
                    const showMonth =
                      index === 0 ||
                      !isSameMonth(day, timeline.days[index - 1] ?? day);

                    const isCurrentDay = isToday(day);

                    // En mes/trimestre cada columna mide pocos px: solo el
                    // nombre del mes, en su primer dia, desbordando a la derecha.
                    if (isCompactZoom) {
                      return (
                        <div
                          key={day.toISOString()}
                          ref={isCurrentDay ? todayCellRef : undefined}
                          className={cn(
                            "relative h-9 border-r border-border/40",
                            isCurrentDay && "bg-primary/10",
                          )}
                        >
                          {showMonth ? (
                            <span className="absolute top-1 left-0.5 whitespace-nowrap text-[10px] font-medium text-muted-foreground">
                              {format(day, "MMM yyyy")}
                            </span>
                          ) : null}
                        </div>
                      );
                    }

                    return (
                      <div
                        key={day.toISOString()}
                        ref={isCurrentDay ? todayCellRef : undefined}
                        className={cn(
                          "border-r border-border/70 px-0.5 py-2 text-center sm:px-1",
                          isWeekend(day) && "bg-muted/25",
                        )}
                      >
                        <div className="h-4 text-[10px] font-medium text-muted-foreground">
                          {showMonth ? format(day, "MMM") : ""}
                        </div>
                        <div
                          className={cn(
                            "mx-auto flex size-6 items-center justify-center rounded-full text-xs font-medium",
                            isCurrentDay &&
                              "bg-primary text-primary-foreground",
                          )}
                        >
                          {format(day, "d")}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div ref={timelineBodyRef} className="relative">
                <div
                  ref={timelineTrackRef}
                  className="absolute inset-y-0 z-0 grid"
                  style={{
                    left: showTaskRail
                      ? isMobile
                        ? `${taskColumnWidthRem}rem`
                        : "20rem"
                      : "0rem",
                    gridTemplateColumns: timeline.gridTemplateColumns,
                    width: `${timeline.timelineMinWidthRem}rem`,
                  }}
                >
                  {timeline.days.map((day) => (
                    <div
                      key={`bg-line-${day.toISOString()}`}
                      className={cn(
                        "h-full min-h-0 border-r border-border/60",
                        !isCompactZoom && isWeekend(day) && "bg-muted/25",
                      )}
                    />
                  ))}
                </div>

                <div className="relative z-10 flex flex-col">
                  {scheduledTasks.map((task) => {
                    return (
                      <div
                        key={task.id}
                        className="grid items-stretch border-b border-border/70"
                        style={{
                          gridTemplateColumns: showTaskRail
                            ? isMobile
                              ? `${taskColumnWidthRem}rem max-content`
                              : "20rem max-content"
                            : "max-content",
                        }}
                      >
                        {showTaskRail ? (
                          <div className="sticky left-0 z-[11] h-full border-r border-border bg-background">
                            {/* div y no <button>: contiene el boton de colapsar y HTML no permite botones anidados. */}
                            <div
                              role="button"
                              tabIndex={0}
                              className="flex min-h-[44px] w-full min-w-0 cursor-pointer flex-col items-start justify-center gap-0.5 px-2 py-2 text-left transition-colors hover:bg-muted sm:min-h-0 sm:px-3 sm:py-1.5"
                              style={{
                                paddingLeft: `${task.level * 0.875 + (isMobile ? 0.5 : 0.75)}rem`,
                              }}
                              onClick={() =>
                                navigate({
                                  to: ".",
                                  search: { taskId: task.id },
                                  replace: true,
                                })
                              }
                              onKeyDown={(event) => {
                                if (event.key !== "Enter" && event.key !== " ")
                                  return;
                                event.preventDefault();
                                navigate({
                                  to: ".",
                                  search: { taskId: task.id },
                                  replace: true,
                                });
                              }}
                            >
                              <div className="flex w-full items-center gap-1.5">
                                {task.childCount > 0 ? (
                                  <button
                                    type="button"
                                    aria-expanded={
                                      !collapsedTaskIds.has(task.id)
                                    }
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      toggleCollapsed(task.id);
                                    }}
                                    onKeyDown={(event) =>
                                      event.stopPropagation()
                                    }
                                    className="flex-shrink-0 text-muted-foreground hover:text-foreground"
                                  >
                                    <ChevronRight
                                      className={cn(
                                        "size-3 transition-transform",
                                        !collapsedTaskIds.has(task.id) &&
                                          "rotate-90",
                                      )}
                                    />
                                  </button>
                                ) : (
                                  task.level > 0 && (
                                    <div className="w-3 flex-shrink-0" />
                                  )
                                )}
                                <div
                                  className="flex-shrink-0"
                                  title={t(
                                    `tasks:type.${task.issueType || "task"}`,
                                  )}
                                >
                                  {getIssueTypeIcon(task.issueType)}
                                </div>
                                <span className="max-w-[7rem] truncate rounded-full bg-secondary px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-secondary-foreground sm:max-w-none">
                                  {getStatusLabel(task.status)}
                                </span>
                                <span className="truncate text-[10px] text-muted-foreground">
                                  {project?.slug}-{task.number}
                                </span>
                              </div>
                              <p className="w-full line-clamp-1 text-xs font-medium leading-tight text-foreground">
                                {task.title}
                              </p>
                              <p className="w-full truncate text-[11px] leading-tight text-muted-foreground">
                                {format(task.scheduleStart, "MMM d, yyyy")} -{" "}
                                {format(task.scheduleEnd, "MMM d, yyyy")}
                                {task.assigneeName
                                  ? ` • ${task.assigneeName}`
                                  : ""}
                              </p>
                              {task.undatedChildCount > 0 ? (
                                <p className="w-full truncate text-[11px] leading-tight text-warning-foreground">
                                  {t("tasks:gantt.undatedChildren", {
                                    count: task.undatedChildCount,
                                  })}
                                </p>
                              ) : null}
                            </div>
                            {(task.scheduleEnd < timeline.rangeStart ||
                              task.scheduleStart > timeline.rangeEnd) && (
                              <button
                                type="button"
                                className="px-3 pb-2 text-xs text-primary underline"
                                onClick={() =>
                                  showDate(addDays(task.scheduleStart, -7))
                                }
                              >
                                {t("tasks:gantt.showTaskDates")}
                              </button>
                            )}
                          </div>
                        ) : null}

                        <div
                          className="relative min-h-11 shrink-0 select-none"
                          style={{
                            minWidth: `${timeline.timelineMinWidthRem}rem`,
                          }}
                        >
                          <GanttTaskBar
                            task={task}
                            timeline={timeline}
                            pixelsPerDay={pixelsPerDay}
                            isMobile={isMobile}
                            isCritical={criticalPath.criticalTaskIds.has(
                              task.id,
                            )}
                            progressPct={taskProgress.get(task.id) ?? 0}
                            barRef={setBarRef(task.id)}
                            onOpenTask={() =>
                              navigate({
                                to: ".",
                                search: { taskId: task.id },
                                replace: true,
                              })
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <GanttDependencyOverlay
                  lines={dependencyLines}
                  width={overlaySize.width}
                  height={overlaySize.height}
                />
              </div>
            </div>
          </div>
        )}

        <TaskDetailsSheet
          taskId={taskId}
          projectId={projectId}
          workspaceId={workspaceId}
          onClose={() =>
            navigate({
              to: ".",
              search: {},
              replace: true,
            })
          }
        />
      </div>
    </ProjectLayout>
  );
}
