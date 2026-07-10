import React, { useState, useRef, useEffect, useCallback } from "react";
import { 
  Popover, 
  PopoverContent, 
  PopoverTrigger 
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { 
  HelpCircle, 
  BookOpen, 
  PlayCircle, 
  Search, 
  Bot, 
  MessageSquare, 
  ChevronRight,
  Book,
  LocateFixed,
  X

} from "lucide-react";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { motion, AnimatePresence } from "framer-motion";
import { HelpTutorial } from "./HelpTutorial";
import { HelpAIGuide, type GuideTopic } from "./HelpAIGuide";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/hooks/use-current-user";

const STORAGE_KEY = "ia-assistant-position";

export function HelpAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"menu" | "search" | "manual">("menu");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [guideTopic, setGuideTopic] = useState<GuideTopic | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const navigate = useNavigate();

  // Eyes that follow the mouse + expressions
  const iconRef = useRef<HTMLDivElement>(null);
  type Expression =
    | "neutral"
    | "happy"
    | "surprised"
    | "crosseyed"
    | "down"
    | "wink"
    | "love"
    | "sleepy"
    | "suspicious"
    | "thinking"
    | "excited"
    | "mischief"
    | "sad"
    | "angry"
    | "dizzy"
    | "kiss";

  const [eyeAngle, setEyeAngle] = useState<{ lx: number; ly: number; rx: number; ry: number }>({
    lx: 0, ly: 0, rx: 0, ry: 0,
  });
  const [browTilt, setBrowTilt] = useState<{ l: number; r: number; y: number }>({ l: 0, r: 0, y: 0 });
  const [expression, setExpression] = useState<Expression>("happy");
  const [mouseFar, setMouseFar] = useState(true);

  // Expressões "idle" que ciclam automaticamente quando o mouse está longe.
  // Cada uma define tilt das sobrancelhas — assim a sobrancelha fica sempre
  // expressiva.
  const idleCycle: { expr: Exclude<Expression, "crosseyed" | "down">; brow: { l: number; r: number; y: number } }[] = [
    { expr: "happy",      brow: { l: 0,   r: 0,   y: 0 } },
    { expr: "wink",       brow: { l: -10, r: 0,   y: -1 } },
    { expr: "love",       brow: { l: -4,  r: 4,   y: -2 } },
    { expr: "sleepy",     brow: { l: 8,   r: -8,  y: 3 } },
    { expr: "suspicious", brow: { l: -12, r: 4,   y: -2 } },
    { expr: "thinking",   brow: { l: -8,  r: 6,   y: -1 } },
    { expr: "excited",    brow: { l: -8,  r: -8,  y: -4 } },
    { expr: "mischief",   brow: { l: -14, r: -14, y: -3 } },
    { expr: "sad",        brow: { l: 12,  r: -12, y: 2 } },
    { expr: "angry",      brow: { l: -18, r: 18,  y: 3 } },
    { expr: "dizzy",      brow: { l: 6,   r: -6,  y: 1 } },
    { expr: "kiss",       brow: { l: -4,  r: 4,   y: -1 } },
    { expr: "neutral",    brow: { l: 0,   r: 0,   y: 0 } },
  ];
  const [idleIndex, setIdleIndex] = useState(0);

  useEffect(() => {
    const onMouse = (e: MouseEvent) => {
      const el = iconRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);

      const insideX = e.clientX >= rect.left && e.clientX <= rect.right;
      const below = e.clientY > rect.bottom - rect.height * 0.1;
      const middle = dist < rect.width * 0.55 && insideX;

      const compute = (ox: number) => {
        const ex = rect.left + rect.width * ox;
        const ey = rect.top + rect.height * 0.45;
        const ddx = e.clientX - ex;
        const ddy = e.clientY - ey;
        const d = Math.min(3, Math.hypot(ddx, ddy) / 20);
        const ang = Math.atan2(ddy, ddx);
        return { x: Math.cos(ang) * d, y: Math.sin(ang) * d };
      };

      if (middle) {
        setEyeAngle({ lx: 2.5, ly: 0, rx: -2.5, ry: 0 });
        setBrowTilt({ l: -10, r: 10, y: 1 });
        setExpression("crosseyed");
        setMouseFar(false);
      } else if (below) {
        setEyeAngle({ lx: 0, ly: 3, rx: 0, ry: 3 });
        setBrowTilt({ l: 6, r: -6, y: 2 });
        setExpression("down");
        setMouseFar(false);
      } else {
        const l = compute(0.38);
        const r = compute(0.62);
        setEyeAngle({ lx: l.x, ly: l.y, rx: r.x, ry: r.y });
        if (dist < rect.width) {
          setBrowTilt({ l: -8, r: -8, y: -4 });
          setExpression("surprised");
          setMouseFar(false);
        } else {
          // Mouse longe: deixa o ciclo "idle" controlar a expressão.
          setMouseFar(true);
        }
      }
    };
    window.addEventListener("mousemove", onMouse);
    return () => window.removeEventListener("mousemove", onMouse);
  }, []);

  // Cicla expressões "idle" quando o mouse está longe — dá vida ao boneco.
  useEffect(() => {
    if (!mouseFar) return;
    const t = setInterval(() => {
      setIdleIndex((i) => (i + 1) % idleCycle.length);
    }, 2200);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mouseFar]);

  useEffect(() => {
    if (!mouseFar) return;
    const cur = idleCycle[idleIndex];
    setExpression(cur.expr);
    setBrowTilt(cur.brow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mouseFar, idleIndex]);

  // Expressão sincronizada com o conteúdo da dica exibida no balão.
  // Analisa emojis/palavras para escolher a cara adequada ao que "fala".
  const detectExpression = (text: string): Expression => {
    const t = text.toLowerCase();
    if (/(👋|olá|oi[,! ]|bom dia|boa tarde|boa noite|que bom)/.test(text)) return "happy";
    if (/(😊|🤗|adoro|amo|❤|♥|😍)/.test(text)) return "love";
    if (/(💡|dica|sabia|✨|🪄)/.test(text)) return "excited";
    if (/(🧭|🧠|🎯|📚|📝|📈|📊|🔎|🔍)/.test(text)) return "thinking";
    if (/(⭐|🏆|🎉|🥳|👏)/.test(text)) return "excited";
    if (/(🔔|🔧|⚙️|📎|📸|💾|✅)/.test(text)) return "suspicious";
    if (/(😅|😴|zzz|sleepy)/.test(text)) return "sleepy";
    if (/(🙋|💬)/.test(text)) return "kiss";
    if (/(perdido|erro|falha|problema|😢|😞|😔)/.test(text)) return "sad";
    if (/\?/.test(text)) return "surprised";
    return "happy";
  };



  // Piscar involuntário (como humano): intervalo aleatório de 2.5–6s,
  // ocasionalmente uma piscada dupla rápida para parecer natural.
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const nextDelay = 2500 + Math.random() * 3500; // 2.5s – 6s
      timer = setTimeout(() => {
        const doubleBlink = Math.random() < 0.18;
        setBlink(true);
        setTimeout(() => {
          setBlink(false);
          if (doubleBlink) {
            setTimeout(() => setBlink(true), 140);
            setTimeout(() => setBlink(false), 260);
          }
          schedule();
        }, 120); // duração da piscada
      }, nextDelay);
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);

  // Contexto: usuário logado + rota atual → o boneco fala sobre o que você está fazendo.
  const { user } = useCurrentUser();
  const pathname = useLocation().pathname;

  const firstName = (user?.full_name || user?.email || "").split(/[\s@]/)[0] || "";
  const greetPrefix = (() => {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return "Bom dia";
    if (h >= 12 && h < 18) return "Boa tarde";
    return "Boa noite";
  })();

  // Dicas gerais (rotacionam sempre)
  const generalTips = [
    `${greetPrefix}${firstName ? `, ${firstName}` : ""}! Precisa de alguma ajuda? 😊`,
    "Psst… clique em mim para abrir a Central de Ajuda 💡",
    "Tem alguma dúvida? É só me chamar, eu adoro ajudar! 🤗",
    "Sabia que você pode me arrastar para qualquer canto? 🪄",
    "Dica de ouro: anexe prints para agilizar o atendimento 📎",
    "Boa prática: descreva o problema com contexto (o que fez, o que esperava) 📝",
    "Está perdido? Eu te guio passo a passo 🧭",
    "Lembrete: salve as alterações antes de sair da tela 💾",
    "Quer ver o manual completo? Eu gero pra você 📚",
    "Precisando falar com um humano? Eu te encaminho 🙋",
  ];

  // Dicas específicas por rota — o boneco dá opinião sobre o que o usuário está fazendo.
  const contextTips = (() => {
    if (pathname.startsWith("/tickets/new")) {
      return [
        "Abrindo um chamado? Capriche no título — algo curto e objetivo ajuda muito! ✍️",
        "Boa prática: descreva o que aconteceu, quando começou e o que já tentou. 🧠",
        "Anexe prints do erro — o técnico agradece e resolve mais rápido! 📸",
        "Escolha a categoria certa, isso encaminha ao time correto. 🎯",
      ];
    }
    if (pathname.startsWith("/tickets/edit")) {
      return [
        "Editando um chamado? Confira urgência e categoria antes de salvar. 🧐",
        "Dica: atualize a descrição com novas informações relevantes. ✏️",
      ];
    }
    if (pathname.startsWith("/tickets/avaliar")) {
      return [
        "Sua avaliação ajuda o time a melhorar. Seja sincero(a)! ⭐",
        "Comente o que gostou ou o que pode melhorar. 💬",
      ];
    }
    if (pathname.startsWith("/tickets/")) {
      return [
        "Acompanhando um chamado? Comente por aqui se precisar de mais detalhes. 💬",
        "Dica: você recebe notificações quando o técnico responde. 🔔",
      ];
    }
    if (pathname === "/tickets" || pathname === "/chamados") {
      return [
        "Use os filtros para achar um chamado rapidinho. 🔧",
        "Ordene por data ou urgência para priorizar. 📊",
      ];
    }
    if (pathname.startsWith("/dashboard")) {
      return [
        "Passe o mouse nos gráficos para ver detalhes. 📈",
        "Clique num gráfico para abrir a visão ampliada. 🔍",
        "Boa prática: revise seus indicadores todo dia pela manhã. ☀️",
      ];
    }
    if (pathname.startsWith("/knowledge")) {
      return [
        "Pesquise por palavras-chave — a base é rica em soluções! 🔎",
        "Achou útil? Marque como favorito para consultar depois. ⭐",
      ];
    }
    if (pathname.startsWith("/notificacoes")) {
      return [
        "Marque como lidas para manter o painel limpo. ✅",
      ];
    }
    if (pathname.startsWith("/settings") || pathname.startsWith("/configuracoes")) {
      return [
        "Ajuste suas preferências para receber só o que importa. ⚙️",
      ];
    }
    if (pathname === "/" || pathname.startsWith("/login") || pathname.startsWith("/register")) {
      return [
        `${greetPrefix}${firstName ? `, ${firstName}` : ""}! Que bom te ver por aqui. 👋`,
      ];
    }
    return [];
  })();

  // Fallback local (offline / IA indisponível)
  const fallbackTips = contextTips.length ? [...contextTips, ...generalTips] : generalTips;
  const [tipIndex, setTipIndex] = useState(0);
  const [showTip, setShowTip] = useState(false);
  const [aiTip, setAiTip] = useState<string | null>(null);
  const [aiExpression, setAiExpression] = useState<Expression | null>(null);

  // Papel do usuário para personalizar tom/conteúdo.
  const { role } = useCurrentUser();

  // Histórico persistente de falas recentes (evita repetição entre sessões).
  const HISTORY_KEY = "assistant-recent-tips-v1";
  const recentTipsRef = useRef<string[]>(
    (() => {
      if (typeof window === "undefined") return [];
      try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { return []; }
    })(),
  );
  const pushHistory = useCallback((line: string) => {
    const norm = line.trim();
    if (!norm) return;
    const arr = recentTipsRef.current;
    if (arr.some((r) => r.toLowerCase() === norm.toLowerCase())) return;
    const next = [...arr, norm].slice(-20);
    recentTipsRef.current = next;
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* noop */ }
  }, []);

  // Último evento observado (toast/ação) — usado para perguntas contextuais.
  const lastEventRef = useRef<{ tone?: string; message?: string } | null>(null);

  // Cooldown: não falar se o usuário está interagindo ativamente (digitando/mouse).
  const lastActivityRef = useRef<number>(Date.now());
  useEffect(() => {
    const bump = () => { lastActivityRef.current = Date.now(); };
    window.addEventListener("keydown", bump);
    window.addEventListener("mousemove", bump);
    window.addEventListener("touchstart", bump);
    return () => {
      window.removeEventListener("keydown", bump);
      window.removeEventListener("mousemove", bump);
      window.removeEventListener("touchstart", bump);
    };
  }, []);
  // Cooldown mais generoso: só fala quando o usuário está realmente ocioso.
  const isBusy = () => Date.now() - lastActivityRef.current < 8000;
  // Registra rotas em que já falamos, para não repetir a saudação a cada volta.
  const spokenRoutesRef = useRef<Set<string>>(new Set());
  // Timestamp da última fala mostrada (limita frequência global).
  const lastSpokeAtRef = useRef<number>(0);
  const MIN_GAP_MS = 20000;

  // Rótulo humano do papel para uso nas falas.
  const roleLabel = (() => {
    switch (role) {
      case "tecnico": return "técnico";
      case "coordenador": return "coordenador";
      case "administrador": return "administrador";
      case "solicitante": return "solicitante";
      default: return "";
    }
  })();

  // Detecta melhor a expressão a partir do conteúdo da fala (ajuda/confirmação/aviso/erro).
  const detectByContent = useCallback((text: string): Expression => {
    const t = text.toLowerCase();
    if (/\?/.test(text) && /(ajud|posso|quer|precisa|deseja)/.test(t)) return "thinking";
    if (/(feito|pronto|salvo|criad|conclu|sucesso|ok)/.test(t)) return "excited";
    if (/(cuidado|atenç|revis|antes de|verifique|confirme)/.test(t)) return "suspicious";
    if (/(erro|falh|proble|não foi possível|indispon|off-?line)/.test(t)) return "sad";
    if (/(dica|sabia|lembre|sugest)/.test(t)) return "mischief";
    return detectExpression(text);
  }, []);

  // Texto visível: prioriza a dica da IA quando existir.
  const currentTip = aiTip ?? fallbackTips[tipIndex] ?? "";

  // Fallback coerente com o tom, o evento recente e o PAPEL do usuário.
  const buildFallback = useCallback((): { tip: string; expression: Expression } => {
    const ev = lastEventRef.current;
    const nome = firstName ? `, ${firstName}` : "";
    if (ev?.tone === "success") return { tip: `Feito${nome}! Precisa fazer mais alguma coisa?`, expression: "happy" };
    if (ev?.tone === "error")   return { tip: `Algo travou por aqui${nome}. Quer que eu te ajude a entender?`, expression: "sad" };
    if (ev?.tone === "warning") return { tip: `Vale revisar antes de seguir${nome}. Quer conferir comigo?`, expression: "suspicious" };

    // Sem evento: mensagem personalizada por PAPEL + ROTA.
    const roleLines: string[] = (() => {
      if (role === "tecnico") {
        if (pathname.startsWith("/chamados") || pathname.startsWith("/tickets"))
          return [`Priorize os chamados com SLA mais apertado${nome}.`, `Precisa assumir algum chamado agora${nome}?`];
        if (pathname.startsWith("/dashboard"))
          return [`Confira sua fila antes de começar${nome}.`, `Quer que eu resuma o que está pendente${nome}?`];
        return [`Tudo em ordem por aqui${nome}? Se precisar de atalhos, me chame.`];
      }
      if (role === "coordenador") {
        if (pathname.startsWith("/admin/reports") || pathname.startsWith("/admin/sla"))
          return [`Olho nos indicadores${nome}: SLA e distribuição.`, `Quer comparar o desempenho por técnico${nome}?`];
        if (pathname.startsWith("/admin"))
          return [`Área de gestão${nome}: revise filas e regras com calma.`];
        return [`Bom acompanhar a operação de perto${nome}.`];
      }
      if (role === "administrador") {
        if (pathname.startsWith("/admin"))
          return [`Área sensível${nome}: valide o impacto antes de salvar.`, `Quer que eu explique alguma configuração${nome}?`];
        return [`Se precisar auditar algo${nome}, é só me pedir.`];
      }
      // solicitante (padrão)
      if (pathname.startsWith("/chamados/novo") || pathname.startsWith("/tickets/new"))
        return [`Descreva o problema com contexto${nome} — isso agiliza o atendimento.`];
      if (pathname.startsWith("/chamados") || pathname.startsWith("/tickets"))
        return [`Acompanhe o andamento por aqui${nome}. Precisa abrir um novo?`];
      return [`${greetPrefix}${nome}! Se travar em algo, é só me chamar.`];
    })();

    const pool = roleLines.filter((f) => !recentTipsRef.current.some((r) => r.toLowerCase() === f.toLowerCase()));
    const pick = (pool.length ? pool : roleLines)[Math.floor(Math.random() * (pool.length || roleLines.length))];
    return { tip: pick, expression: detectByContent(pick) };
  }, [firstName, detectByContent, role, pathname, greetPrefix]);

  // Busca uma nova dica inteligente na Edge Function.
  const fetchingRef = useRef(false);
  const fetchSmartTip = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/assistant-tip`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ""}`,
        },
        body: JSON.stringify({
          route: pathname,
          firstName,
          greeting: greetPrefix,
          role,
          lastEvent: lastEventRef.current || undefined,
          recentTips: recentTipsRef.current,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      const tip = typeof data?.tip === "string" ? data.tip.trim() : "";
      if (tip && !recentTipsRef.current.some((r) => r.toLowerCase() === tip.toLowerCase())) {
        setAiTip(tip);
        setAiExpression((data.expression as Expression) || detectByContent(tip));
        pushHistory(tip);
        return;
      }
      // vazio/repetido → fallback coerente
      const fb = buildFallback();
      setAiTip(fb.tip);
      setAiExpression(fb.expression);
      pushHistory(fb.tip);
    } catch {
      const fb = buildFallback();
      setAiTip(fb.tip);
      setAiExpression(fb.expression);
      pushHistory(fb.tip);
    } finally {
      fetchingRef.current = false;
    }
  }, [pathname, firstName, greetPrefix, role, buildFallback, detectByContent, pushHistory]);

  // Ao entrar em uma rota NOVA: mostra dica uma única vez, respeitando o cooldown
  // global e o estado de "usuário ocupado". Se já falamos nessa rota, ficamos quietos.
  useEffect(() => {
    setTipIndex(0);
    setAiTip(null);
    setAiExpression(null);
    if (spokenRoutesRef.current.has(pathname)) return;
    const now = Date.now();
    if (now - lastSpokeAtRef.current < MIN_GAP_MS) return;
    const timer = setTimeout(() => {
      if (isBusy()) return; // não interrompe o usuário
      spokenRoutesRef.current.add(pathname);
      lastSpokeAtRef.current = Date.now();
      setShowTip(true);
      fetchSmartTip();
    }, 1500);
    const hide = setTimeout(() => setShowTip(false), 9000);
    return () => { clearTimeout(timer); clearTimeout(hide); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Sem ciclo periódico automático: o assistente só fala em eventos reais
  // (toasts/ações do usuário) ou na primeira visita a uma rota. Isso evita
  // falas em excesso e mantém a interação relevante.

  // Sincroniza expressão com o texto da dica atual enquanto o balão aparece.
  useEffect(() => {
    if (!showTip) return;
    const expr = aiExpression ?? detectByContent(currentTip);
    setExpression(expr);
    setMouseFar(false);
    const t = setTimeout(() => setMouseFar(true), 7000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTip, currentTip, aiExpression]);

  // Reage a ações reais no sistema (toasts, eventos publicados no bus).
  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout>;
    const pickExpr = (tone: string): Expression => {
      const pools: Record<string, Expression[]> = {
        success:  ["excited", "happy", "love", "wink"],
        error:    ["sad", "dizzy", "surprised"],
        warning:  ["suspicious", "thinking", "surprised"],
        info:     ["thinking", "happy", "wink"],
        tip:      ["happy", "mischief", "excited"],
      };
      const p = pools[tone] || pools.tip;
      return p[Math.floor(Math.random() * p.length)];
    };
    import("@/lib/assistant-bus").then(({ assistantBus }) => {
      const off = assistantBus.subscribe((ev) => {
        lastEventRef.current = { tone: ev.tone, message: ev.message };
        // Eventos de baixa relevância (info/tip) são silenciados quando o usuário
        // está interagindo — só falamos quando é realmente útil (success/error/warning).
        const highValue = ev.tone === "success" || ev.tone === "error" || ev.tone === "warning";
        if (!highValue && isBusy()) return;
        const line = ev.followUp ? `${ev.message} ${ev.followUp}` : ev.message;
        setAiTip(line);
        setAiExpression(pickExpr(ev.tone));
        setShowTip(true);
        lastSpokeAtRef.current = Date.now();
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => setShowTip(false), 9000);
        pushHistory(line);
        // Follow-up contextual só para eventos de alto valor e se o usuário estiver ocioso.
        if (highValue) {
          setTimeout(() => {
            if (!isBusy()) fetchSmartTip();
          }, 7000);
        }
      });
      (window as any).__assistantBusOff = off;
    });
    return () => {
      clearTimeout(hideTimer);
      const off = (window as any).__assistantBusOff;
      if (typeof off === "function") off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Despedida: quando o usuário faz logout, o boneco acena e fala "tchau".
  useEffect(() => {
    const onGoodbye = () => {
      const nome = firstName ? `, ${firstName}` : "";
      setAiTip(`Tchau${nome}! Até logo, foi ótimo te ajudar 👋`);
      setAiExpression("happy");
      setShowTip(true);
    };
    window.addEventListener("assistant:goodbye", onGoodbye);
    return () => window.removeEventListener("assistant:goodbye", onGoodbye);
  }, [firstName]);

  // Não exibir o assistente em telas públicas (login, cadastro, recuperação etc.)
  // nem quando não há usuário autenticado — a checagem é aplicada na renderização
  // para não violar as regras de hooks.
  const isAuthRoute =
    pathname === "/" ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/verify-email") ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/unsubscribe");
  const shouldHide = !user || isAuthRoute;




  const openGuide = (t: GuideTopic) => {
    setGuideTopic(t);
    setGuideOpen(true);
    setIsOpen(false);
  };

  const buttonSize = 96;
  const getDefaultPos = () => {
    if (typeof window === "undefined") return { x: 32, y: 32 };
    return {
      x: Math.max(0, window.innerWidth - buttonSize - 32),
      y: Math.max(0, window.innerHeight - buttonSize - 32),
    };
  };
  const clampPos = (p: { x: number; y: number }) => {
    if (typeof window === "undefined") return p;
    const maxX = Math.max(0, window.innerWidth - buttonSize);
    const maxY = Math.max(0, window.innerHeight - buttonSize);
    // Se estiver fora da tela (ex.: viewport encolheu), volta ao canto padrão.
    if (p.x < 0 || p.y < 0 || p.x > maxX || p.y > maxY) return getDefaultPos();
    return {
      x: Math.min(Math.max(0, p.x), maxX),
      y: Math.min(Math.max(0, p.y), maxY),
    };
  };
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (typeof window === "undefined") return { x: 32, y: 32 };
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return clampPos(JSON.parse(saved));
    } catch {}
    return getDefaultPos();
  });
  const resetPosition = useCallback(() => {
    const pos = getDefaultPos();
    setPosition(pos);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(pos)); } catch {}
  }, []);
  const dragRef = useRef<{ dragging: boolean; offX: number; offY: number; moved: boolean }>({
    dragging: false, offX: 0, offY: 0, moved: false,
  });

  // Recalcula a posição do assistente ao redimensionar a janela ou mudar
  // a orientação do dispositivo (celular/tablet), garantindo que ele sempre
  // permaneça dentro da área visível.
  useEffect(() => {
    const onResize = () => setPosition((p) => clampPos(p));
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    onResize();
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, []);



  useEffect(() => {
    const onMove = (e: MouseEvent | TouchEvent) => {
      if (!dragRef.current.dragging) return;
      const point = "touches" in e ? e.touches[0] : (e as MouseEvent);
      const x = point.clientX - dragRef.current.offX;
      const y = point.clientY - dragRef.current.offY;
      const maxX = window.innerWidth - buttonSize;
      const maxY = window.innerHeight - buttonSize;
      const clamped = {
        x: Math.max(0, Math.min(x, maxX)),
        y: Math.max(0, Math.min(y, maxY)),
      };
      dragRef.current.moved = true;
      setPosition(clamped);
    };
    const onUp = () => {
      if (dragRef.current.dragging) {
        dragRef.current.dragging = false;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(position)); } catch {}
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onUp);
    };
  }, [position]);

  const handlePointerDown = (e: React.MouseEvent | React.TouchEvent) => {
    const point = "touches" in e ? e.touches[0] : e;
    dragRef.current.dragging = true;
    dragRef.current.moved = false;
    dragRef.current.offX = point.clientX - position.x;
    dragRef.current.offY = point.clientY - position.y;
  };

  React.useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      if (searchQuery.length >= 3) {
        setIsSearching(true);
        const { data } = await supabase
          .from("help_articles")
          .select("*")
          .or(`title.ilike.%${searchQuery}%,content.ilike.%${searchQuery}%`)
          .eq("active", true)
          .limit(5);
        
        setSearchResults(data || []);
        setIsSearching(false);
      } else {
        setSearchResults([]);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const menuItems = [
    { id: "start", title: "Comece por aqui", icon: BookOpen, color: "text-blue-500",
      action: () => openGuide("start") },
    { id: "opening", title: "Como abrir um chamado", icon: PlayCircle, color: "text-green-500",
      action: () => openGuide("opening") },
    { id: "tracking", title: "Como acompanhar meus chamados", icon: MessageSquare, color: "text-orange-500",
      action: () => openGuide("tracking") },
    { id: "ia", title: "Como usar o atendimento virtual", icon: Bot, color: "text-purple-500",
      action: () => openGuide("ia") },
    { id: "kb", title: "Como consultar a base de conhecimento", icon: Search, color: "text-pink-500",
      action: () => openGuide("kb") },
    { id: "tutorial", title: "Tutorial Animado (Tour)", icon: PlayCircle, color: "text-primary",
      action: () => { setIsTutorialOpen(true); setIsOpen(false); } },
    { id: "manual", title: "Manual Completo", icon: Book, color: "text-indigo-500",
      action: () => openGuide("manual") },
    { id: "reset-pos", title: "Redefinir posição do assistente", icon: LocateFixed, color: "text-teal-500",
      action: () => { resetPosition(); setIsOpen(false); } },
  ];


  if (shouldHide) return null;

  return (
    <div
      className="fixed z-[50] select-none"
      style={{
        left: position.x,
        top: position.y,
        touchAction: "none",
      }}
    >
      <HelpTutorial open={isTutorialOpen} onOpenChange={setIsTutorialOpen} />
      <HelpAIGuide topic={guideTopic} open={guideOpen} onOpenChange={setGuideOpen} />
      
      <Popover open={isOpen} onOpenChange={(v) => { if (!dragRef.current.moved) setIsOpen(v); }}>
        <PopoverTrigger asChild>
          <div
            ref={iconRef}
            className="relative cursor-grab active:cursor-grabbing"
            onMouseDown={handlePointerDown}
            onTouchStart={handlePointerDown}
            onClick={(e) => {
              if (dragRef.current.moved) {
                e.preventDefault();
                e.stopPropagation();
                dragRef.current.moved = false;
              }
            }}
            style={{ width: buttonSize, height: buttonSize }}
          >
            {/* Jarvis outer rotating ring */}
            <motion.div
              className="absolute inset-0 rounded-full"
              style={{
                background: "conic-gradient(from 0deg, hsl(var(--primary)), #60a5fa, #22d3ee, hsl(var(--primary)))",
                filter: "blur(2px)",
                opacity: 0.9,
              }}
              animate={{ rotate: 360 }}
              transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
            />
            {/* Pulsing glow halo */}
            <motion.div
              className="absolute -inset-3 rounded-full pointer-events-none"
              style={{
                background: "radial-gradient(circle, rgba(59,130,246,0.5) 0%, rgba(34,211,238,0.2) 50%, transparent 70%)",
                filter: "blur(8px)",
              }}
              animate={{ scale: [1, 1.15, 1], opacity: [0.6, 1, 0.6] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            />
            {/* Inner core button (3D) */}
            <Button
              aria-label="Abrir assistente virtual. Arraste para mover."
              className="absolute inset-[6px] rounded-full p-0 flex flex-col items-center justify-center gap-1 border-none text-primary-foreground focus-visible:ring-4 focus-visible:ring-cyan-300"
              style={{
                background: "radial-gradient(circle at 30% 25%, #5fa9ff 0%, hsl(var(--primary)) 45%, #0a1f3d 100%)",
                boxShadow: `
                  inset 0 4px 10px rgba(255,255,255,0.4),
                  inset 0 -8px 14px rgba(0,0,0,0.5),
                  0 8px 24px rgba(59,130,246,0.55),
                  0 0 30px rgba(34,211,238,0.35)
                `,
              }}
              title="Falar com Assistente Virtual (arraste para mover)"
            >
              <motion.div
                className="flex flex-col items-center justify-center gap-0.5"
                animate={{ y: [0, -3, 0] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
              >
                {/* Eyebrows (destacadas) */}
                <div className="flex items-center gap-2 -mb-1">
                  <motion.div
                    className="h-[5px] w-5 rounded-full bg-slate-900 ring-1 ring-white/60"
                    style={{
                      boxShadow:
                        "0 1px 0 rgba(0,0,0,0.5), 0 0 4px rgba(0,0,0,0.45)",
                    }}
                    animate={{ rotate: browTilt.l, y: browTilt.y }}
                    transition={{ type: "spring", stiffness: 260, damping: 18 }}
                  />
                  <motion.div
                    className="h-[5px] w-5 rounded-full bg-slate-900 ring-1 ring-white/60"
                    style={{
                      boxShadow:
                        "0 1px 0 rgba(0,0,0,0.5), 0 0 4px rgba(0,0,0,0.45)",
                    }}
                    animate={{ rotate: browTilt.r, y: browTilt.y }}
                    transition={{ type: "spring", stiffness: 260, damping: 18 }}
                  />
                </div>
                {/* Eyes row */}
                <div className="flex items-center gap-2">
                  {/* Left Eye */}
                  <motion.div
                    className="relative h-5 w-5 rounded-full bg-white shadow-inner overflow-hidden origin-center"
                    animate={{
                      scaleY:
                        blink ||
                        expression === "sleepy" ||
                        expression === "kiss" ||
                        (expression === "wink")
                          ? expression === "wink"
                            ? 0.05
                            : expression === "sleepy"
                              ? 0.25
                              : 0.4
                          : 1,
                      rotate: expression === "dizzy" ? [0, 360] : 0,
                    }}
                    transition={
                      expression === "dizzy"
                        ? { duration: 1.4, repeat: Infinity, ease: "linear" }
                        : { duration: 0.18, ease: "easeInOut" }
                    }
                  >
                    {expression === "love" ? (
                      <span className="absolute inset-0 flex items-center justify-center text-rose-500 text-[11px]">♥</span>
                    ) : expression === "dizzy" ? (
                      <span className="absolute inset-0 flex items-center justify-center text-slate-900 text-[11px] font-black">✕</span>
                    ) : expression === "suspicious" ? (
                      <motion.div
                        className="absolute h-2.5 w-2.5 rounded-full bg-slate-900"
                        style={{ top: "30%", left: "55%" }}
                      >
                        <div className="absolute top-0.5 left-0.5 h-1 w-1 rounded-full bg-white/80" />
                      </motion.div>
                    ) : (
                      <motion.div
                        className="absolute h-2.5 w-2.5 rounded-full bg-slate-900"
                        style={{ top: "25%", left: "25%" }}
                        animate={{ x: eyeAngle.lx, y: eyeAngle.ly }}
                        transition={{ type: "spring", stiffness: 320, damping: 18 }}
                      >
                        <div className="absolute top-0.5 left-0.5 h-1 w-1 rounded-full bg-white/80" />
                      </motion.div>
                    )}
                  </motion.div>
                  {/* Right Eye */}
                  <motion.div
                    className="relative h-5 w-5 rounded-full bg-white shadow-inner overflow-hidden origin-center"
                    animate={{
                      scaleY:
                        blink ||
                        expression === "sleepy" ||
                        expression === "kiss"
                          ? expression === "sleepy"
                            ? 0.25
                            : 0.4
                          : 1,
                      rotate: expression === "dizzy" ? [0, -360] : 0,
                    }}
                    transition={
                      expression === "dizzy"
                        ? { duration: 1.4, repeat: Infinity, ease: "linear" }
                        : { duration: 0.18, ease: "easeInOut" }
                    }
                  >
                    {expression === "love" ? (
                      <span className="absolute inset-0 flex items-center justify-center text-rose-500 text-[11px]">♥</span>
                    ) : expression === "dizzy" ? (
                      <span className="absolute inset-0 flex items-center justify-center text-slate-900 text-[11px] font-black">✕</span>
                    ) : expression === "suspicious" ? (
                      <motion.div
                        className="absolute h-2.5 w-2.5 rounded-full bg-slate-900"
                        style={{ top: "30%", left: "15%" }}
                      >
                        <div className="absolute top-0.5 left-0.5 h-1 w-1 rounded-full bg-white/80" />
                      </motion.div>
                    ) : (
                      <motion.div
                        className="absolute h-2.5 w-2.5 rounded-full bg-slate-900"
                        style={{ top: "25%", left: "25%" }}
                        animate={{ x: eyeAngle.rx, y: eyeAngle.ry }}
                        transition={{ type: "spring", stiffness: 320, damping: 18 }}
                      >
                        <div className="absolute top-0.5 left-0.5 h-1 w-1 rounded-full bg-white/80" />
                      </motion.div>
                    )}
                  </motion.div>
                </div>
                {/* Mouth — grande, expressiva e com dentes visíveis */}
                <motion.svg
                  width="56"
                  height="32"
                  viewBox="0 0 56 32"
                  className="mt-1 overflow-visible"
                  aria-hidden
                >
                  {/* Boca (lábios) */}
                  <motion.path
                    fill={
                      expression === "kiss" ||
                      expression === "surprised" ||
                      expression === "excited" ||
                      expression === "happy" ||
                      expression === "love" ||
                      expression === "wink"
                        ? "#ef4444"
                        : "none"
                    }
                    stroke="#ffffff"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    animate={{
                      d: (() => {
                        switch (expression) {
                          case "surprised":  return "M18 8 Q28 28 38 8 Q28 26 18 8 Z";
                          case "down":       return "M8 20 Q28 6 48 20";
                          case "sad":        return "M8 22 Q28 8 48 22";
                          case "crosseyed":  return "M8 14 Q16 22 24 14 T42 14";
                          case "wink":       return "M10 10 Q28 26 46 10 Q28 28 10 10 Z";
                          case "excited":    return "M4 6 Q28 32 52 6 Q28 28 4 6 Z";
                          case "happy":      return "M6 10 Q28 28 50 10 Q28 26 6 10 Z";
                          case "love":       return "M6 10 Q28 28 50 10 Q28 26 6 10 Z";
                          case "mischief":   return "M6 14 Q20 26 30 16 T50 10";
                          case "thinking":   return "M16 16 L40 16";
                          case "suspicious": return "M16 16 Q28 12 40 16";
                          case "angry":      return "M9 20 Q28 10 47 20";
                          case "sleepy":     return "M18 16 Q28 20 38 16";
                          case "dizzy":      return "M6 16 Q13 10 20 16 T34 16 T48 16";
                          case "kiss":       return "M20 10 Q28 18 36 10 Q28 22 20 10 Z";
                          default:           return "M12 16 L44 16";
                        }
                      })(),
                    }}
                    transition={{ type: "spring", stiffness: 220, damping: 18 }}
                  />
                  {/* Dentes superiores — visíveis em expressões de sorriso aberto */}
                  {(expression === "excited" ||
                    expression === "happy" ||
                    expression === "love" ||
                    expression === "wink" ||
                    expression === "surprised") && (
                    <g>
                      <motion.rect
                        x="16"
                        y="12"
                        width="24"
                        height="5"
                        rx="1.5"
                        fill="#ffffff"
                        stroke="#e2e8f0"
                        strokeWidth="0.6"
                        initial={{ opacity: 0, scaleY: 0.6 }}
                        animate={{ opacity: 1, scaleY: 1 }}
                        style={{ transformOrigin: "center top" }}
                      />
                      {/* linhas divisórias dos dentes */}
                      <line x1="22" y1="12" x2="22" y2="17" stroke="#cbd5e1" strokeWidth="0.6" />
                      <line x1="28" y1="12" x2="28" y2="17" stroke="#cbd5e1" strokeWidth="0.6" />
                      <line x1="34" y1="12" x2="34" y2="17" stroke="#cbd5e1" strokeWidth="0.6" />
                      {/* língua (só em excited/love) */}
                      {(expression === "excited" || expression === "love") && (
                        <motion.ellipse
                          cx="28"
                          cy="22"
                          rx="7"
                          ry="3"
                          fill="#fb7185"
                          animate={{ ry: [3, 3.6, 3] }}
                          transition={{ duration: 1.4, repeat: Infinity }}
                        />
                      )}
                    </g>
                  )}
                </motion.svg>

                {/* Bochechas (aparecem em algumas expressões) */}
                {(expression === "love" ||
                  expression === "happy" ||
                  expression === "kiss" ||
                  expression === "excited") && (
                  <div className="absolute -mt-3 flex w-full justify-between px-1 pointer-events-none">
                    <span className="h-1.5 w-2 rounded-full bg-rose-400/70 blur-[1px]" />
                    <span className="h-1.5 w-2 rounded-full bg-rose-400/70 blur-[1px]" />
                  </div>
                )}
                {/* Gota de suor para "thinking" / "dizzy" */}
                {(expression === "thinking" || expression === "dizzy") && (
                  <motion.span
                    className="absolute right-1 top-1 h-2 w-1.5 rounded-full bg-cyan-300"
                    initial={{ opacity: 0, y: -2 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{ boxShadow: "0 0 6px rgba(125,211,252,0.9)" }}
                  />
                )}

              </motion.div>
              <span
                className="text-[10px] font-black uppercase tracking-widest mt-0.5"
                style={{ textShadow: "0 1px 2px rgba(0,0,0,0.6), 0 0 8px rgba(125,211,252,0.7)" }}
              >
                Ajuda
              </span>
            </Button>
            {/* Thought bubble (balão de pensamento) */}
            <AnimatePresence>
              {showTip && !isOpen && (
                <motion.div
                  key={currentTip}
                  initial={{ opacity: 0, y: 10, scale: 0.85 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.85 }}
                  transition={{ type: "spring", stiffness: 240, damping: 20 }}
                  className="absolute right-full mr-5 bottom-1/2 translate-y-1/2 w-60 pointer-events-none"
                >
                  {/* Cloud-shaped bubble */}
                  <motion.div
                    animate={{ y: [0, -4, 0] }}
                    transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                    className="relative px-4 py-3 bg-white text-slate-900 text-sm font-semibold leading-snug border-2 border-primary/50 ring-4 ring-primary/15"
                    style={{
                      borderRadius: "28px 32px 30px 34px / 32px 28px 34px 30px",
                      boxShadow:
                        "0 12px 28px rgba(59,130,246,0.35), 0 0 0 1px rgba(255,255,255,0.6) inset, 0 -6px 14px rgba(34,211,238,0.18) inset",
                    }}
                  >
                    {/* Decorative cloud bumps */}
                    <span
                      className="absolute -top-2 left-6 h-4 w-5 rounded-full bg-white border-2 border-primary/50"
                      style={{ borderBottom: "none" }}
                    />
                    <span
                      className="absolute -top-3 left-16 h-5 w-6 rounded-full bg-white border-2 border-primary/50"
                      style={{ borderBottom: "none" }}
                    />
                    <span
                      className="absolute -top-2 right-8 h-4 w-5 rounded-full bg-white border-2 border-primary/50"
                      style={{ borderBottom: "none" }}
                    />
                    <motion.span
                      animate={{ opacity: [0.7, 1, 0.7] }}
                      transition={{ duration: 2.4, repeat: Infinity }}
                      className="block"
                    >
                      {currentTip}
                    </motion.span>
                  </motion.div>

                  {/* Trail of small thought bubbles toward the mascot */}
                  <motion.span
                    className="absolute -bottom-2 -right-2 h-3 w-3 rounded-full bg-white border-2 border-primary/50 shadow-md"
                    animate={{ scale: [0.8, 1, 0.8], opacity: [0.7, 1, 0.7] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <motion.span
                    className="absolute -bottom-5 -right-5 h-2 w-2 rounded-full bg-white border-2 border-primary/50 shadow"
                    animate={{ scale: [0.6, 1, 0.6], opacity: [0.5, 0.9, 0.5] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
                  />
                  <motion.span
                    className="absolute -bottom-7 -right-7 h-1.5 w-1.5 rounded-full bg-white border border-primary/50"
                    animate={{ scale: [0.5, 1, 0.5], opacity: [0.4, 0.8, 0.4] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
                  />
                </motion.div>
              )}
            </AnimatePresence>
            {/* Scanning highlight */}
            <motion.div
              className="absolute inset-[6px] rounded-full pointer-events-none overflow-hidden"
              style={{ mixBlendMode: "screen" }}
            >
              <motion.div
                className="absolute inset-0"
                style={{
                  background: "linear-gradient(115deg, transparent 35%, rgba(255,255,255,0.55) 50%, transparent 65%)",
                }}
                animate={{ x: ["-100%", "100%"] }}
                transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut", repeatDelay: 1.2 }}
              />
            </motion.div>
          </div>
        </PopoverTrigger>


        <PopoverContent className="w-80 p-0 border-none glass-card shadow-2xl mr-4 mb-4 overflow-hidden" side="top" align="end">
          <div className="bg-primary p-4 text-primary-foreground flex justify-between items-center">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5" />
              <h3 className="font-black uppercase tracking-tighter">Central de Ajuda</h3>
            </div>
            <Button variant="ghost" size="icon" className="h-6 w-6 text-white hover:bg-white/10" onClick={() => setIsOpen(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="p-4 border-b bg-muted/20">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Pesquisar dúvida..." 
                className="pl-9 h-10 text-xs rounded-xl border-primary/10"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (e.target.value) setActiveTab("search");
                  else setActiveTab("menu");
                }}
              />
            </div>
          </div>

          <ScrollArea className="h-[400px]">
            <div className="p-2 space-y-1">
              <AnimatePresence mode="wait">
                {activeTab === "menu" && (
                  <motion.div 
                    initial={{ opacity: 0, x: -10 }} 
                    animate={{ opacity: 1, x: 0 }} 
                    exit={{ opacity: 0, x: 10 }}
                    className="space-y-1"
                  >
                    {menuItems.map((item) => (
                      <Button 
                        key={item.id}
                        variant="ghost" 
                        className="w-full justify-start h-12 rounded-xl group hover:bg-primary/5 px-3"
                        onClick={item.action}
                      >
                        <item.icon className={`h-5 w-5 mr-3 shrink-0 ${item.color}`} />
                        <span className="text-xs font-bold flex-1 text-left">{item.title}</span>
                        <ChevronRight className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-all text-primary" />
                      </Button>
                    ))}
                  </motion.div>
                )}
                
                {activeTab === "search" && (
                  <motion.div 
                    initial={{ opacity: 0, x: -10 }} 
                    animate={{ opacity: 1, x: 0 }}
                    className="p-2 space-y-1"
                  >
                    {isSearching ? (
                      <div className="p-8 text-center">
                        <div className="h-6 w-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                        <p className="text-[10px] font-bold uppercase opacity-50">Buscando na base...</p>
                      </div>
                    ) : searchResults.length > 0 ? (
                      searchResults.map((article) => (
                        <Button 
                          key={article.id}
                          variant="ghost" 
                          className="w-full justify-start h-auto py-3 rounded-xl hover:bg-primary/5 px-3 flex flex-col items-start"
                          onClick={() => navigate("/knowledge")}
                        >
                          <span className="text-xs font-bold text-left">{article.title}</span>
                          <span className="text-[10px] opacity-50 text-left line-clamp-1">{article.category}</span>
                        </Button>
                      ))
                    ) : (
                      <div className="p-8 text-center space-y-2">
                        <div className="bg-muted p-4 rounded-2xl inline-block">
                          <Search className="h-6 w-6 text-muted-foreground opacity-30" />
                        </div>
                        <p className="text-xs font-bold text-muted-foreground">Nenhum resultado para "{searchQuery}"</p>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </ScrollArea>

          <div className="p-4 border-t bg-muted/30 text-center">
            <p className="text-[9px] font-black uppercase tracking-widest opacity-50 mb-2">Precisa de mais ajuda?</p>
            <Button 
              variant="outline" 
              size="sm" 
              className="w-full text-[10px] font-bold uppercase tracking-widest h-10 border-primary/20 hover:bg-primary/5"
              onClick={() => window.open('https://wa.me/5527999220732', '_blank')}
            >
              Falar com o técnico CELIO 27 999220732
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
