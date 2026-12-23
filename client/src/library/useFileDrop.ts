import { useEffect, useEffectEvent, useState } from 'react';

function hasFiles(event: DragEvent) {
  return event.dataTransfer?.types.includes('Files') ?? false;
}

/**
 * Permite soltar archivos en cualquier parte de la ventana. Devuelve si hay uno encima.
 * Con `isEnabled` en `false` los ignora, pero igual evita que el navegador los abra.
 */
export function useFileDrop(isEnabled: boolean, onDrop: (files: File[]) => void) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = useEffectEvent((event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = isEnabled ? 'copy' : 'none';
    setIsDragging(isEnabled);
  });

  const handleDragLeave = useEffectEvent((event: DragEvent) => {
    // Sin `relatedTarget`, el mouse salió de la ventana y no solo de un elemento.
    if (!event.relatedTarget) setIsDragging(false);
  });

  const handleDrop = useEffectEvent((event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setIsDragging(false);
    if (isEnabled) onDrop(Array.from(event.dataTransfer?.files ?? []));
  });

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    window.addEventListener('dragover', (event) => handleDragOver(event), options);
    window.addEventListener('dragleave', (event) => handleDragLeave(event), options);
    window.addEventListener('drop', (event) => handleDrop(event), options);
    return () => controller.abort();
  }, []);

  return isDragging;
}
