import { useCharacterVariant } from '../character/characterChoice';

/** Imagen 2D del personaje, para cuando WebGL no está disponible o el modelo 3D no carga. */
export function CharacterFallback() {
  const characterImage = useCharacterVariant().imageUrl;
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <img
        src={characterImage}
        alt="Mascota"
        draggable={false}
        decoding="async"
        className="pointer-events-none aspect-square max-h-[44%] w-[56%] max-w-[56%] object-contain drop-shadow-[0_18px_18px_rgba(59,50,44,0.25)]"
      />
    </div>
  );
}
