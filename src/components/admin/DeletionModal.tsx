import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface DeletionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string, password: string) => Promise<void>;
  title: string;
}

export function DeletionModal({ isOpen, onClose, onConfirm, title }: DeletionModalProps) {
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!reason || !password) {
      toast.error("Preencha o motivo e a senha master.");
      return;
    }
    setLoading(true);
    try {
      await onConfirm(reason, password);
      onClose();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirmar Exclusão: {title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Motivo da exclusão</Label>
            <Textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="Por que deseja apagar estes dados?" />
          </div>
          <div className="space-y-2">
            <Label>Senha do Administrador Master</Label>
            <Input type="password" value={password} onChange={e => setPassword(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="destructive" onClick={handleSubmit} disabled={loading}>Confirmar Exclusão</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
