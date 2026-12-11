import { Environment, Lightformer } from '@react-three/drei';

/**
 * Iluminación de estudio suave.
 *
 * - Entorno procedural (Lightformers), generado una sola vez en local: aporta reflejos al barniz
 *   de los ojos y luz difusa al pelo sin descargar ningún HDR externo (funciona offline).
 * - Luz principal frontal-superior, relleno lateral y contraluz para separar la silueta del fondo.
 * - Sin shadow maps: la sombra la pinta ContactShadows una única vez.
 */
export function Lighting() {
  return (
    <>
      <hemisphereLight args={['#ffffff', '#d8d0c8', 0.6]} />
      <directionalLight position={[1.5, 2.5, 3]} intensity={2} />
      <directionalLight position={[-2.5, 1, 1.5]} intensity={0.45} color="#fff4ea" />
      <directionalLight position={[0, 2, -3]} intensity={0.9} />

      <Environment frames={1} resolution={128} environmentIntensity={1.1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 2.5, 3]} scale={[4, 2, 1]} />
        <Lightformer form="rect" intensity={1} position={[-3, 0.5, 1]} scale={[2, 3, 1]} />
        <Lightformer form="rect" intensity={1} position={[3, 0.5, 1]} scale={[2, 3, 1]} />
        <Lightformer form="rect" intensity={0.6} position={[0, -2, 1]} scale={[4, 1, 1]} />
      </Environment>
    </>
  );
}
