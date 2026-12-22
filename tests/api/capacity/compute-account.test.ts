import { describe, expect, it } from "vite-plus/test";
import {
  type AccountInput,
  computeAccount,
} from "../../../apps/api/src/capacity/engine/compute-account";

// Two weeks, Mon 2026-03-02 to Fri 2026-03-13: 10 working days, no holidays.
const base = (over: Partial<AccountInput> = {}): AccountInput => ({
  name: "Cuenta demo",
  clientLabel: "Cliente demo",
  hoursPerDay: 8,
  reservePct: 20,
  eveFactor: 0.5,
  cycleStart: "2026-03-02",
  cycleEnd: "2026-03-13",
  clientPending: null,
  members: [
    {
      userId: "u1",
      name: "Ana",
      roleLabel: "Dev",
      dailyHours: 8,
      hoursTbc: false,
      allocationTbc: false,
      noReserve: false,
      absences: [],
    },
    {
      userId: "u2",
      name: "Beto",
      roleLabel: "QA",
      dailyHours: 8,
      hoursTbc: false,
      allocationTbc: false,
      noReserve: true,
      absences: [],
    },
  ],
  streams: [
    {
      id: "svc",
      name: "Soporte",
      kind: "service",
      businessUnits: ["Retail"],
      apps: "App A",
      startDate: null,
      endDate: null,
      projectedEnd: null,
      projectedEndNote: null,
      color: null,
      position: 0,
    },
    {
      id: "prj",
      name: "Proyecto X",
      kind: "project",
      businessUnits: ["Retail", "Banca"],
      apps: null,
      startDate: "2026-03-02",
      endDate: "2026-03-13",
      projectedEnd: null,
      projectedEndNote: null,
      color: null,
      position: 1,
    },
  ],
  allocations: [
    { streamId: "svc", userId: "u1", hoursPerDay: 2 },
    { streamId: "prj", userId: "u1", hoursPerDay: 3 },
    { streamId: "prj", userId: "u2", hoursPerDay: 4 },
  ],
  tasks: [],
  ...over,
});

