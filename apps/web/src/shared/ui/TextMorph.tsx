interface TextMorphProps {
  children: string;
  className?: string;
}

/**
 * Transición suave tipo morph al cambiar el texto de un botón/etiqueta
 * (blur + scale + opacity con fallback automático para prefers-reduced-motion).
 */
export function TextMorph({ children, className }: TextMorphProps) {
  return (
    <span
      key={children}
      className={`text-morph-enter inline-block whitespace-nowrap ${className ?? ''}`}
    >
      {children}
    </span>
  );
}
