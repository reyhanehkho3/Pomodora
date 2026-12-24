import type { Metadata } from "next";
import Nav from "@/components/Nav";
import { AuthProvider } from "@/components/AuthContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pomodoro",
  description: "A simple Pomodoro timer with progress tracking.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <Nav />
          <main className="container main">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
