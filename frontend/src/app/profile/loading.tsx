import AppLayout from "@/components/layout/AppLayout";

export default function ProfileLoading() {
  return (
    <AppLayout>
      <div className="space-y-6 animate-pulse">
        <div className="space-y-2">
          <div className="h-10 w-60 rounded-xl bg-[#EFE8DF]" />
          <div className="hidden md:block h-4 w-80 rounded-lg bg-[#F5EFE8]" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-5 space-y-5">
            <div className="h-28 rounded-[1.25rem] bg-white/80 border border-[#F2ECE4]" />
            <div className="h-48 rounded-[1.25rem] bg-white/80 border border-[#F2ECE4]" />
          </div>
          <div className="lg:col-span-7 h-80 rounded-[1.25rem] bg-white/80 border border-[#F2ECE4]" />
        </div>
      </div>
    </AppLayout>
  );
}