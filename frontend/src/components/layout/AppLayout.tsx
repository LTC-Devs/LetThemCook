import Header from "@/components/layout/Header";
import BottomNav, { DesktopNav } from "@/components/layout/BottomNav";

export default function AppLayout({
  children,
  showBottomNav = true,
  showDesktopNav,
  showProfile = true,
  userInitial = " ",
}: {
  children: React.ReactNode;
  showBottomNav?: boolean;
  showDesktopNav?: boolean;
  showProfile?: boolean;
  userInitial?: string;
}) {
  const renderDesktopNav = showDesktopNav ?? showProfile;

  return (
    <div className="min-h-screen w-full flex flex-col overflow-x-clip">
      <header className="sticky top-0 z-30 w-full md:bg-[#FDFBF7]/90 md:backdrop-blur-md md:border-b md:border-[#F2ECE4]/80">
        {/* Mobile-only smooth gradient fade (ends cleanly above page titles) */}
        <div
          aria-hidden="true"
          className="md:hidden absolute inset-x-0 top-0 h-[76px] pointer-events-none"
          style={{
            background:
              "linear-gradient(to bottom, rgba(253,251,247,0.96) 55%, rgba(253,251,247,0) 100%)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            maskImage: "linear-gradient(to bottom, black 65%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to bottom, black 65%, transparent 100%)",
          }}
        />

        <div className="relative z-10 max-w-6xl mx-auto px-5 md:px-8 pt-4 pb-3 md:py-3.5 flex items-center">
          <div className="w-full">
            <Header showProfile={showProfile} userInitial={userInitial} />
          </div>
          {renderDesktopNav && (
            <div className="hidden md:flex absolute left-1/2 -translate-x-1/2">
              <DesktopNav />
            </div>
          )}
        </div>
      </header>

      <main
        className={`flex-1 w-full max-w-6xl mx-auto px-5 md:px-8 pt-4 md:pt-9 ${
          showBottomNav ? "pb-24 md:pb-12" : "pb-10 md:pb-12"
        }`}
      >
        {children}
      </main>

      {showBottomNav && <BottomNav />}
    </div>
  );
}