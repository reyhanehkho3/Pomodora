"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import MusicPlayer from "./MusicPlayer";

export default function AppShell({ children }: { children: ReactNode }) {
  const isTimer = usePathname() === "/";

  return (
    <div className={isTimer ? "app-shell is-timer" : "app-shell"}>
      {children}
      <MusicPlayer inline={isTimer} />
    </div>
  );
}
