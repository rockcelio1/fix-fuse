import { useState } from "react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { MessageSquareWarning } from "lucide-react";
import { IssueReportModal } from "./IssueReportModal";

/**
 * Botão global flutuante para abrir o modal de relato de problema/sugestão.
 * Aparece em todas as telas autenticadas, no canto inferior direito.
 */
export function IssueReportButton() {
  const { user } = useCurrentUser();
  const [open, setOpen] = useState(false);

  if (!user?.id) return null;

  return (
    <>
      <div className="fixed bottom-6 right-6 z-40 print:hidden">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                onClick={() => setOpen(true)}
                size="lg"
                className="h-12 rounded-full shadow-lg bg-amber-500 hover:bg-amber-600 text-white gap-2 px-4"
                aria-label="Relatar problema ou melhoria"
              >
                <MessageSquareWarning className="h-5 w-5" />
                <span className="hidden md:inline font-bold text-sm">Relatar problema</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="left">
              Use este botão para informar um erro ou sugerir uma melhoria no sistema.
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
      <IssueReportModal open={open} onOpenChange={setOpen} />
    </>
  );
}

export default IssueReportButton;
