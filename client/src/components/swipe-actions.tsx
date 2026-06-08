import { useState, useRef, ReactNode } from "react";
import { motion, useMotionValue, useTransform, PanInfo } from "framer-motion";

interface SwipeAction {
  icon: ReactNode;
  label: string;
  color: string;
  onAction: () => void;
}

interface SwipeActionsProps {
  children: ReactNode;
  leftAction?: SwipeAction;
  rightAction?: SwipeAction;
  className?: string;
}

export function SwipeActions({ 
  children, 
  leftAction, 
  rightAction,
  className = ""
}: SwipeActionsProps) {
  const [isDragging, setIsDragging] = useState(false);
  const constraintsRef = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  
  const leftOpacity = useTransform(x, [0, 80], [0, 1]);
  const rightOpacity = useTransform(x, [-80, 0], [1, 0]);
  const leftScale = useTransform(x, [0, 80], [0.8, 1]);
  const rightScale = useTransform(x, [-80, 0], [1, 0.8]);

  const handleDragEnd = (_: any, info: PanInfo) => {
    setIsDragging(false);
    
    if (info.offset.x > 80 && leftAction) {
      leftAction.onAction();
    } else if (info.offset.x < -80 && rightAction) {
      rightAction.onAction();
    }
  };

  const swipeThreshold = 80;

  return (
    <div 
      ref={constraintsRef}
      className={`relative overflow-hidden touch-pan-y ${className}`}
      data-testid="swipe-container"
    >
      {leftAction && (
        <motion.div
          className="absolute inset-y-0 left-0 flex items-center justify-start pl-4 pointer-events-none"
          style={{ 
            opacity: leftOpacity,
            scale: leftScale,
            backgroundColor: leftAction.color,
          }}
        >
          <div className="flex items-center gap-2 text-white">
            {leftAction.icon}
            <span className="text-sm font-medium">{leftAction.label}</span>
          </div>
        </motion.div>
      )}
      
      {rightAction && (
        <motion.div
          className="absolute inset-y-0 right-0 flex items-center justify-end pr-4 pointer-events-none"
          style={{ 
            opacity: rightOpacity,
            scale: rightScale,
            backgroundColor: rightAction.color,
          }}
        >
          <div className="flex items-center gap-2 text-white">
            <span className="text-sm font-medium">{rightAction.label}</span>
            {rightAction.icon}
          </div>
        </motion.div>
      )}
      
      <motion.div
        drag="x"
        dragConstraints={{ left: rightAction ? -120 : 0, right: leftAction ? 120 : 0 }}
        dragElastic={0.1}
        onDragStart={() => setIsDragging(true)}
        onDragEnd={handleDragEnd}
        style={{ x }}
        className="relative bg-background"
        whileTap={{ cursor: "grabbing" }}
      >
        {children}
      </motion.div>
    </div>
  );
}

interface SwipeableListItemProps {
  children: ReactNode;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  leftLabel?: string;
  rightLabel?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  leftColor?: string;
  rightColor?: string;
  className?: string;
}

export function SwipeableListItem({
  children,
  onSwipeLeft,
  onSwipeRight,
  leftLabel = "Action",
  rightLabel = "Delete",
  leftIcon,
  rightIcon,
  leftColor = "hsl(var(--primary))",
  rightColor = "hsl(var(--destructive))",
  className = ""
}: SwipeableListItemProps) {
  return (
    <SwipeActions
      leftAction={onSwipeRight ? {
        icon: leftIcon,
        label: leftLabel,
        color: leftColor,
        onAction: onSwipeRight
      } : undefined}
      rightAction={onSwipeLeft ? {
        icon: rightIcon,
        label: rightLabel,
        color: rightColor,
        onAction: onSwipeLeft
      } : undefined}
      className={className}
    >
      {children}
    </SwipeActions>
  );
}
