import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { SidebarMenuItem as UiSidebarMenuItem } from "@/components/ui/sidebar";
import { useTranslations } from "@/i18n";
import { ChevronDownIcon } from "@/icons";
import { cn } from "@/utils";
import { Link } from "react-router";
import SidebarSubmenuItem from "./sidebar-submenu-item";
import type { NavItem } from "./types";

interface SidebarMenuItemProps {
  nav: NavItem;
  isOpen: boolean;
  showContent: boolean;
  pathname: string;
  onToggle: () => void;
}

export default function SidebarMenuItem({
  nav,
  isOpen,
  showContent,
  pathname,
  onToggle,
}: SidebarMenuItemProps) {
  const t = useTranslations("sidebar");

  const hasSubItems = Boolean(nav.subItems?.length);
  const hasActiveChild = Boolean(
    nav.subItems?.some((subItem) => subItem.path === pathname),
  );
  const isDirectActive = Boolean(nav.path && nav.path === pathname);
  const isItemActive = hasSubItems ? isOpen || hasActiveChild : isDirectActive;
  const isPanelOpen = showContent && isOpen;

  const activeIndicatorClass =
    "before:pointer-events-none before:absolute before:inset-s-0 before:top-1/2 before:h-5 before:w-1 before:-translate-y-1/2 before:rounded-e-full before:bg-royal-600 before:transition-opacity before:duration-200 dark:before:bg-brand-400";

  return (
    <UiSidebarMenuItem>
      {hasSubItems ? (
        <Collapsible open={isPanelOpen} onOpenChange={onToggle}>
          <CollapsibleTrigger
            className={cn(
              "group menu-item cursor-pointer transition-[background-color,color] duration-150 ease-out motion-reduce:transition-none",
              activeIndicatorClass,
              isItemActive
                ? "menu-item-active before:opacity-100"
                : "menu-item-inactive before:opacity-0",
              !showContent ? "xl:justify-center" : "xl:justify-start",
            )}
          >
            <span
              className={cn(
                "transition-transform duration-180 ease-out group-hover:scale-105 motion-reduce:transform-none",
                isItemActive
                  ? "menu-item-icon-active"
                  : "menu-item-icon-inactive",
              )}
            >
              {nav.icon}
            </span>
            {showContent && (
              <span className="menu-item-text truncate">
                {t(`items.${nav.key}`)}
              </span>
            )}
            {nav.new && showContent && (
              <span
                className={cn(
                  "absolute inset-e-10 ms-auto menu-dropdown-badge",
                  isItemActive
                    ? "menu-dropdown-badge-active"
                    : "menu-dropdown-badge-inactive",
                )}
              >
                {t("badges.new")}
              </span>
            )}
            {showContent && (
              <ChevronDownIcon
                className={cn(
                  "ms-auto h-4.5 w-4.5 transition-transform duration-200 ease-out motion-reduce:transition-none",
                  isOpen ? "rotate-180 text-royal-600 dark:text-brand-400" : "",
                )}
              />
            )}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="ms-8 mt-1.5 space-y-1 border-s border-gray-200/80 ps-2.5 dark:border-gray-800">
              {nav.subItems?.map((subItem) => (
                <SidebarSubmenuItem
                  key={subItem.key}
                  subItem={subItem}
                  isActive={subItem.path === pathname}
                />
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      ) : (
        nav.path && (
          <Link
            to={nav.path}
            target={nav.target}
            aria-current={isDirectActive ? "page" : undefined}
            className={cn(
              "group menu-item transition-[background-color,color] duration-150 ease-out motion-reduce:transition-none",
              activeIndicatorClass,
              isItemActive
                ? "menu-item-active before:opacity-100"
                : "menu-item-inactive before:opacity-0",
              !showContent ? "xl:justify-center" : "xl:justify-start",
            )}
          >
            <span
              className={cn(
                "transition-transform duration-180 ease-out group-hover:scale-105 motion-reduce:transform-none",
                isItemActive
                  ? "menu-item-icon-active"
                  : "menu-item-icon-inactive",
              )}
            >
              {nav.icon}
            </span>
            {showContent && (
              <span className="menu-item-text truncate">
                {t(`items.${nav.key}`)}
              </span>
            )}
          </Link>
        )
      )}
    </UiSidebarMenuItem>
  );
}
