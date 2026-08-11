import {
  LayoutDashboard,
  FileText,
  ShieldCheck,
  ClipboardList,
  Truck,
  FileStack,
  Link2,
  BarChart3,
  Copy,
  ClipboardCheck,
  FileBarChart2,
} from "lucide-react";

export const menuItems = [
  { label: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
  { label: "Capture Title", icon: FileText, path: "/capture-title" },
  { label: "Standard Authorization", icon: ShieldCheck, path: "/standard-authorisation" },
  { label: "Inc/Dec General Notes", icon: ClipboardList, path: "/inc-dec-general-notes" },
  { label: "Authorization of Transport Under Modification", icon: Truck, path: "/transport-modification" },
  { label: "In Lieu General Notes for Transport", icon: FileStack, path: "/in-lieu-notes" },
  { label: "Link/De-Link SUS No", icon: Link2, path: "/link-delink" },
  { label: "View Unit Entitlement", icon: BarChart3, path: "/unit-entitlement" },
  { label: "Copy WE/PE", icon: Copy, path: "/copy-wepe" },
  { label: "Transport UE Vetting", icon: ClipboardCheck, path: "/ue-vetting" },
  { label: "Reports Central", icon: FileBarChart2, path: "/reports" },
];