import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const inter = localFont({
  src: "../fonts/Inter-VariableFont_opsz,wght.ttf",
  variable: "--font-inter",
  display: "swap",
});

const nunito = localFont({
  src: "../fonts/Nunito-VariableFont_wght.ttf",
  variable: "--font-nunito",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Let Them Cook",
  description: "Aplikacja do planowania posiłków",
  icons: {
    icon: "/logo.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" className={`${inter.variable} ${nunito.variable}`}>
      <body className="font-sans bg-[#FDFBF7] text-[#2D2623] min-h-screen flex flex-col antialiased relative overflow-x-clip">
        <div
          aria-hidden="true"
          className="fixed inset-0 -z-10 pointer-events-none bg-[#FDFBF7] bg-[url('/bg-app.png')] bg-cover bg-no-repeat bg-right md:bg-top-right"
        />
        {children}
      </body>
    </html>
  );
}