import { Button } from "@/components/ui/button";
import { useTheme } from "@/contexts/theme-context";
import { MoonIcon, SunIcon } from "@/icons";

export default function ThemeToggleButton() {
  const { toggleTheme, theme } = useTheme();
  const isDark = theme === "dark";

  return (
    <Button
      variant="outline"
      size="icon-lg"
      className="relative hover:border-brand-200 hover:text-royal-600 dark:hover:border-brand-500/30 dark:hover:text-brand-400"
      aria-label={isDark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
      onClick={toggleTheme}
    >
      {isDark ? (
        <SunIcon className="transition-transform duration-200 group-hover/button:rotate-12 motion-reduce:transform-none" />
      ) : (
        <MoonIcon className="transition-transform duration-200 group-hover/button:-rotate-12 motion-reduce:transform-none" />
      )}
    </Button>
  );
}
