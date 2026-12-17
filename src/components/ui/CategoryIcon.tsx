import {
  Briefcase,
  Car,
  Ellipsis,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Landmark,
  Laptop,
  Plane,
  PlusCircle,
  Receipt,
  ShoppingBag,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
} from "lucide-react";

const ICON_MAP = {
  utensils: Utensils,
  car: Car,
  "shopping-bag": ShoppingBag,
  receipt: Receipt,
  film: Film,
  "heart-pulse": HeartPulse,
  "graduation-cap": GraduationCap,
  gift: Gift,
  plane: Plane,
  landmark: Landmark,
  ellipsis: Ellipsis,
  briefcase: Briefcase,
  laptop: Laptop,
  sparkles: Sparkles,
  "trending-up": TrendingUp,
  "plus-circle": PlusCircle,
  tag: Tag,
} as const;

export function CategoryIcon({
  name,
  className = "h-4 w-4",
}: {
  name?: string | null;
  className?: string;
}) {
  const Icon = ICON_MAP[(name as keyof typeof ICON_MAP) ?? "tag"] ?? Tag;
  return <Icon className={className} aria-hidden="true" />;
}
