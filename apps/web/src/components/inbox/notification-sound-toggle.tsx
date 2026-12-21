import { Volume2, VolumeX } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  isNotificationSoundEnabled,
  setNotificationSoundEnabled,
} from "@/lib/notification-sound";

// ASYGNUZ: per-device switch for the chime played on a live notification.
export function NotificationSoundToggle() {
  const { t } = useTranslation();
  const [soundOn, setSoundOn] = useState(isNotificationSoundEnabled);
  const label = soundOn
    ? t("notifications:sound.turnOff")
    : t("notifications:sound.turnOn");

  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-pressed={soundOn}
      onClick={() => {
        setNotificationSoundEnabled(!soundOn);
        setSoundOn(!soundOn);
      }}
      className="text-muted-foreground any-pointer-coarse:size-11"
      title={label}
    >
      {soundOn ? <Volume2 /> : <VolumeX />}
      <span className="sr-only">{label}</span>
    </Button>
  );
}
