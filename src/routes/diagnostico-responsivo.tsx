import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList,
  BreadcrumbPage, BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Monitor, Tablet, Smartphone, Menu, Save, Trash2 } from "lucide-react";

/**
 * Tela de diagnóstico responsivo — valida componentes shadcn/ui em desktop,
 * tablet e mobile. O container usa padding fluido escopado no próprio
 * componente (não afeta outras rotas).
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
    <div
      data-testid="diagnostic-root"
      className="mx-auto w-full max-w-5xl space-y-6 py-6 px-3 sm:px-4 lg:px-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Diagnóstico Responsivo</h1>
          <p className="text-sm text-muted-foreground">
            Valide botões, inputs, menus, navegação, formulários, modais e tabelas em cada tamanho.
          </p>
        </div>
        <Badge variant="secondary" className="gap-2">
          <device.Icon className="h-4 w-4" />
          {device.label} · {w}px
        </Badge>
      </header>

      {/* Navegação */}
      <Card>
        <CardHeader><CardTitle>Navegação</CardTitle></CardHeader>
        <CardContent className="space-y-6">
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem><BreadcrumbLink href="#">Início</BreadcrumbLink></BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem><BreadcrumbLink href="#">Configurações</BreadcrumbLink></BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem><BreadcrumbPage>Diagnóstico</BreadcrumbPage></BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>

          <Tabs defaultValue="geral">
            <TabsList className="w-full sm:w-auto">
              <TabsTrigger value="geral" className="flex-1 sm:flex-none">Geral</TabsTrigger>
              <TabsTrigger value="perfil" className="flex-1 sm:flex-none">Perfil</TabsTrigger>
              <TabsTrigger value="notif" className="flex-1 sm:flex-none">Notificações</TabsTrigger>
            </TabsList>
            <TabsContent value="geral" className="pt-4 text-sm">Conteúdo geral.</TabsContent>
            <TabsContent value="perfil" className="pt-4 text-sm">Conteúdo do perfil.</TabsContent>
            <TabsContent value="notif" className="pt-4 text-sm">Conteúdo de notificações.</TabsContent>
          </Tabs>

          <Accordion type="single" collapsible>
            <AccordionItem value="a">
              <AccordionTrigger>Como funciona o SLA?</AccordionTrigger>
              <AccordionContent>SLA define o prazo máximo para resposta e resolução de chamados.</AccordionContent>
            </AccordionItem>
            <AccordionItem value="b">
              <AccordionTrigger>Posso reabrir um chamado?</AccordionTrigger>
              <AccordionContent>Sim, dentro de 5 dias úteis após o fechamento.</AccordionContent>
            </AccordionItem>
          </Accordion>
        </CardContent>
      </Card>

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

      {/* Formulários */}
      <Card>
        <CardHeader><CardTitle>Formulários</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="diag-nome">Nome</Label>
            <Input id="diag-nome" placeholder="Digite seu nome" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="diag-email">E-mail</Label>
            <Input id="diag-email" type="email" placeholder="voce@exemplo.com" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="diag-select">Departamento</Label>
            <Select>
              <SelectTrigger id="diag-select"><SelectValue placeholder="Selecione…" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ti">Tecnologia</SelectItem>
                <SelectItem value="rh">Recursos Humanos</SelectItem>
                <SelectItem value="fin">Financeiro</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Prioridade</Label>
            <RadioGroup defaultValue="media" className="flex flex-wrap gap-4">
              <div className="flex items-center gap-2">
                <RadioGroupItem id="p-baixa" value="baixa" /><Label htmlFor="p-baixa">Baixa</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem id="p-media" value="media" /><Label htmlFor="p-media">Média</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem id="p-alta" value="alta" /><Label htmlFor="p-alta">Alta</Label>
              </div>
            </RadioGroup>
          </div>
          <div className="flex items-center gap-2 md:col-span-2">
            <Checkbox id="diag-ck" />
            <Label htmlFor="diag-ck">Aceito receber notificações por e-mail</Label>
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
            <DialogTrigger asChild><Button>Abrir Modal</Button></DialogTrigger>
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

      {/* Tabela → cards no mobile */}
      <Card>
        <CardHeader>
          <CardTitle>Tabela → Cards no mobile</CardTitle>
          <p className="text-xs text-muted-foreground">
            <code>.table-cards-mobile</code> — em ≤640px cada linha vira um card empilhado.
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

      {/* Tabela com scroll interno */}
      <Card>
        <CardHeader>
          <CardTitle>Tabela com muitas colunas (scroll interno)</CardTitle>
          <p className="text-xs text-muted-foreground">
            <code>.table-scroll</code> — o scroll horizontal fica dentro da tabela, sem estourar o layout.
          </p>
        </CardHeader>
        <CardContent>
          <div className="table-scroll rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Título</TableHead>
                  <TableHead>Categoria</TableHead>
                  <TableHead>Subcategoria</TableHead>
                  <TableHead>Solicitante</TableHead>
                  <TableHead>Técnico</TableHead>
                  <TableHead>Prioridade</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Aberto em</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-mono">#00{1000 + i}</TableCell>
                    <TableCell>Chamado de exemplo {i + 1}</TableCell>
                    <TableCell>Hardware</TableCell>
                    <TableCell>Impressora</TableCell>
                    <TableCell>Maria Silva</TableCell>
                    <TableCell>João Técnico</TableCell>
                    <TableCell>Média</TableCell>
                    <TableCell>Aberto</TableCell>
                    <TableCell>15/07 10:22</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline">Abrir</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Quebra de texto */}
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
