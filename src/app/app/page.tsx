import React, { Suspense } from "react";
import { ChatWorkspace } from "@/components/ChatWorkspace";

export default function AppHomePage() {
  return (
    <Suspense>
      <ChatWorkspace initialMode="chat" />
    </Suspense>
  );
}

