import { closeAuthSheet, useAuthSheetRequest } from "@/lib/auth/authModalBus";
import { useProfile } from "@/lib/db/hooks";
import SignInSheet from "./SignInSheet";

export default function AuthPromptHost() {
  const req = useAuthSheetRequest();
  const region = useProfile().data?.country ?? "IN";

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
