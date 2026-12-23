import { codigoDoPet, petDoCodigo, qrDoPet } from './carteirinha';

describe('código da carteirinha', () => {
  const id = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b';

  it('vai e volta, em maiúsculas ou minúsculas', () => {
    expect(codigoDoPet(id)).toBe('VP3F2A1B4C5D6E4F708A9B0C1D2E3F4A5B');
    expect(petDoCodigo(codigoDoPet(id))).toBe(id);
    expect(petDoCodigo(' ' + codigoDoPet(id).toLowerCase() + ' ')).toBe(id);
  });

  it('não confunde nome, CPF, telefone ou microchip com carteirinha', () => {
    for (const texto of ['Maria', 'VP', 'VP-2026-0020', '52998224725', '981100012345678', codigoDoPet(id) + '1']) {
      expect(petDoCodigo(texto)).toBeNull();
    }
  });

  it('gera a imagem do QR', () => {
    expect(qrDoPet(id)).toMatch(/^data:image\/gif;base64,/);
  });
});
