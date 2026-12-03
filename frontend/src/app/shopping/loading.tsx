import AppLayout from "@/components/layout/AppLayout";

export default function ShoppingLoading() {
  return (
    <AppLayout>
      <div className="space-y-6 animate-pulse">
        <div className="space-y-2">
          <div className="h-10 w-52 rounded-xl bg-[#EFE8DF]" />
          <div className="hidden md:block h-4 w-80 rounded-lg bg-[#F5EFE8]" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="order-1 lg:order-2 lg:col-span-4 lg:bg-white/80 lg:border lg:border-[#F2ECE4] lg:rounded-[1.5rem] lg:p-6 space-y-3">
            <div className="h-11 w-full rounded-xl bg-[#F5EFE8]" />
            <div className="h-12 w-full rounded-xl bg-[#EFE8DF]" />
          </div>

          <div className="order-2 lg:order-1 lg:col-span-8 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-20 rounded-[1.2rem] bg-white/80 border border-[#F2ECE4] p-4 flex items-center gap-4"
              >
                <div className="w-6 h-6 rounded-md bg-[#EFE8DF] shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-1/2 rounded-md bg-[#EFE8DF]" />
                  <div className="h-3 w-1/3 rounded-md bg-[#F5EFE8]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}