import { useEffect } from "react";
import { Toast } from "@/components/ui/Toast";
import { setOnSessionExpired } from "@/lib/api/client";
import { closeAuthSheet, useAuthSheetRequest } from "@/lib/auth/authModalBus";
import { useProfile } from "@/lib/db/hooks";
import SignInSheet from "./SignInSheet";

export default function AuthPromptHost() {
  const req = useAuthSheetRequest();
  const region = useProfile().data?.country;

  useEffect(() => {
    setOnSessionExpired(() => {
      Toast.show({ text: "Session expired. Sign in again to sync.", variant: "default" });
    });
    return () => {
      setOnSessionExpired(null);
    };
  }, []);

  return (
    <SignInSheet
      visible={req.open}
      region={region}
      subtitle={req.reason}
      onClose={closeAuthSheet}
      onSignedIn={(res) => {
        const cb = req.onSignedIn;
        closeAuthSheet();
        cb?.(res);
      }}
    />
  );
}
