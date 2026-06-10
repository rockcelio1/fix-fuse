import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

export type MessageAnimationType = "fade" | "slide" | "curtain" | "cascade" | "zoom";

interface SystemMessageOptions {
  title?: string;
  description: string;
  type?: "info" | "success" | "warning" | "error";
  animation?: MessageAnimationType;
}

export const showSystemMessage = ({
  title,
  description,
  type = "info",
  animation = "curtain",
}: SystemMessageOptions) => {
  const colors = {
    info: "bg-blue-600",
    success: "bg-green-600",
    warning: "bg-amber-500",
    error: "bg-red-600",
  };

  const animationVariants = {
    fade: {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
    },
    slide: {
      initial: { x: "100%" },
      animate: { x: 0 },
      exit: { x: "100%" },
    },
    curtain: {
      initial: { scaleY: 0, transformOrigin: "top" },
      animate: { scaleY: 1 },
      exit: { scaleY: 0 },
    },
    cascade: {
      initial: { y: -50, opacity: 0 },
      animate: { y: 0, opacity: 1 },
      exit: { y: 50, opacity: 0 },
    },
    zoom: {
      initial: { scale: 0.5, opacity: 0 },
      animate: { scale: 1, opacity: 1 },
      exit: { scale: 0.5, opacity: 0 },
    },
  };

  const selectedAnim = animationVariants[animation] || animationVariants.curtain;

  toast.custom((t) => (
    <AnimatePresence mode="wait">
      <motion.div
        key={t}
        initial={selectedAnim.initial}
        animate={selectedAnim.animate}
        exit={selectedAnim.exit}
        transition={{ duration: 0.5, ease: "easeInOut" }}
        className={`w-full max-w-md ${colors[type]} p-6 rounded-lg shadow-2xl border-2 border-white/20 flex flex-col gap-2 pointer-events-auto`}
      >
        {title && <h3 className="text-white font-bold text-xl">{title}</h3>}
        <p className="text-white text-lg">{description}</p>
        <button
          onClick={() => toast.dismiss(t)}
          className="absolute top-2 right-2 text-white/70 hover:text-white"
        >
          ✕
        </button>
      </motion.div>
    </AnimatePresence>
  ), {
    duration: 4000,
    position: "top-center",
  });
};
