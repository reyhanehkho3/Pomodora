import type { Metadata } from "next";
import Nav from "@/components/Nav";
import { AuthProvider } from "@/components/AuthContext";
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
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("pomodoro.theme.v1");if(t!=="light"&&t!=="dark"){t="dark";}document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme="dark";}`,
          }}
        />
      </head>
      <body>
        <AuthProvider>
          <Nav />
          <main className="container main">{children}</main>
          <footer className="site-footer">
            <div className="container footer-inner">
              <p className="footer-copy">
                © {new Date().getFullYear()} Reyhaneh Khosravi · Pomodora. All
                rights reserved.
              </p>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
