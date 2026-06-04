
/**
 * Utilitário para logs de diagnóstico em produção.
 * Em desenvolvimento usa console.log normal.
 */
export const logger = {
  info: (message: string, data?: any) => {
    console.info(`[INFO] ${new Date().toISOString()}: ${message}`, data || '');
  },
  error: (message: string, error?: any) => {
    console.error(`[ERROR] ${new Date().toISOString()}: ${message}`, error || '');
    // Aqui poderia ser integrado um serviço como Sentry no futuro
  },
  warn: (message: string, data?: any) => {
    console.warn(`[WARN] ${new Date().toISOString()}: ${message}`, data || '');
  }
};

/**
 * Validação de variáveis de ambiente com fallback seguro.
 */
export const getEnv = (key: string, fallback: string = ''): string => {
  const value = import.meta.env[key];
  if (!value) {
    logger.warn(`Variável de ambiente ${key} não encontrada. Usando fallback.`);
    return fallback;
  }
  return value;
};
