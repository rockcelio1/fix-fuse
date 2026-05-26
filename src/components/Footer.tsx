import { useEffect, useState } from "react";

export function Footer() {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setOffset((prev) => (prev + 2) % 200);
    }, 30);
    return () => clearInterval(interval);
  }, []);

  return (
    <footer className="w-full py-4 border-t bg-background flex justify-center items-center">
      <div className="relative p-[2px] rounded-full overflow-hidden">
        {/* Linha circulando com brilho */}
        <div 
          className="absolute inset-0 bg-gradient-to-r from-transparent via-primary/80 to-transparent w-[200%] h-full"
          style={{ 
            transform: `translateX(${offset - 100}%)`,
            transition: 'transform 0.1s linear'
          }}
        />
        <div className="relative bg-background px-6 py-2 rounded-full border-2 border-primary/30 flex items-center">
          <p className="text-sm font-bold text-foreground tracking-wide relative overflow-hidden group">
            by Celio 27 999220732
            {/* Brilho passando direto pelo nome */}
            <span 
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent w-[100%] h-full -skew-x-12 translate-x-[-150%] group-hover:animate-none"
              style={{ 
                animation: 'shimmer 3s infinite linear',
                left: `${(offset * 2) - 150}%`
              }}
            />
          </p>
        </div>
      </div>
      <style>{`
        @keyframes shimmer {
          0% { transform: translateX(-150%) skewX(-12deg); }
          100% { transform: translateX(150%) skewX(-12deg); }
        }
      `}</style>
    </footer>
  );
}

