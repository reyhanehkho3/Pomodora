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
            __html: `try{var t=localStorage.getItem("pomodoro.theme.v1");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.dataset.theme=t;}catch(e){}`,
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
              <div className="footer-meta">
                <p className="footer-note">
                  Please do not copy or republish this project as your own
                  without permission.
                </p>
                <p className="footer-note">
                  Help &amp; permissions:{" "}
                  <a href="mailto:rkhosravi8506@gmail.com">
                    rkhosravi8506@gmail.com
                  </a>
                </p>
              </div>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
