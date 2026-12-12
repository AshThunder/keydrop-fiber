"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

const SPRING_TRANSITION = {
  type: "spring" as const,
  stiffness: 180,
  damping: 24,
  mass: 0.9,
};

export function FadeIn({
  children,
  delay = 0,
  y = 14,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();

  if (reduce) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...SPRING_TRANSITION, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function RevealInView({
  children,
  delay = 0,
  y = 16,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();

  if (reduce) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ ...SPRING_TRANSITION, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
