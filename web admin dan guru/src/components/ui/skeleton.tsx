import { cn } from "@/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "animate-pulse rounded-md bg-gray-200/80 motion-reduce:animate-none dark:bg-gray-800/90",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
