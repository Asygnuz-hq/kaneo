import { Link } from "@tanstack/react-router";
import { Archive } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  useArchiveCapacityAccount,
  useCreateCapacityAccount,
} from "@/hooks/mutations/capacity/use-capacity-accounts";
import { useCapacityAccounts } from "@/hooks/queries/capacity/use-capacity-queries";
import { toast } from "@/lib/toast";
import { formatDay } from "./format-day";

export function AccountsList({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation();
  const { data: accounts, isLoading } = useCapacityAccounts(workspaceId);
  const create = useCreateCapacityAccount(workspaceId);
  const archive = useArchiveCapacityAccount(workspaceId);
  const [name, setName] = useState("");
  const [archiving, setArchiving] = useState<{
    id: string;
    version: number;
    name: string;
  } | null>(null);
  const fail = (e: unknown) =>
    toast.error(e instanceof Error ? e.message : String(e));

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-semibold text-xl">{t("capacity:list.title")}</h1>
        <p className="max-w-2xl text-muted-foreground text-sm">
          {t("capacity:list.description")}
        </p>
      </header>
      <form
        className="flex max-w-md items-center gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          try {
            await create.mutateAsync(name.trim());
            setName("");
          } catch (error) {
            fail(error);
          }
        }}
      >
        <Input
          aria-label={t("capacity:list.newName")}
          placeholder={t("capacity:list.newName")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          type="submit"
          size="sm"
          disabled={create.isPending || !name.trim()}
        >
          {t("capacity:list.create")}
        </Button>
      </form>

      {isLoading ? (
        <p className="text-muted-foreground text-sm">{t("capacity:loading")}</p>
      ) : !accounts || accounts.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t("capacity:list.emptyTitle")}</EmptyTitle>
            <EmptyDescription>
              {t("capacity:list.emptyDescription")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((a) => (
            <Card
              key={a.id}
              className="relative transition-colors hover:bg-accent/40"
            >
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2 text-base">
                  <Link
                    to="/dashboard/workspace/$workspaceId/capacity/$accountId"
                    params={{ workspaceId, accountId: a.id }}
                    // The pseudo-element stretches the link over the whole card.
                    className="truncate hover:underline after:absolute after:inset-0"
                  >
                    {a.name}
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="relative z-10"
                    aria-label={t("capacity:list.archiveNamed", {
                      name: a.name,
                    })}
                    onClick={() =>
                      setArchiving({
                        id: a.id,
                        version: a.version,
                        name: a.name,
                      })
                    }
                  >
                    <Archive />
                  </Button>
                </CardTitle>
                <CardDescription className="space-y-1">
                  <span className="block">{a.clientLabel ?? "-"}</span>
                  <span className="block tabular-nums">
                    {formatDay(a.cycleStart, t("capacity:tbd"))} →{" "}
                    {formatDay(a.cycleEnd, t("capacity:tbd"))}
                  </span>
                  {a.visibleToClient ? (
                    <Badge variant="info" className="pointer-events-none">
                      {t("capacity:list.visible")}
                    </Badge>
                  ) : null}
                </CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={archiving !== null}
        onOpenChange={(open) => !open && setArchiving(null)}
        title={t("capacity:list.archiveTitle", { name: archiving?.name })}
        description={t("capacity:list.archiveDescription")}
        confirmLabel={t("capacity:list.archive")}
        onConfirm={async () => {
          if (archiving) {
            try {
              await archive.mutateAsync(archiving);
            } catch (error) {
              fail(error);
            }
          }
          setArchiving(null);
        }}
      />
    </div>
  );
}
