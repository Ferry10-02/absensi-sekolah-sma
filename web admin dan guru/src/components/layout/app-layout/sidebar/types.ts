import type { UserRole } from "@/contexts";
import React from "react";

export type MenuType = "main" | "academic" | "others";

export interface SubItem {
  key: string;
  path: string;
  pro?: boolean;
  new?: boolean;
  target?: string;
  roles?: UserRole[];
}

export interface NavItem {
  key: string;
  icon: React.ReactNode;
  path?: string;
  new?: boolean;
  target?: string;
  roles?: UserRole[];
  subItems?: SubItem[];
}