describe("computeAccount", () => {
  it("computes the person's day and cycle capacity", () => {
    const r = computeAccount(base());
    const ana = r.people[0];
    expect(r.cycle.factorDays).toBe(10);
    expect(ana.reserveH).toBeCloseTo(1.6);
    expect(ana.freeH).toBeCloseTo(4.4); // 8 - 1.6 - 2
    expect(ana.netCycleH).toBeCloseTo(44);
    // Project quota only: 3 h x 10 days.
    expect(ana.occupiedCycleH).toBe(30);
    expect(ana.util).toBeCloseTo(30 / 44);
    expect(ana.light).toBe("green");
    expect(r.people[1].reserveH).toBe(0);
    expect(r.totals.byKind).toEqual({ service: 2, management: 0, project: 7 });
  });

  it("does not double count: tasks inside the assignment add nothing", () => {
    const r = computeAccount(
      base({
        tasks: [
          {
            streamId: "prj",
            estimatedHours: 10,
            progress: 0,
            assigneeIds: ["u1", "u2"],
          },
        ],
      }),
    );
    // 5 h each, well under 30 h / 40 h assigned.
    expect(r.people[0].extraCycleH).toBe(0);
    expect(r.people[0].occupiedCycleH).toBe(30);
    expect(r.streams[1].pendingH).toBe(10);
    expect(r.streams[1].coveredH).toBe(10);
    expect(r.streams[1].extraH).toBe(0);
  });

  it("adds only the excess over the assignment and turns red when it does not fit", () => {
    const r = computeAccount(
      base({
        tasks: [
          {
            streamId: "prj",
            estimatedHours: 30,
            progress: 0,
            assigneeIds: ["u1"],
          },
          {
            streamId: "prj",
            estimatedHours: 30,
            progress: 0.5,
            assigneeIds: ["u1"],
          },
        ],
      }),
    );
    const ana = r.people[0];
    // pending 30 + 15 = 45 against 30 assigned -> 15 extra.
    expect(ana.extraCycleH).toBeCloseTo(15);
    expect(ana.occupiedCycleH).toBeCloseTo(45);
    expect(ana.util).toBeCloseTo(45 / 44);
    expect(ana.light).toBe("red");
    expect(r.streams[1].extraH).toBeCloseTo(15);
  });

  it("counts extra for a stream where the person has no allocation", () => {
    const r = computeAccount(
      base({
        tasks: [
          {
            streamId: "svc",
            estimatedHours: 5,
            progress: 0,
            assigneeIds: ["u2"],
          },
        ],
      }),
    );
    // Beto has no service allocation: all 5 h are extra.
    expect(r.people[1].extraCycleH).toBe(5);
    expect(r.people[1].occupiedCycleH).toBe(40 + 5);
  });

  it("reduces a person's capacity on their absence days", () => {
    const input = base();
    input.members[0].absences = [{ start: "2026-03-02", end: "2026-03-06" }];
    const ana = computeAccount(input).people[0];
    expect(ana.netCycleH).toBeCloseTo(4.4 * 5);
    expect(ana.occupiedCycleH).toBe(15);
  });

  it("limits project quota to the stream's own window", () => {
    const input = base();
    input.streams[1].endDate = "2026-03-06";
    const r = computeAccount(input);
    expect(r.people[0].occupiedCycleH).toBe(15);
  });

  it("flags a stream with work but no people, and late streams", () => {
    const input = base();
    input.streams.push({
      ...input.streams[1],
      id: "orphan",
      name: "Sin gente",
      endDate: "2026-03-06",
      projectedEnd: "2026-03-10",
      position: 2,
    });
    input.tasks = [
      {
        streamId: "orphan",
        estimatedHours: 8,
        progress: 0,
        assigneeIds: [],
        dueDate: "2026-03-09",
      },
      {
        streamId: "orphan",
        estimatedHours: null,
        progress: 0,
        assigneeIds: [],
      },
    ];
    const r = computeAccount(input);
    const s = r.streams[2];
    expect(s.unassignedPendingH).toBe(8);
    expect(s.tasksWithoutEstimate).toBe(1);
    expect(s.light).toBe("red");
    expect(s.cycle.late).toBe(true);
    const codes = r.pending.map((p) => p.code);
    expect(codes).toContain("stream_without_people");
    expect(codes).toContain("tasks_unassigned");
    expect(codes).toContain("tasks_without_estimate");
  });

  it("reports overload and automatic pending items", () => {
    const input = base({
      clientPending: "Confirmar acceso\n\nValidar alcance",
    });
    input.members[0].allocationTbc = true;
    input.allocations[0].hoursPerDay = 7;
    input.streams[1].startDate = null;
    input.streams[1].endDate = null;
    input.streams[0].businessUnits = [];
    const r = computeAccount(input);
    expect(r.people[0].overloadH).toBeGreaterThan(0);
    const byCode = (c: string) => r.pending.filter((p) => p.code === c);
    expect(byCode("provisional_allocation")[0].subjects).toEqual(["Ana"]);
    expect(byCode("over_allocated")).toHaveLength(1);
    expect(byCode("over_allocated")[0].audience).toBe("internal");
    expect(byCode("capacity_to_confirm")).toEqual([
      {
        code: "capacity_to_confirm",
        audience: "client",
        subjects: [],
        hours: undefined,
      },
    ]);
    expect(byCode("missing_dates")[0].subjects).toEqual(["Proyecto X"]);
    expect(byCode("missing_unit")[0].subjects).toEqual(["Soporte"]);
    expect(byCode("manual").map((p) => p.subjects[0])).toEqual([
      "Confirmar acceso",
      "Validar alcance",
    ]);
  });

  it("does not turn a person red for a daily split over the jornada alone", () => {
    const input = base({});
    input.tasks = [];
    input.allocations[0].hoursPerDay = 9;
    const r = computeAccount(input);
    expect(r.people[0].overloadH).toBeGreaterThan(0);
    expect(r.people[0].light).toBe("green");
  });

  it("computes stream progress from estimates", () => {
    const r = computeAccount(
      base({
        tasks: [
          {
            streamId: "prj",
            estimatedHours: 10,
            progress: 1,
            assigneeIds: ["u1"],
          },
          {
            streamId: "prj",
            estimatedHours: 10,
            progress: 0,
            assigneeIds: ["u1"],
          },
        ],
      }),
    );
    expect(r.streams[1].progressPct).toBe(50);
  });
});
