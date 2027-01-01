import { useState } from "react";
import type { Bowl } from "@/lib/cfb/bowls";

/** A bowl's logo; its name if the logo won't load. */
export function BowlMark({ bowl, className = "h-6" }: { bowl: Bowl; className?: string }) {
  const [ok, setOk] = useState(true);
  if (!ok) return <span>{bowl.name}</span>;
  return (
    <img
      src={bowl.logo}
      alt={bowl.name}
      title={bowl.name}
      className={`inline-block w-auto object-contain ${className}`}
      onError={() => setOk(false)}
    />
  );
}
