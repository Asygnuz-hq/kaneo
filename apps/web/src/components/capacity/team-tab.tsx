import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NumberInput } from "./number-input";
import type { AccountMember, CapacityEditor } from "./types";

export type WorkspacePerson = { userId: string; name: string };

type TeamTabProps = {
  members: AccountMember[];
  workspacePeople: WorkspacePerson[];
  hoursPerDay: number;
  editor: CapacityEditor;
};

function MemberRow({
  member,
  hoursPerDay,
  editor,
}: {
  member: AccountMember;
  hoursPerDay: number;
  editor: CapacityEditor;
}) {
  const { t } = useTranslation();
  const save = (body: Parameters<CapacityEditor["saveMember"]>[1]) =>
    editor.saveMember(member.userId, body);
  const text = (key: "roleLabel" | "note", label: string) => (
    <Input
      key={member[key] ?? ""}
      aria-label={`${member.name} · ${label}`}
      defaultValue={member[key] ?? ""}
      onBlur={(e) => {
        const next = e.target.value.trim() || null;
        if (next !== member[key]) save({ [key]: next });
      }}
    />
  );
  const toggle = (
    key: "hoursTbc" | "allocationTbc" | "noReserve",
    label: string,
  ) => (
    <Switch
      aria-label={`${member.name} · ${label}`}
      checked={member[key]}
      onCheckedChange={(checked) => save({ [key]: checked })}
    />
  );

  return (
    <TableRow>
      <TableCell className="font-medium">{member.name}</TableCell>
      <TableCell>{text("roleLabel", t("capacity:team.role"))}</TableCell>
      <TableCell className="w-28">
        <NumberInput
          key={member.dailyHours ?? "none"}
          label={`${member.name} · ${t("capacity:team.dailyHours")}`}
          value={member.dailyHours}
          placeholder={String(hoursPerDay)}
          max={24}
          onCommit={(v) => {
            if (v !== member.dailyHours) save({ dailyHours: v });
          }}
        />
      </TableCell>
      <TableCell>{toggle("hoursTbc", t("capacity:team.hoursTbc"))}</TableCell>
      <TableCell>
        {toggle("allocationTbc", t("capacity:team.allocationTbc"))}
      </TableCell>
      <TableCell>{toggle("noReserve", t("capacity:team.noReserve"))}</TableCell>
      <TableCell>{text("note", t("capacity:team.note"))}</TableCell>
      <TableCell>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t("capacity:team.remove", { name: member.name })}
          onClick={() => editor.removeMember(member.userId)}
        >
          <Trash2 />
        </Button>
      </TableCell>
    </TableRow>
  );
}

export function TeamTab({
  members,
  workspacePeople,
  hoursPerDay,
  editor,
}: TeamTabProps) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  const taken = new Set(members.map((m) => m.userId));
  const available = workspacePeople.filter((p) => !taken.has(p.userId));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Select value={picked} onValueChange={setPicked}>
          <SelectTrigger
            size="sm"
            className="sm:w-64"
            aria-label={t("capacity:team.pick")}
          >
            <SelectValue placeholder={t("capacity:team.pick")}>
              {available.find((p) => p.userId === picked)?.name}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {available.map((p) => (
              <SelectItem key={p.userId} value={p.userId}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          disabled={!picked || editor.isSaving}
          onClick={async () => {
            if (picked && (await editor.saveMember(picked, {})))
              setPicked(null);
          }}
        >
          {t("capacity:team.add")}
        </Button>
      </div>
      {members.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {t("capacity:team.empty")}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("capacity:team.person")}</TableHead>
              <TableHead>{t("capacity:team.role")}</TableHead>
              <TableHead>{t("capacity:team.dailyHours")}</TableHead>
              <TableHead>{t("capacity:team.hoursTbc")}</TableHead>
              <TableHead>{t("capacity:team.allocationTbc")}</TableHead>
              <TableHead>{t("capacity:team.noReserve")}</TableHead>
              <TableHead>{t("capacity:team.note")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((m) => (
              <MemberRow
                key={m.userId}
                member={m}
                hoursPerDay={hoursPerDay}
                editor={editor}
              />
            ))}
          </TableBody>
        </Table>
      )}
      <p className="text-muted-foreground text-xs">{t("capacity:team.hint")}</p>
    </div>
  );
}
