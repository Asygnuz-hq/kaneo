import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { ClientGantt } from "./client-gantt";
import type { ClientView } from "./types";

afterEach(cleanup);

const stream = (over: Partial<ClientView["streams"][number]>) =>
  ({
    name: "S",
    kind: "project",
    color: null,
    startDate: null,
    endDate: null,
    projectedEnd: null,
    ...over,
  }) as ClientView["streams"][number];

const view = (
  streams: ClientView["streams"],
  milestones: ClientView["milestones"] = [],
) =>
  ({
    cycle: { start: "2026-03-02", end: "2026-03-27" },
    streams,
    milestones,
  }) as unknown as ClientView;

const today = new Date("2026-03-10T12:00:00");

describe("ClientGantt", () => {
  it("draws a bar with its projected extension and a service as a cycle band", () => {
    const { container } = render(
      <ClientGantt
        today={today}
        view={view([
          stream({
            name: "Proyecto",
            startDate: "2026-03-04",
            endDate: "2026-03-13",
            projectedEnd: "2026-03-20",
          }),
          stream({ name: "Soporte", kind: "service" }),
        ])}
      />,
    );
    const row = (i: number) =>
      container.querySelector(`[data-stream-row="${i}"]`) as HTMLElement;
    expect(row(0).querySelector('[data-bar="stream"]')).not.toBeNull();
    expect(row(0).querySelector('[data-bar="projected"]')).not.toBeNull();
    expect(row(1).querySelector('[data-bar="cycle"]')).not.toBeNull();
    expect(row(1).querySelector('[data-bar="projected"]')).toBeNull();
    expect(container.querySelector("[data-today]")).not.toBeNull();
  });

  it("places milestones in their stream row with title and date only", () => {
    const { container } = render(
      <ClientGantt
        today={today}
        view={view(
          [stream({ name: "A" }), stream({ name: "B" })],
          [{ stream: 1, title: "Entrega 1", date: "2026-03-12" }],
        )}
      />,
    );
    const marker = container.querySelector('[data-milestone="Entrega 1"]');
    expect(
      marker?.closest("[data-stream-row]")?.getAttribute("data-stream-row"),
    ).toBe("1");
    expect(marker?.getAttribute("aria-label")).toBe("Entrega 1 2026-03-12");
  });

  it("renders nothing for an unreadable cycle", () => {
    const bad = { ...view([]), cycle: { start: "x", end: "y" } };
    const { container } = render(<ClientGantt view={bad} />);
    expect(container).toBeEmptyDOMElement();
  });
});
