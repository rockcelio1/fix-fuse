import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";

interface TicketEvaluationFormProps {
  ticketId: string;
  onSuccess: () => void;
}

const classifications = [
  { value: "pessimo", label: "Péssimo" },
  { value: "mui ruim", label: "Muito Ruim" },
  { value: "ruim", label: "Ruim" },
  { value: "bom", label: "Bom" },
  { value: "muito bom", label: "Muito Bom" },
  { value: "otimo", label: "Ótimo" },
];

export function TicketEvaluationForm({ ticketId, onSuccess }: TicketEvaluationFormProps) {
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (rating === 0) {
      toast.error("Por favor, selecione uma nota.");
      return;
    }

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Usuário não encontrado");

      const classification = classifications[rating - 1]?.value || "bom";

      const { error } = await supabase.from("ticket_evaluations").insert({
        ticket_id: ticketId,
        user_id: user.id,
        rating,
        classification,
        feedback_text: feedback
      });

      if (error) throw error;

      toast.success("Obrigado pela sua avaliação!");
      onSuccess();
    } catch (error: any) {
      toast.error("Erro ao salvar avaliação: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="glass-card border-2 border-primary/20 shadow-2xl">
      <CardHeader>
        <CardTitle className="text-center facom-text-shimmer uppercase tracking-tighter text-xl">Avalie nosso Atendimento</CardTitle>
      </CardHeader>
      <CardContent className="space-y-8">
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-primary/5 p-3 rounded-lg border border-primary/10">
            <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Satisfação</span>
            <span className="text-sm font-black text-primary uppercase">
              {rating === 0 ? "Arraste a barra" : classifications[rating - 1]?.label}
            </span>
          </div>
          
          <div className="px-2">
            <Slider
              defaultValue={[0]}
              max={6}
              min={0}
              step={1}
              value={[rating]}
              onValueChange={(vals) => setRating(vals[0])}
              className="py-4 cursor-pointer"
            />
          </div>

          <div className="flex justify-center gap-2">
            {[1, 2, 3, 4, 5, 6].map((star) => (
              <motion.button
                key={star}
                whileHover={{ scale: 1.2 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => setRating(star)}
                className="focus:outline-none"
              >
                <Star 
                  className={`h-10 w-10 ${rating >= star ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground"}`} 
                />
              </motion.button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-6 gap-1 text-center">
          {classifications.map((c, i) => (
            <div 
              key={i} 
              onClick={() => setRating(i + 1)}
              className={`text-[9px] font-bold uppercase p-1 rounded cursor-pointer transition-colors ${rating === i + 1 ? "bg-primary/20 text-primary border border-primary/30" : "opacity-40 hover:opacity-100"}`}
            >
              {c.label}
            </div>
          ))}
        </div>

        <Textarea 
          placeholder="Conte-nos mais sobre sua experiência..." 
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          className="min-h-[100px]"
        />

        <Button className="w-full btn-3d-ai font-bold h-12" onClick={handleSubmit} disabled={loading}>
          {loading ? "ENVIANDO..." : "ENVIAR AVALIAÇÃO"}
        </Button>
      </CardContent>
    </Card>
  );
}
