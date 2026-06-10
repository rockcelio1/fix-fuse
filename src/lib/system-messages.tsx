import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";

export type MessageAnimationType = "fade" | "slide" | "curtain" | "cascade" | "zoom";

interface SystemMessageOptions {
  title?: string;
  description: string;
  type?: "info" | "success" | "warning" | "error" | "draft";
  animation?: MessageAnimationType;
}

export const showSystemMessage = async ({
  title,
  description,
  type = "info",
  animation,
}: SystemMessageOptions) => {
  // Fetch animation setting from DB if not explicitly provided
  let selectedAnimation = animation;
  if (!selectedAnimation) {
    try {
      const { data, error } = await supabase
        .from("system_message_settings" as any)
        .select("animation_type")
        .eq("message_type", type)
        .maybeSingle();
      
      if (error) {
        console.warn("Error fetching animation settings, using default", error);
      } else if (data) {
        selectedAnimation = (data as any).animation_type as MessageAnimationType;
      }
    } catch (e) {
      console.warn("Could not fetch animation settings due to network or other error", e);
    }
  }

  const colors = {
    info: "bg-blue-600",
    success: "bg-green-600",
    warning: "bg-amber-500",
    error: "bg-red-600",
    draft: "bg-blue-500",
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

  const finalAnim = animationVariants[selectedAnimation || "curtain"] || animationVariants.curtain;

  // Usando o componente global de notificações se estiver ativado
  const useNewUI = import.meta.env.VITE_USE_NEW_NOTIFICATION_UI === 'true';

  if (useNewUI) {
    try {
      const { notificationUIService } = await import("@/services/notificationUIService");
      notificationUIService.show({
        title,
        message: description,
        type: type === 'draft' ? 'info' : type,
        animationStyle: (animation === 'zoom' || animation === 'fade' || animation === 'slide') ? animation : 'smooth'
      });
      return;
    } catch (e) {
      console.warn("Could not use new notification UI, falling back to toast", e);
    }
  }

  toast.custom((t) => (
    <AnimatePresence mode="wait">
      <motion.div
        key={t}
        initial={finalAnim.initial}
        animate={finalAnim.animate}
        exit={finalAnim.exit}
        transition={{ duration: 0.5, ease: "easeInOut" }}
        className={`w-full max-w-md ${colors[type as keyof typeof colors] || colors.info} p-6 rounded-lg shadow-2xl border-2 border-white/20 flex flex-col gap-2 pointer-events-auto relative`}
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
    position: "bottom-center",
  });
};
