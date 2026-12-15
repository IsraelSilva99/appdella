import React, { useState } from 'react';
import { motion, Variants } from 'framer-motion';
import {
  Home,
  Calendar,
  ShoppingBag,
  ChefHat,
  Layers,
  ShoppingCart,
  Package,
  Boxes,
  Scale,
  BookOpen,
  Wheat,
  BadgeDollarSign,
  Calculator,
  Sparkles,
  Store,
  UtensilsCrossed,
  TicketPercent,
  Users,
  Wallet,
  CircleDollarSign,
  TrendingUp,
  Link2,
  FileText,
  Settings,
  Tag,
  GraduationCap,
  HeartHandshake,
  User,
  LogOut,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeft,
  Search,
  Plus,
  Trash2,
  Pencil,
  AlertCircle,
  X,
  TrendingDown,
  PieChart,
  Eye,
  EyeOff,
  Bike,
  Phone,
  MapPin,
  CreditCard,
  Mail,
  MessageCircle,
  CheckCircle2,
  XCircle,
  Star,
  Clock,
  Coins,
  CookingPot,
  Info,
  LucideIcon,
  LucideProps
} from 'lucide-react';

export type AnimationType =
  | 'bounce'
  | 'wiggle'
  | 'spin'
  | 'pulse'
  | 'tilt'
  | 'float'
  | 'scale'
  | 'swing';

export const ICON_MAP: Record<string, LucideIcon> = {
  home: Home,
  calendar: Calendar,
  shoppingBag: ShoppingBag,
  chefHat: ChefHat,
  layers: Layers,
  shoppingCart: ShoppingCart,
  package: Package,
  boxes: Boxes,
  scale: Scale,
  bookOpen: BookOpen,
  wheat: Wheat,
  badgeDollarSign: BadgeDollarSign,
  calculator: Calculator,
  sparkles: Sparkles,
  store: Store,
  utensilsCrossed: UtensilsCrossed,
  ticketPercent: TicketPercent,
  users: Users,
  wallet: Wallet,
  circleDollarSign: CircleDollarSign,
  trendingUp: TrendingUp,
  trendingDown: TrendingDown,
  link2: Link2,
  fileText: FileText,
  settings: Settings,
  tag: Tag,
  graduationCap: GraduationCap,
  heartHandshake: HeartHandshake,
  user: User,
  logOut: LogOut,
  bell: Bell,
  check: Check,
  chevronDown: ChevronDown,
  chevronRight: ChevronRight,
  panelLeftClose: PanelLeftClose,
  panelLeft: PanelLeft,
  search: Search,
  plus: Plus,
  trash2: Trash2,
  pencil: Pencil,
  alertCircle: AlertCircle,
  x: X,
  pieChart: PieChart,
  eye: Eye,
  eyeOff: EyeOff,
  bike: Bike,
  phone: Phone,
  mapPin: MapPin,
  creditCard: CreditCard,
  mail: Mail,
  messageCircle: MessageCircle,
  checkCircle2: CheckCircle2,
  xCircle: XCircle,
  star: Star,
  clock: Clock,
  coins: Coins,
  cookingPot: CookingPot,
  info: Info
};

// Configurações de animações com sensação orgânica/aconchegante (sem parecer robótico)
const ANIMATION_VARIANTS: Record<AnimationType, Variants> = {
  bounce: {
    initial: { y: 0 },
    hover: {
      y: [-2, 1, -1, 0],
      transition: { duration: 0.45, ease: 'easeOut' as const }
    }
  },
  wiggle: {
    initial: { rotate: 0 },
    hover: {
      rotate: [0, -8, 8, -4, 2, 0],
      transition: { duration: 0.5, ease: 'easeInOut' as const }
    }
  },
  spin: {
    initial: { rotate: 0 },
    hover: {
      rotate: 90,
      transition: { type: 'spring', stiffness: 260, damping: 20 }
    }
  },
  pulse: {
    initial: { scale: 1 },
    hover: {
      scale: [1, 1.18, 1],
      transition: { duration: 0.35, ease: 'easeInOut' as const }
    }
  },
  tilt: {
    initial: { rotate: 0, scale: 1 },
    hover: {
      rotate: -12,
      scale: 1.08,
      transition: { type: 'spring', stiffness: 300, damping: 15 }
    }
  },
  float: {
    initial: { y: 0 },
    hover: {
      y: -3,
      transition: { type: 'spring', stiffness: 350, damping: 15 }
    }
  },
  scale: {
    initial: { scale: 1 },
    hover: {
      scale: 1.15,
      transition: { type: 'spring', stiffness: 400, damping: 17 }
    }
  },
  swing: {
    initial: { rotate: 0, originX: 0.5, originY: 0 },
    hover: {
      rotate: [0, 14, -14, 8, -4, 0],
      transition: { duration: 0.6, ease: 'easeOut' as const }
    }
  }
};

export interface AnimatedIconProps extends LucideProps {
  icon?: LucideIcon | string;
  animation?: AnimationType;
  animateOnHover?: boolean;
  isActive?: boolean;
  className?: string;
}

export function AnimatedLucideIcon({
  icon: IconInput = Home,
  animation = 'float',
  animateOnHover = true,
  isActive = false,
  className = '',
  size = 20,
  strokeWidth = 2,
  ...rest
}: AnimatedIconProps) {
  const [isHovered, setIsHovered] = useState(false);

  const IconComponent: LucideIcon =
    typeof IconInput === 'string'
      ? (ICON_MAP[IconInput] || Home)
      : IconInput;

  const currentVariant: Variants = ANIMATION_VARIANTS[animation] || ANIMATION_VARIANTS.float;

  return (
    <motion.span
      className="inline-flex items-center justify-center shrink-0 select-none"
      onMouseEnter={() => animateOnHover && setIsHovered(true)}
      onMouseLeave={() => animateOnHover && setIsHovered(false)}
      initial="initial"
      animate={isHovered ? 'hover' : isActive ? { scale: 1.08 } : 'initial'}
      variants={currentVariant}
    >
      <IconComponent
        size={size}
        strokeWidth={strokeWidth}
        className={className}
        {...rest}
      />
    </motion.span>
  );
}

export default AnimatedLucideIcon;
