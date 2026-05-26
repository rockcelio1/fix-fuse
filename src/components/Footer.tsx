import { useEffect, useState } from "react";

export function Footer() {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setOffset((prev) => (prev + 1) % 200);
    }, 50);
    return () => clearInterval(interval);
  }, []);

  return (
    <footer className="w-full py-4 border-t bg-background flex justify-center items-center">
      <div className="relative p-[2px] rounded-lg overflow-hidden group">
        <div 
          className="absolute inset-0 bg-gradient-to-r from-transparent via-primary/50 to-transparent w-[200%] -translate-x-1/2"
          style={{ transform: `translateX(${offset - 100}%)` }}
        />
        <div className="relative bg-background px-4 py-1 rounded-md border border-primary/20">
          <p className="text-sm font-medium text-foreground">
            by Celio 27 999220732
          </p>
        </div>
      </div>
    </footer>
  );
}
