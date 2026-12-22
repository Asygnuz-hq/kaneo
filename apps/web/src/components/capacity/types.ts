import type {
  useCapacityClientView,
  useLiveAccount,
} from "@/hooks/queries/capacity/use-capacity-queries";

export type LiveAccount = NonNullable<
  ReturnType<typeof useLiveAccount>["data"]
>;
export type AccountMember = LiveAccount["members"][number];
export type AccountStream = LiveAccount["streams"][number];
export type Allocation = LiveAccount["allocations"][number];
export type PersonResult = LiveAccount["calculated"]["people"][number];
export type StreamResult = LiveAccount["calculated"]["streams"][number];
export type ClientView = NonNullable<
  ReturnType<typeof useCapacityClientView>["data"]
>;
export type Light = PersonResult["light"];
export type StreamKind = AccountStream["kind"];

export type CapacityEditor = ReturnType<
  typeof import("@/hooks/mutations/capacity/use-capacity-editor").useCapacityEditor
>;
