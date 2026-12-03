import AppLayout from "@/components/layout/AppLayout";

export default function PantryLoading() {
  return (
    <AppLayout>
      <div className="space-y-7 animate-pulse">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div className="space-y-2">
            <div className="h-10 w-44 rounded-xl bg-[#EFE8DF]" />
            <div className="hidden md:block h-4 w-36 rounded-lg bg-[#F5EFE8]" />
          </div>
          <div className="flex gap-3">
            <div className="h-11 flex-1 md:w-32 rounded-xl bg-[#EFE8DF]" />
            <div className="h-11 flex-1 md:w-36 rounded-xl bg-[#F5EFE8]" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 md:gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-24 rounded-[1.25rem] bg-white/80 border border-[#F2ECE4] p-4 flex items-center justify-between gap-3"
            >
              <div className="space-y-2 flex-1">
                <div className="h-4 w-2/3 rounded-md bg-[#EFE8DF]" />
                <div className="h-3.5 w-1/2 rounded-md bg-[#F5EFE8]" />
              </div>
              <div className="flex gap-1.5">
                <div className="w-8 h-8 rounded-full bg-[#F5EFE8]" />
                <div className="w-8 h-8 rounded-full bg-[#F5EFE8]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppLayout>
  );
}