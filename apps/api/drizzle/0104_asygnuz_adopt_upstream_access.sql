-- ASYGNUZ: adopta el acceso por proyecto de upstream (por persona) a partir de
-- project_member (por proyecto). project_member se conserva para poder volver atras.
-- Se aplica solo a workspaces con al menos un proyecto con filas en project_member,
-- y a miembros que no sean owner/admin del workspace ni admin de instancia
-- (los admin del workspace ven todo en el modelo del fork y siguen viendo todo
-- porque sin fila en workspace_member_access upstream no los restringe).
-- Idempotente: ON CONFLICT DO NOTHING. Diferencia conocida: los proyectos
-- nuevos no seran visibles para miembros restringidos hasta que se les concedan.
INSERT INTO "workspace_member_access" ("id", "workspace_id", "user_id", "project_access")
SELECT gen_random_uuid()::text, wm."workspace_id", wm."user_id", 'selected'
FROM "workspace_member" wm
JOIN "user" u ON u."id" = wm."user_id"
WHERE NOT ('owner' = ANY(string_to_array(wm."role", ',')))
  AND NOT ('admin' = ANY(string_to_array(wm."role", ',')))
  AND NOT ('admin' = ANY(string_to_array(coalesce(u."role", ''), ',')))
  AND EXISTS (
    SELECT 1 FROM "project" p
    JOIN "project_member" pm ON pm."project_id" = p."id"
    WHERE p."workspace_id" = wm."workspace_id"
  )
ON CONFLICT ("workspace_id", "user_id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "workspace_member_project" ("id", "workspace_id", "user_id", "project_id")
SELECT gen_random_uuid()::text, wma."workspace_id", wma."user_id", p."id"
FROM "workspace_member_access" wma
JOIN "project" p ON p."workspace_id" = wma."workspace_id"
WHERE wma."project_access" = 'selected'
  AND EXISTS (
    SELECT 1 FROM "workspace_member" wm
    WHERE wm."workspace_id" = wma."workspace_id" AND wm."user_id" = wma."user_id"
  )
  AND (
    NOT EXISTS (SELECT 1 FROM "project_member" pm WHERE pm."project_id" = p."id")
    OR EXISTS (
      SELECT 1 FROM "project_member" pm
      WHERE pm."project_id" = p."id" AND pm."user_id" = wma."user_id"
    )
  )
ON CONFLICT ("workspace_id", "user_id", "project_id") DO NOTHING;
