import { and, eq, inArray } from "drizzle-orm";
import type { WSContext } from "hono/ws";
import db from "../database";
import { clientProjectAccessTable, taskTable } from "../database/schema";
import type { ProjectBroadcastMessage } from "./broadcast-adapter";

// ASYGNUZ: Service Desk portal sockets. They live outside projectConnections:
// that pool is revalidated as workspace members and would (rightly) close a
// client. A client only ever gets a content-free signal about a ticket it
// requested itself; anything else in the project (internal tasks, comments)
// is never sent. The client then refetches through its authorized endpoints.
type ClientConnection = { ws: WSContext; clientAccountId: string };

const SIGNAL_TYPES = new Set(["TASK_UPDATED", "COMMENT_UPDATED"]);
const clientConnections = new Map<string, Set<ClientConnection>>();

export function addClientConnection(
  projectId: string,
  ws: WSContext,
  clientAccountId: string,
) {
  const conn = { ws, clientAccountId };
  const set = clientConnections.get(projectId) ?? new Set();
  set.add(conn);
  clientConnections.set(projectId, set);
  return conn;
}

export function removeClientConnection(
  projectId: string,
  conn: ClientConnection,
) {
  const set = clientConnections.get(projectId);
  if (set?.delete(conn) && set.size === 0) clientConnections.delete(projectId);
}

export function closeClientConnections(projectId: string) {
  for (const conn of clientConnections.get(projectId) ?? []) {
    try {
      conn.ws.close(1008, "Project workspace changed");
    } catch {
      /* Already closed. */
    }
  }
  clientConnections.delete(projectId);
}

export async function deliverToClientConnections(
  projectId: string,
  message: ProjectBroadcastMessage,
) {
  const connections = clientConnections.get(projectId);
  if (!connections?.size || !message.taskId || !SIGNAL_TYPES.has(message.type))
    return;
  const recipients = [...connections];
  try {
    // The ticket must be the client's own and the client must still have
    // access to the project, re-read on every delivery.
    const rows = await db
      .select({ clientAccountId: taskTable.requestedByClientId })
      .from(taskTable)
      .innerJoin(
        clientProjectAccessTable,
        and(
          eq(clientProjectAccessTable.projectId, taskTable.projectId),
          eq(
            clientProjectAccessTable.clientAccountId,
            taskTable.requestedByClientId,
          ),
        ),
      )
      .where(
        and(
          eq(taskTable.id, message.taskId),
          eq(taskTable.projectId, projectId),
          inArray(
            taskTable.requestedByClientId,
            recipients.map((conn) => conn.clientAccountId),
          ),
        ),
      );
    const allowed = new Set(rows.map((row) => row.clientAccountId));
    const payload = JSON.stringify({
      type: message.type,
      projectId,
      taskId: message.taskId,
    });
    for (const conn of recipients) {
      if (!allowed.has(conn.clientAccountId)) continue;
      try {
        conn.ws.send(payload);
      } catch {
        removeClientConnection(projectId, conn);
      }
    }
  } catch (error) {
    console.error("Failed to deliver a client portal signal:", error);
  }
}
