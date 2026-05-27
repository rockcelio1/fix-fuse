import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { MessageSquarePlus, Info } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

interface CategorySuggestionDialogProps {
  categories: any[];
}

export function CategorySuggestionDialog({ categories }: CategorySuggestionDialogProps) {
  const [suggestion, setSuggestion] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState(false);

  const wordCount = suggestion.trim().split(/\s+/).filter(word => word.length > 0).length;

  const handleSubmit = () => {
    if (wordCount < 10) {
      setError(true);
      toast.error("Por favor, digite no mínimo 10 palavras para sua sugestão.");
      return;
    }

    // Here we would typically save the suggestion to a database
    // For now, we'll just show a success message
    console.log("Sugestão enviada:", suggestion);
    toast.success("Sugestão enviada com sucesso! Agradecemos sua colaboração.");
    setSuggestion("");
    setIsOpen(false);
    setError(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button 
          variant="outline" 
          className="w-full justify-start font-normal text-primary border-primary/20 hover:bg-primary/5 gap-2"
        >
          <MessageSquarePlus className="h-4 w-4" />
          Sugestão de Categoria
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquarePlus className="h-5 w-5 text-primary" />
            Sugerir Nova Categoria
          </DialogTitle>
          <DialogDescription>
            Ajude-nos a melhorar nossa base de conhecimento sugerindo novas categorias.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <div className="space-y-3">
            <Label className="text-sm font-medium flex items-center gap-2">
              <Info className="h-4 w-4 text-muted-foreground" />
              Modelos de categorias existentes:
            </Label>
            <div className="flex flex-wrap gap-2 p-3 bg-muted/50 rounded-lg border">
              {categories.map((cat) => (
                <Badge key={cat.id} variant="secondary" className="font-normal">
                  {cat.name}
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <Label htmlFor="suggestion" className="text-sm font-medium">
              Qual o seu modelo de sugestão? (Mínimo 10 palavras)
            </Label>
            <Textarea
              id="suggestion"
              placeholder="Descreva a nova categoria e por que ela é importante..."
              className={`min-h-[120px] transition-all duration-300 ${
                error ? "border-red-500 ring-2 ring-red-500/20 animate-pulse" : ""
              }`}
              value={suggestion}
              onChange={(e) => {
                setSuggestion(e.target.value);
                if (error && e.target.value.trim().split(/\s+/).filter(w => w.length > 0).length >= 10) {
                  setError(false);
                }
              }}
            />
            <div className="flex justify-between items-center text-xs">
              <span className={`${wordCount < 10 ? "text-red-500 font-medium" : "text-green-600 font-medium"}`}>
                Palavras: {wordCount} / 10
              </span>
              {wordCount < 10 && (
                <span className="text-red-500 animate-bounce">
                  Digite mais {10 - wordCount} palavras
                </span>
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit}>
            Enviar Sugestão
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
