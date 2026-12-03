import AppLayout from "@/components/layout/AppLayout";

export default function RecipeDetailLoading() {
  return (
    <AppLayout showBottomNav={false}>
      <div className="space-y-6 animate-pulse">
        <div className="h-6 w-24 rounded-lg bg-[#F2ECE4]" />
        <div className="h-11 w-2/3 max-w-md rounded-xl bg-[#F2ECE4]" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 h-72 rounded-[1.5rem] bg-white border border-[#F2ECE4]" />
          <div className="lg:col-span-7 h-80 rounded-[1.5rem] bg-white border border-[#F2ECE4]" />
        </div>
      </div>
    </AppLayout>
  );
}