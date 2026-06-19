import { memo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, Search, Settings, User, Volume2 } from "lucide-react";
import { motion } from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NotificationBell } from "@/components/NotificationBell";
import { useCurrentUser } from "@/hooks/use-current-user";
import { supabase } from "@/integrations/supabase/client";

/**
 * Cabeçalho do app — memoizado e com hooks internos para que não re-renderize
 * ao trocar de menu. Só atualiza quando o usuário/sessão mudar.
 */
function AppHeaderComponent() {
  const { user } = useCurrentUser();
  const navigate = useNavigate();

  const handleLogout = useCallback(async () => {
    await supabase.auth.signOut();
    navigate("/login");
  }, [navigate]);

  return (
    <header className="h-24 border-b border-primary/5 flex flex-col md:flex-row items-center justify-between px-8 sticky top-0 bg-background/60 backdrop-blur-xl z-20 gap-4 py-4 md:py-0">
      <div className="flex items-center gap-6 flex-1 w-full">
        <div className="relative w-full max-w-xl group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
          <Input
            type="search"
            placeholder="Pesquisar em toda a rede FACOM..."
            className="h-12 pl-12 bg-primary/5 border-transparent focus:bg-background focus:ring-primary/20 rounded-2xl transition-all text-sm font-medium"
          />
        </div>
      </div>

      <div className="flex items-center gap-6 w-full md:w-auto justify-between md:justify-end">
        <div className="flex items-center gap-3">
          <NotificationBell />
          <div className="text-left md:text-right">
            <p className="text-base font-black tracking-tighter text-primary uppercase leading-none">
              {user?.full_name || user?.email}
            </p>
            <div className="flex items-center md:justify-end gap-1.5 mt-1">
              <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">
                {user?.job_title || "Solicitante"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 pl-6 border-l border-primary/10">
          <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Avatar className="h-12 w-12 border-2 border-primary/20 shadow-lg ring-4 ring-primary/5 cursor-pointer">
                  <AvatarImage src={user?.avatar_url || ""} />
                  <AvatarFallback className="bg-primary text-primary-foreground font-black text-lg">
                    {user?.full_name?.charAt(0) || "U"}
                  </AvatarFallback>
                </Avatar>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="bottom" align="end" className="w-56">
                <DropdownMenuLabel>Minha Conta</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate("/configuracoes")}>
                  <User className="mr-2 h-4 w-4" />
                  <span>Perfil</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/configuracoes")}>
                  <Settings className="mr-2 h-4 w-4" />
                  <span>Configurações</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/configuracoes/sons-notificacao")}>
                  <Volume2 className="mr-2 h-4 w-4" />
                  <span>Sons de Notificação</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-destructive">
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Sair</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </motion.div>
        </div>
      </div>
    </header>
  );
}

export const AppHeader = memo(AppHeaderComponent);
