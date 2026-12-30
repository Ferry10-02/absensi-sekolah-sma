import { Sidebar, SidebarContent, useSidebar } from "@/components/ui/sidebar";
import { useAuth, type UserRole } from "@/contexts";
import { useMemo, useState } from "react";
import { useLocation } from "react-router";
import { academicItems, navItems, othersItems } from "./data";
import AppSidebarHeader from "./sidebar-header";
import SidebarNavGroup from "./sidebar-nav-group";
import SidebarWidget from "./sidebar-widget";
import type { MenuType, NavItem } from "./types";

const baseMenuSections: {
  type: MenuType;
  labelKey: string;
  items: NavItem[];
}[] = [
  { type: "main", labelKey: "groups.menu", items: navItems },
  { type: "academic", labelKey: "groups.academic", items: academicItems },
  { type: "others", labelKey: "groups.others", items: othersItems },
];

function filterByRole(items: NavItem[], role: UserRole | undefined): NavItem[] {
  if (!role) return items;
  return items
    .filter((item) => !item.roles || item.roles.includes(role))
    .map((item) =>
      item.subItems
        ? {
            ...item,
            subItems: item.subItems.filter(
              (sub) => !sub.roles || sub.roles.includes(role),
            ),
          }
        : item,
    );
}

function findMatchingSubmenu(
  sections: { type: MenuType; items: NavItem[] }[],
  path: string,
) {
  for (const section of sections) {
    for (let index = 0; index < section.items.length; index++) {
      const nav = section.items[index];
      if (nav.subItems?.some((subItem) => subItem.path === path)) {
        return { type: section.type, index };
      }
    }
  }
  return null;
}

export default function AppSidebar() {
  const { open, isMobile, isHovered } = useSidebar();
  const { pathname } = useLocation();
  const { user } = useAuth();

  const showContent = open || isHovered || isMobile;

  const activeSections = useMemo(
    () =>
      baseMenuSections
        .map((section) => ({
          ...section,
          items: filterByRole(section.items, user?.role),
        }))
        .filter((section) => section.items.length > 0),
    [user?.role],
  );

  const [openSubmenu, setOpenSubmenu] = useState<{
    type: MenuType;
    index: number;
  } | null>(() => findMatchingSubmenu(activeSections, pathname));

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpenSubmenu(findMatchingSubmenu(activeSections, pathname));
  }

  const handleSubmenuToggle = (index: number, menuType: MenuType) => {
    setOpenSubmenu((prevOpenSubmenu) => {
      if (
        prevOpenSubmenu &&
        prevOpenSubmenu.type === menuType &&
        prevOpenSubmenu.index === index
      ) {
        return null;
      }
      return { type: menuType, index };
    });
  };

  return (
    <Sidebar side="left" collapsible="icon">
      <AppSidebarHeader showContent={showContent} />

      <SidebarContent className="custom-scrollbar overflow-y-auto px-4 pb-5">
        <nav className="mb-6" aria-label="Navigasi utama SIPSI">
          <div className="flex flex-col gap-5">
            {activeSections.map((section) => (
              <SidebarNavGroup
                key={section.type}
                labelKey={section.labelKey}
                menuType={section.type}
                items={section.items}
                openSubmenu={openSubmenu}
                showContent={showContent}
                pathname={pathname}
                onToggleSubmenu={handleSubmenuToggle}
              />
            ))}
          </div>
        </nav>

        <SidebarWidget showContent={showContent} />
      </SidebarContent>
    </Sidebar>
  );
}
