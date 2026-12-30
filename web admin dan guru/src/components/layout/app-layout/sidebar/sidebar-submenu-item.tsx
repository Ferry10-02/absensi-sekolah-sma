import { useTranslations } from "@/i18n";
import { cn } from "@/utils";
import { Link } from "react-router";
import type { SubItem } from "./types";

interface SidebarSubmenuItemProps {
  subItem: SubItem;
  isActive: boolean;
}

export default function SidebarSubmenuItem({
  subItem,
  isActive,
}: SidebarSubmenuItemProps) {
  const t = useTranslations("sidebar");

  return (
    <li>
      <Link
        to={subItem.path}
        target={subItem.target}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "group menu-dropdown-item py-2 transition-[background-color,color,transform] duration-150 ease-out motion-reduce:transition-none",
          isActive
            ? "menu-dropdown-item-active"
            : "menu-dropdown-item-inactive hover:translate-x-0.5 rtl:hover:-translate-x-0.5 motion-reduce:hover:translate-x-0",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 shrink-0 rounded-full transition-colors duration-150",
            isActive
              ? "bg-royal-600 dark:bg-brand-400"
              : "bg-gray-300 group-hover:bg-gray-500 dark:bg-gray-600 dark:group-hover:bg-gray-400",
          )}
        />
        <span className="truncate">{t(`items.${subItem.key}`)}</span>
        <span className="ms-auto flex items-center gap-1">
          {subItem.new && (
            <span
              className={cn(
                "ms-auto menu-dropdown-badge",
                isActive
                  ? "menu-dropdown-badge-active"
                  : "menu-dropdown-badge-inactive",
              )}
            >
              {t("badges.new")}
            </span>
          )}
          {subItem.pro && (
            <span
              className={cn(
                "ms-auto menu-dropdown-badge-pro",
                isActive
                  ? "menu-dropdown-badge-pro-active"
                  : "menu-dropdown-badge-pro-inactive",
              )}
            >
              {t("badges.pro")}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
