import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';

export default function StatusPage() {
  const [status, setStatus] = useState({
    database: 'loading',
    auth: 'loading',
    backend: 'loading'
  });

  useEffect(() => {
    async function checkStatus() {
      // Check Database
      try {
        const { error } = await supabase.from('profiles').select('count').limit(1);
        setStatus(prev => ({ ...prev, database: error ? 'error' : 'ok' }));
      } catch {
        setStatus(prev => ({ ...prev, database: 'error' }));
      }

      // Check Auth
      try {
        const { data } = await supabase.auth.getSession();
        setStatus(prev => ({ ...prev, auth: data ? 'ok' : 'error' }));
      } catch {
        setStatus(prev => ({ ...prev, auth: 'error' }));
      }

      // Check Edge Function (Backend)
      try {
        const { error } = await supabase.functions.invoke('chat-with-ai', { body: { ping: true } });
        // Even if unauthorized, if it responds it's "up"
        setStatus(prev => ({ ...prev, backend: error && error.message.includes('Fetch') ? 'error' : 'ok' }));
      } catch {
        setStatus(prev => ({ ...prev, backend: 'error' }));
      }
    }
    checkStatus();
  }, []);

  const StatusItem = ({ label, state }: { label: string, state: string }) => (
    <div className="flex items-center justify-between p-3 border-b last:border-0">
      <span className="font-medium">{label}</span>
      {state === 'loading' && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
      {state === 'ok' && <Badge className="bg-green-500 hover:bg-green-600"><CheckCircle2 className="mr-1 h-3 w-3" /> Operacional</Badge>}
      {state === 'error' && <Badge variant="destructive"><XCircle className="mr-1 h-3 w-3" /> Falha</Badge>}
    </div>
  );

  return (
    <div className="container max-w-2xl py-10">
      <Card>
        <CardHeader>
          <CardTitle>Status do Sistema</CardTitle>
        </CardHeader>
        <CardContent>
          <StatusItem label="Banco de Dados (Supabase)" state={status.database} />
          <StatusItem label="Autenticação (Auth)" state={status.auth} />
          <StatusItem label="Backend (Edge Functions)" state={status.backend} />
        </CardContent>
      </Card>
    </div>
  );
}
