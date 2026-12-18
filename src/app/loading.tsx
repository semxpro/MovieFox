export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl animate-pulse px-4 pb-36 pt-5 sm:px-6">
      <div className="skeleton h-8 w-40 rounded-xl" />
      <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="skeleton aspect-[2/3] rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
