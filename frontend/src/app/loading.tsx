import AppLayout from "@/components/layout/AppLayout";

export default function HomeLoading() {
  return (
    <AppLayout>
      <div className="space-y-6 animate-pulse">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div className="space-y-2">
            <div className="h-10 w-72 rounded-xl bg-[#EFE8DF]" />
            <div className="hidden md:block h-4 w-96 rounded-lg bg-[#F5EFE8]" />
          </div>
          <div className="hidden md:block h-11 w-56 rounded-2xl bg-[#EFE8DF]" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-7 bg-white/80 border border-[#F2ECE4] rounded-[2rem] p-6 md:p-8 space-y-5">
            <div className="flex justify-between">
              <div className="h-4 w-20 rounded-md bg-[#EFE8DF]" />
              <div className="h-4 w-36 rounded-md bg-[#F5EFE8]" />
            </div>
            <div className="h-9 w-3/4 rounded-xl bg-[#EFE8DF]" />
            <div className="space-y-2.5 pt-2">
              <div className="h-3.5 w-full rounded-md bg-[#F5EFE8]" />
              <div className="h-3.5 w-5/6 rounded-md bg-[#F5EFE8]" />
            </div>
            <div className="h-12 w-full md:w-64 rounded-2xl bg-[#EFE8DF] mt-6" />
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="h-7 w-44 rounded-lg bg-[#EFE8DF]" />
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-28 rounded-[1.5rem] bg-white/80 border border-[#F2ECE4] p-4 flex items-center gap-4"
              >
                <div className="w-12 h-14 rounded-xl bg-[#EFE8DF] shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 rounded-md bg-[#EFE8DF]" />
                  <div className="h-3 w-1/2 rounded-md bg-[#F5EFE8]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}