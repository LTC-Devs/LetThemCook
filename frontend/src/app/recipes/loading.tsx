import AppLayout from "@/components/layout/AppLayout";

export default function RecipesLoading() {
  return (
    <AppLayout>
      <div className="space-y-5 animate-pulse">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="h-10 w-60 rounded-xl bg-[#F2ECE4]" />
          <div className="h-12 w-full lg:max-w-md rounded-2xl bg-[#F2ECE4]" />
        </div>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-8 w-20 rounded-full bg-[#F2ECE4]" />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-24 w-full rounded-[1.25rem] bg-white border border-[#F2ECE4]" />
          ))}
        </div>
      </div>
    </AppLayout>
  );
}