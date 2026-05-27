import { useState } from "react";
import { Button } from "@/components/ui/button";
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

      const classification = classifications[rating - 1 + (rating > 3 ? 1 : 0)]?.value || "bom"; // Simplistic mapping

      const { error } = await supabase.from("ticket_evaluations").insert({
        ticket_id: ticketId,
        user_id: user.id,
        rating,
        classification: rating === 1 ? 'pessimo' : rating === 2 ? 'ruim' : rating === 3 ? 'bom' : rating === 4 ? 'muito bom' : 'otimo',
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
    <Card className="glass-card border-2 border-primary/20">
      <CardHeader>
        <CardTitle className="text-center facom-text-shimmer">Avalie nosso Atendimento</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex justify-center gap-2">
          {[1, 2, 3, 4, 5].map((star) => (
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

        <div className="grid grid-cols-3 gap-2 text-center">
          {classifications.map((c, i) => (
            <div key={i} className={`text-[10px] font-bold uppercase p-1 rounded ${rating === (i < 3 ? i + 1 : i) ? "bg-primary/20 text-primary" : "opacity-40"}`}>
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
