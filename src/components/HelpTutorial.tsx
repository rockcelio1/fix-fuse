import React, { useState, useEffect, useRef } from "react";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription, 
  DialogFooter 
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ChevronLeft, ChevronRight, X, PlayCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";

interface Step {
  id: string;
  tutorial_key: string;
  step_order: number;
  target_element: string;
  title: string;
  description: string;
  animation_type: string;
}

export function HelpTutorial({ open, onOpenChange }: { open?: boolean; onOpenChange?: (open: boolean) => void }) {
  const { user } = useCurrentUser();
  const [isOpen, setIsOpen] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (open !== undefined) {
      setIsOpen(open);
      if (open) setShowPrompt(false);
    }
  }, [open]);

  const handleInternalOpenChange = (val: boolean) => {
    setIsOpen(val);
    onOpenChange?.(val);
  };

  useEffect(() => {
    if (!user) return;

    const checkProgress = async () => {
      const { data: progress } = await supabase
        .from("user_tutorial_progress")
        .select("*")
        .eq("user_id", user.id)
        .eq("tutorial_key", "onboarding")
        .maybeSingle();

      if (!progress) {
        setShowPrompt(true);
      } else if (!progress.completed && !progress.skipped) {
        setCurrentStepIndex(progress.current_step || 0);
        // Maybe don't auto-open, but show a small badge or let them continue via help menu
      }
    };

    const fetchSteps = async () => {
      const { data } = await supabase
        .from("help_tutorial_steps")
        .select("*")
        .eq("tutorial_key", "onboarding")
        .order("step_order", { ascending: true });
      
      if (data) setSteps(data as Step[]);
    };

    checkProgress();
    fetchSteps();
  }, [user]);

  useEffect(() => {
    if (isOpen && steps[currentStepIndex]) {
      const element = document.querySelector(steps[currentStepIndex].target_element);
      if (element) {
        setHighlightRect(element.getBoundingClientRect());
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        setHighlightRect(null);
      }
    }
  }, [isOpen, currentStepIndex, steps]);

  const handleStart = async () => {
    setShowPrompt(false);
    handleInternalOpenChange(true);
    if (user) {
      await supabase.from("user_tutorial_progress").upsert({
        user_id: user.id,
        tutorial_key: "onboarding",
        current_step: 0,
        completed: false
      });
    }
  };

  const handleNext = async () => {
    if (currentStepIndex < steps.length - 1) {
      const nextIndex = currentStepIndex + 1;
      setCurrentStepIndex(nextIndex);
      if (user) {
        await supabase.from("user_tutorial_progress").update({
          current_step: nextIndex
        }).eq("user_id", user.id).eq("tutorial_key", "onboarding");
      }
    } else {
      handleComplete();
    }
  };

  const handleBack = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(currentStepIndex - 1);
    }
  };

  const handleSkip = async () => {
    handleInternalOpenChange(false);
    setShowPrompt(false);
    if (user) {
      await supabase.from("user_tutorial_progress").upsert({
        user_id: user.id,
        tutorial_key: "onboarding",
        skipped: true
      });
    }
  };

  const handleComplete = async () => {
    handleInternalOpenChange(false);
    if (user) {
      await supabase.from("user_tutorial_progress").update({
        completed: true,
        completed_at: new Date().toISOString()
      }).eq("user_id", user.id).eq("tutorial_key", "onboarding");
    }
  };

  return (
    <>
      {/* Initial Prompt */}
      <Dialog open={showPrompt} onOpenChange={setShowPrompt}>
        <DialogContent className="max-w-md border-none glass-card shadow-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <PlayCircle className="h-6 w-6 text-primary" />
              Bem-vindo ao Sistema de chamados FACOM!
            </DialogTitle>
            <DialogDescription className="text-base">
              Deseja fazer um tour rápido pelo sistema para aprender como usá-lo? É rapidinho!
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:justify-center pt-4">
            <Button variant="outline" onClick={handleSkip}>Agora não</Button>
            <Button onClick={handleStart} className="btn-3d px-8">Iniciar Tutorial</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tutorial Overlay */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[9999] pointer-events-none">
            {/* Dark Mask with hole */}
            <svg className="absolute inset-0 w-full h-full">
              <defs>
                <mask id="tutorial-mask">
                  <rect width="100%" height="100%" fill="white" />
                  {highlightRect && (
                    <rect 
                      x={highlightRect.x - 8} 
                      y={highlightRect.y - 8} 
                      width={highlightRect.width + 16} 
                      height={highlightRect.height + 16} 
                      rx="8" 
                      fill="black" 
                    />
                  )}
                </mask>
              </defs>
              <rect width="100%" height="100%" fill="rgba(0,0,0,0.7)" mask="url(#tutorial-mask)" className="pointer-events-auto" />
            </svg>

            {/* Explanation Card */}
            {steps[currentStepIndex] && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className="absolute pointer-events-auto bg-background p-6 rounded-2xl shadow-2xl border-4 border-primary max-w-sm w-full"
                style={{
                  top: highlightRect ? Math.min(window.innerHeight - 300, highlightRect.bottom + 20) : '50%',
                  left: highlightRect ? Math.max(20, Math.min(window.innerWidth - 380, highlightRect.left)) : '50%',
                  transform: highlightRect ? 'none' : 'translate(-50%, -50%)'
                }}
              >
                <div className="flex justify-between items-start mb-4">
                  <span className="text-[10px] font-black uppercase tracking-widest text-primary bg-primary/10 px-2 py-1 rounded">
                    Passo {currentStepIndex + 1} de {steps.length}
                  </span>
                  <Button variant="ghost" size="icon" className="h-6 w-6 -mr-2 -mt-2" onClick={handleSkip}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                <h3 className="text-lg font-bold mb-2">{steps[currentStepIndex].title}</h3>
                <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
                  {steps[currentStepIndex].description}
                </p>

                <Progress value={((currentStepIndex + 1) / steps.length) * 100} className="h-1 mb-6" />

                <div className="flex justify-between items-center">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={handleBack} 
                    disabled={currentStepIndex === 0}
                    className="font-bold uppercase tracking-widest text-[10px]"
                  >
                    <ChevronLeft className="mr-1 h-3 w-3" /> Voltar
                  </Button>
                  <div className="flex gap-2">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={handleSkip}
                      className="font-bold uppercase tracking-widest text-[10px]"
                    >
                      Pular
                    </Button>
                    <Button 
                      size="sm" 
                      onClick={handleNext}
                      className="btn-3d font-bold uppercase tracking-widest text-[10px]"
                    >
                      {currentStepIndex === steps.length - 1 ? "Finalizar" : "Próximo"} <ChevronRight className="ml-1 h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
