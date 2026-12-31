import type { Metadata } from "next";
import Nav from "@/components/Nav";
import { AuthProvider } from "@/components/AuthContext";
import AppShell from "@/components/AppShell";
import { TimerProvider } from "@/components/TimerProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pomodora",
  description: "A simple Pomodora timer with progress tracking.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
      </head>
      <body>
        <AuthProvider>
          <TimerProvider>
            <Nav />
            <main className="container main">
              <AppShell>{children}</AppShell>
            </main>
            <footer className="site-footer">
              <div className="container footer-inner">
                <p className="footer-copy">
                  © {new Date().getFullYear()} Reyhaneh Khosravi · Pomodora. All
                  rights reserved.
                </p>
              </div>
            </footer>
          </TimerProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
