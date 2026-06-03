import { motion } from "framer-motion";

interface JarvisIconProps {
  size?: number;
  className?: string;
}

/**
 * Ícone de IA estilo "Jarvis" do Homem de Ferro.
 * Núcleo de reator com múltiplos anéis luminosos, partículas
 * energéticas e brilho interno pulsante.
 */
export function JarvisIcon({ size = 20, className = "" }: JarvisIconProps) {
  return (
    <motion.div
      className={`relative inline-flex items-center justify-center ${className}`}
      style={{ width: size, height: size, perspective: 200 }}
      animate={{ rotateY: [0, 360] }}
      transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
    >
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        className="drop-shadow-[0_0_6px_rgba(94,201,255,0.9)]"
      >
        <defs>
          <radialGradient id="jarvis-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="30%" stopColor="#bfeaff" stopOpacity="1" />
            <stop offset="70%" stopColor="#3ba8ff" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#0a4a8a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="jarvis-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#aee9ff" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#0a4a8a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="jarvis-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7fd4ff" />
            <stop offset="50%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#1f7fc8" />
          </linearGradient>
          <filter id="jarvis-blur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="1.2" />
          </filter>
        </defs>

        {/* Halo externo pulsante */}
        <motion.circle
          cx="32"
          cy="32"
          r="28"
          fill="url(#jarvis-glow)"
          animate={{ opacity: [0.4, 0.9, 0.4], scale: [0.9, 1.05, 0.9] }}
          transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "32px 32px" }}
        />

        {/* Anel externo girando */}
        <motion.g
          animate={{ rotate: 360 }}
          transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
          style={{ transformOrigin: "32px 32px" }}
        >
          <circle
            cx="32"
            cy="32"
            r="24"
            fill="none"
            stroke="url(#jarvis-ring)"
            strokeWidth="1.5"
            strokeDasharray="6 4"
            opacity="0.9"
          />
        </motion.g>

        {/* Anel intermediário contra-rotação */}
        <motion.g
          animate={{ rotate: -360 }}
          transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
          style={{ transformOrigin: "32px 32px" }}
        >
          <circle
            cx="32"
            cy="32"
            r="18"
            fill="none"
            stroke="#bfeaff"
            strokeWidth="1"
            strokeDasharray="2 3"
            opacity="0.85"
          />
        </motion.g>

        {/* Raios internos */}
        <motion.g
          animate={{ rotate: 360 }}
          transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
          style={{ transformOrigin: "32px 32px" }}
          filter="url(#jarvis-blur)"
        >
          {Array.from({ length: 8 }).map((_, i) => {
            const angle = (i * 360) / 8;
            return (
              <rect
                key={i}
                x="31"
                y="14"
                width="2"
                height="8"
                fill="#ffffff"
                opacity="0.85"
                transform={`rotate(${angle} 32 32)`}
              />
            );
          })}
        </motion.g>

        {/* Núcleo do reator */}
        <motion.circle
          cx="32"
          cy="32"
          r="10"
          fill="url(#jarvis-core)"
          animate={{
            scale: [1, 1.15, 1],
            opacity: [0.85, 1, 0.85],
          }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "32px 32px" }}
        />

        {/* Brilho central piscante */}
        <motion.circle
          cx="32"
          cy="32"
          r="4"
          fill="#ffffff"
          animate={{ opacity: [0.6, 1, 0.6], scale: [0.8, 1.3, 0.8] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}
          style={{ transformOrigin: "32px 32px" }}
        />
      </svg>

      {/* Sombra/brilho externo */}
      <div
        className="absolute inset-0 rounded-full pointer-events-none"
        style={{
          boxShadow:
            "0 0 12px rgba(127,212,255,0.7), 0 0 22px rgba(63,168,255,0.45)",
        }}
      />
    </motion.div>
  );
}
