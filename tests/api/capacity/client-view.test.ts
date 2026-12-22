import { describe, expect, it } from "vite-plus/test";
import { toClientCapacityView } from "../../../apps/api/src/capacity/engine/client-view";
import {
  type AccountInput,
  computeAccount,
} from "../../../apps/api/src/capacity/engine/compute-account";

// Every internal-only value carries a marker so a leak is easy to spot.
const input = {
  name: "Cuenta demo",
  clientLabel: "Cliente demo",
  hoursPerDay: 7.77,
  reservePct: 20,
  eveFactor: 0.5,
  cycleStart: "2026-03-02",
  cycleEnd: "2026-03-13",
  clientPending: "Confirmar alcance",
  internalNotes: "SECRET-INTERNAL-NOTES",
  hourlyRateCents: 987654,
  members: [
    {
      userId: "user_SECRET_1",
      name: "Ana",
      roleLabel: "Dev",
      dailyHours: 8,
      hoursTbc: true,
      allocationTbc: true,
      noReserve: false,
      absences: [],
      email: "secret-person@example.com",
      note: "SECRET-MEMBER-NOTE",
      billRateCents: 123456,
      hourlyRateCents: 654321,
      actualHours: 4242,
    },
  ],
  streams: [
    {
      id: "stream_SECRET_1",
      projectId: "project_SECRET_1",
      name: "Proyecto X",
      kind: "project",
      businessUnits: ["Retail"],
      apps: "App A",
      startDate: "2026-03-02",
      endDate: "2026-03-13",
      projectedEnd: "2026-03-20",
      projectedEndNote: "Depende del cliente",
      color: "#336699",
      position: 0,
    },
  ],
  allocations: [
    { streamId: "stream_SECRET_1", userId: "user_SECRET_1", hoursPerDay: 3 },
  ],
  milestones: [
    { streamId: "stream_SECRET_1", title: "Entrega 1", date: "2026-03-10" },
    { streamId: "stream_unknown", title: "Huérfano", date: "2026-03-11" },
  ],
  tasks: [
    {
      streamId: "stream_SECRET_1",
      estimatedHours: 10,
      progress: 0.5,
      assigneeIds: ["user_SECRET_1"],
      title: "SECRET-TASK-TITLE",
    },
    {
      streamId: "stream_SECRET_1",
      estimatedHours: null,
      progress: 0,
      assigneeIds: [],
    },
  ],
} as unknown as AccountInput;

describe("toClientCapacityView", () => {
  const view = toClientCapacityView(input, computeAccount(input));
  const json = JSON.stringify(view);

  it("never contains sensitive fields or values", () => {
    for (const secret of [
      "SECRET",
      "secret-person@example.com",
      "987654",
      "123456",
      "654321",
      "4242",
      "7.77",
      "internalNotes",
      "hourlyRate",
      "billRate",
      "actualHours",
      "email",
      "userId",
      "projectId",
      'note"',
      "tasks_without_estimate",
      "tasks_unassigned",
    ]) {
      expect(json).not.toContain(secret);
    }
  });

  it("has exactly the allowlisted keys", () => {
    expect(Object.keys(view).sort()).toEqual(
      [
        "byKind",
        "clientLabel",
        "cycle",
        "milestones",
        "name",
        "pending",
        "people",
        "streams",
        "totals",
        "unitGroups",
      ].sort(),
    );
    expect(Object.keys(view.people[0]).sort()).toEqual(
      [
        "allocationProvisional",
        "assignedH",
        "dayH",
        "freeH",
        "hoursEstimated",
        "name",
        "reserveH",
        "roleLabel",
        "segments",
      ].sort(),
    );
    expect(Object.keys(view.streams[0]).sort()).toEqual(
      [
        "apps",
        "businessUnits",
        "color",
        "endDate",
        "hoursPerDay",
        "kind",
        "late",
        "name",
        "progressPct",
        "projectedEnd",
        "projectedEndNote",
        "startDate",
        "team",
      ].sort(),
    );
  });

  it("rounds float noise in emitted hours to 2 decimals", () => {
    const noisy = structuredClone(input);
    noisy.allocations[0].hoursPerDay = 0.1 + 0.2;
    const v = toClientCapacityView(noisy, computeAccount(noisy));
    expect(v.streams[0].team[0].hours).toBe(0.3);
    const numbers = JSON.stringify(v).match(/\d+\.\d{3,}/g);
    expect(numbers).toBeNull();
  });

  it("does not name over-allocated people nor show an over KPI", () => {
    const over = structuredClone(input);
    over.allocations[0].hoursPerDay = 9;
    const v = toClientCapacityView(over, computeAccount(over));
    expect(v.totals).toEqual({ dayH: 8, reserveH: 1.6, freeH: 0 });
    expect(v.pending.map((p) => p.code)).toContain("capacity_to_confirm");
    expect(v.pending.map((p) => p.code)).not.toContain("over_allocated");
    expect(
      v.pending.find((p) => p.code === "capacity_to_confirm")?.subjects,
    ).toEqual([]);
  });

  it("clips an over-allocated person to their day so it cannot be deduced", () => {
    const over = structuredClone(input);
    over.allocations[0].hoursPerDay = 9;
    const v = toClientCapacityView(over, computeAccount(over));
    const p = v.people[0];
    expect(p.dayH).toBe(8);
    expect(p.reserveH + p.assignedH).toBeLessThanOrEqual(p.dayH);
    expect(p.segments).toEqual([{ stream: 0, kind: "project", hours: 6.4 }]);
    expect(v.streams[0].team).toEqual([{ person: 0, hours: 6.4 }]);
    expect(v.streams[0].hoursPerDay).toBe(6.4);
    expect(v.byKind.project).toBe(6.4);
    expect(JSON.stringify(v)).not.toMatch(/\b9\b/);
  });

  it("exposes milestones by stream position, title and date only", () => {
    expect(view.milestones).toEqual([
      { stream: 0, title: "Entrega 1", date: "2026-03-10" },
    ]);
  });

  it("keeps names and roles, and refers to people by position", () => {
    expect(view.people[0]).toMatchObject({
      name: "Ana",
      roleLabel: "Dev",
      dayH: 8,
    });
    expect(view.streams[0].team).toEqual([{ person: 0, hours: 3 }]);
    expect(view.people[0].segments).toEqual([
      { stream: 0, kind: "project", hours: 3 },
    ]);
  });

  it("flags provisional allocation and groups units", () => {
    expect(view.pending.map((p) => p.code)).toEqual([
      "provisional_allocation",
      "manual",
    ]);
    expect(view.unitGroups).toEqual([
      { scope: "exclusive", unit: "Retail", hoursPerDay: 3, streams: [0] },
    ]);
    expect(view.streams[0].late).toBe(true);
    expect(view.streams[0].progressPct).toBe(50);
  });
});
