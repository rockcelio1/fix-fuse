import { useState } from "react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { SidebarMenuItem, SidebarMenuButton } from "@/components/ui/sidebar";
import { MessageSquareWarning } from "lucide-react";
import { IssueReportModal } from "./IssueReportModal";
import { HelpTooltip } from "@/components/HelpTooltip";

interface IssueReportButtonProps {
  variant?: "floating" | "sidebar";
}

/**
 * Botão para abrir o modal de relato de problema/sugestão.
 * - variant="floating": botão flutuante no canto inferior direito (legado).
 * - variant="sidebar": item de menu lateral, exibido logo acima de "Configurações".
 *   Renderizado de forma esmaecida e com animação de piscar para chamar atenção
 *   sem competir visualmente com os itens primários do menu.
 */
export function IssueReportButton({ variant = "floating" }: IssueReportButtonProps) {
  const { user } = useCurrentUser();
  const [open, setOpen] = useState(false);

  if (!user?.id) return null;

  if (variant === "sidebar") {
    return (
      <>
        <SidebarMenuItem>
          <HelpTooltip
            elementKey="menu-relatar-problema"
            overrideData={{
              title: "Relatar problema",
              description: "Envie relatos sobre erros técnicos, bugs no sistema ou sugestões de melhorias para a equipe administrativa.",
              how_to_use: "Descreva o problema com detalhes para facilitar a resolução."
            }}
          >
            <SidebarMenuButton
              tooltip="Relatar problema ou sugestão"
              onClick={() => setOpen(true)}
              className="h-11 rounded-xl transition-all duration-300 opacity-60 hover:opacity-100 animate-pulse hover:bg-amber-500/15 text-amber-600 dark:text-amber-400"
              aria-label="Relatar problema"
            >
              <MessageSquareWarning />
              <span className="font-bold flex-1">Relatar problema</span>
            </SidebarMenuButton>
          </HelpTooltip>
        </SidebarMenuItem>
        <IssueReportModal open={open} onOpenChange={setOpen} />
      </>
    );
  }

  return (
    <>
      <div className="fixed bottom-6 right-6 z-40 print:hidden">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <HelpTooltip
                elementKey="floating-relatar-problema"
                overrideData={{
                  title: "Relatar problema",
                  description: "Envie relatos sobre erros técnicos, bugs no sistema ou sugestões de melhorias para a equipe administrativa.",
                  how_to_use: "Clique aqui para abrir o formulário de relato."
                }}
              >
                <Button
                  onClick={() => setOpen(true)}
                  size="lg"
                  className="h-12 rounded-full shadow-lg bg-amber-500 hover:bg-amber-600 text-white gap-2 px-4 opacity-70 hover:opacity-100 animate-pulse"
                  aria-label="Relatar problema ou melhoria"
                >
                  <MessageSquareWarning className="h-5 w-5" />
                  <span className="hidden md:inline font-bold text-sm">Relatar problema</span>
                </Button>
              </HelpTooltip>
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
