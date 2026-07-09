# SEC-023 — Runbook de resposta a incidente

## 1. Classificação
| Severidade | Exemplo | SLA de contenção |
| --- | --- | --- |
| SEV-1 | Vazamento de dados, comprometimento de credencial admin | 1h |
| SEV-2 | Serviço fora do ar, falha em envio de e-mail em massa | 4h |
| SEV-3 | Fila degradada, aumento de erros 5xx isolado | 24h |

## 2. Papéis
- **Comandante do incidente (IC):** administrador de plantão.
- **Comunicação:** coordenador.
- **Técnico:** desenvolvedor on-call.
- **Registro:** todo passo entra em `security_audit_remediation_logs`.

## 3. Fluxo
1. **Detectar** — alerta em `security_alerts`, monitor de fila ou reporte de usuário.
2. **Conter** — desativar chave/rotacionar segredo, revogar sessão, isolar função.
   - `secrets.rotate` para chaves comprometidas.
   - `auth-v2` sign-out global por usuário afetado.
3. **Erradicar** — corrigir causa raiz (patch, migração, hotfix).
4. **Recuperar** — reprocessar filas (`reprocess-notification-queue`), validar SLAs.
5. **Registrar** — abrir finding em `security_audit_findings` (se novo), preencher
   evidência e status em `security_audit_remediation_logs`.
6. **Postmortem em 5 dias úteis** — publicar em `docs/postmortem-<data>.md`.

## 4. Comunicação
- Interno: canal `#ti-incidentes`.
- Externo (SEV-1 LGPD): DPO (`cpd@facom.com.br`) aciona ANPD em até 72h.

## 5. Checklist de encerramento
- [ ] Causa raiz identificada.
- [ ] Correção validada em produção.
- [ ] Segredos rotacionados (se aplicável).
- [ ] Trilha de auditoria completa.
- [ ] Postmortem publicado.
- [ ] Finding atualizado em `/configuracoes/auditoria-seguranca`.
