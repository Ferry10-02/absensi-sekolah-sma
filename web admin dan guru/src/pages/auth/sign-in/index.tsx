import { useAuth } from "@/contexts";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/utils";
import { Navigate } from "react-router";
import SignInFormFields from "./form";
import SignInHeader from "./header";

export default function SignIn() {
  const { status, user } = useAuth();
  const reducedMotion = useReducedMotion();

  if (status === "authenticated" && user) {
    return (
      <Navigate
        to={user.role === "guru" ? "/dashboard-guru" : "/dashboard-admin"}
        replace
      />
    );
  }

  return (
    <div
      className={cn(
        "surface-glass w-full max-w-md rounded-2xl border border-white/80 p-6 shadow-glass sm:p-8 dark:border-gray-800/90",
        !reducedMotion && "motion-scale-in",
      )}
      style={reducedMotion ? undefined : { animationDelay: "70ms" }}
    >
      <SignInHeader />
      <SignInFormFields />
    </div>
  );
}
