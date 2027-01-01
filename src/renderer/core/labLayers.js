// The array runs from back to front; the subject separates underlays/overlays.
export const imageLayers = (composition) => {
  if (composition?.version === 2) return composition.layers || [];
  if (composition?.version === 1 && composition.foreground) {
    return [{ ...composition.foreground, id: 'foreground', name: 'Foreground', position: 'overlay', visible: true, locked: false }];
  }
  return [];
};
