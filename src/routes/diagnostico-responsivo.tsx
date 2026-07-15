import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Monitor, Tablet, Smartphone, Menu, Save, Trash2 } from "lucide-react";

/**
 * Tela de diagnóstico responsivo.
 * Exibe todos os componentes-chave (botões, inputs, menus, modais e tabelas)
 * para validação visual em desktop, tablet e mobile.
 *
 * A tabela usa a classe `.table-cards-mobile` (utilitário global em styles.css)
 * para virar cards empilhados abaixo de 640px.
 */
export default function DiagnosticoResponsivo() {
  const [w, setW] = useState<number>(() => (typeof window !== "undefined" ? window.innerWidth : 0));
  useEffect(() => {
    const onResize = () => setW(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const device =
    w >= 1024 ? { label: "Desktop", Icon: Monitor }
    : w >= 640 ? { label: "Tablet",  Icon: Tablet }
    : { label: "Mobile", Icon: Smartphone };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Diagnóstico Responsivo</h1>
          <p className="text-sm text-muted-foreground">
            Valide botões, inputs, menus, modais e tabelas em cada tamanho de tela.
          </p>
        </div>
        <Badge variant="secondary" className="gap-2">
          <device.Icon className="h-4 w-4" />
          {device.label} · {w}px
        </Badge>
      </header>

      {/* Botões */}
      <Card>
        <CardHeader><CardTitle>Botões (shadcn/ui)</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button>Default</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
          <Button size="sm">Small</Button>
          <Button size="lg">Large</Button>
          <Button size="icon" aria-label="Salvar"><Save /></Button>
          <Button size="icon" variant="destructive" aria-label="Excluir"><Trash2 /></Button>
          <Button disabled>Disabled</Button>
        </CardContent>
      </Card>

      {/* Inputs */}
      <Card>
        <CardHeader><CardTitle>Inputs</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="diag-nome">Nome</Label>
            <Input id="diag-nome" placeholder="Digite seu nome" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="diag-email">E-mail</Label>
            <Input id="diag-email" type="email" placeholder="voce@exemplo.com" />
          </div>
          <div className="md:col-span-2 space-y-2">
            <Label htmlFor="diag-msg">Mensagem</Label>
            <Textarea id="diag-msg" placeholder="Escreva uma mensagem longa para testar quebra e altura." rows={3} />
          </div>
        </CardContent>
      </Card>

      {/* Menus + Modais */}
      <Card>
        <CardHeader><CardTitle>Menus e Modais</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline"><Menu className="mr-2 h-4 w-4" />Menu</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem>Editar</DropdownMenuItem>
              <DropdownMenuItem>Duplicar</DropdownMenuItem>
              <DropdownMenuItem>Excluir</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Dialog>
            <DialogTrigger asChild>
              <Button>Abrir Modal</Button>
            </DialogTrigger>
            <DialogContent className="dialog-mobile-full">
              <DialogHeader><DialogTitle>Modal de Teste</DialogTitle></DialogHeader>
              <div className="space-y-3 text-sm">
                <p>Este modal usa <code>.dialog-mobile-full</code> — no mobile ocupa a tela inteira.</p>
                <Input placeholder="Campo dentro do modal" />
                <Button className="w-full sm:w-auto">Confirmar</Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>

      {/* Tabela responsiva */}
      <Card>
        <CardHeader>
          <CardTitle>Tabela → Cards no mobile</CardTitle>
          <p className="text-xs text-muted-foreground">
            A tabela usa a classe <code>.table-cards-mobile</code>. Em telas ≤640px cada linha vira um card empilhado.
          </p>
        </CardHeader>
        <CardContent>
          <Table className="table-cards-mobile">
            <TableHeader>
              <TableRow>
                <TableHead>Chamado</TableHead>
                <TableHead>Solicitante</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Aberto</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[
                { n: "001234", user: "Maria Silva", status: "Aberto", date: "15/07 10:22" },
                { n: "001235", user: "João Souza",  status: "Em atendimento", date: "15/07 09:10" },
                { n: "001236", user: "Ana Pereira", status: "Fechado", date: "14/07 17:44" },
              ].map((r) => (
                <TableRow key={r.n}>
                  <TableCell data-label="Chamado" className="font-mono">#{r.n}</TableCell>
                  <TableCell data-label="Solicitante">{r.user}</TableCell>
                  <TableCell data-label="Status"><Badge variant="outline">{r.status}</Badge></TableCell>
                  <TableCell data-label="Aberto" className="text-right">{r.date}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Texto longo */}
      <Card>
        <CardHeader><CardTitle>Quebra de texto longo</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>URL: https://exemplo.com/caminho/muito/longo/que-precisa-quebrar-para-nao-estourar-o-container-da-tela</p>
          <p>ID: 550e8400-e29b-41d4-a716-446655440000-abcdef-1234567890-xxxxxxxx</p>
        </CardContent>
      </Card>
    </div>
  );
}
